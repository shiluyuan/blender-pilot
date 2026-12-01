import type { FastifyInstance } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { idSchema } from "../../../packages/contracts/index.js";
import type { Store } from "../db.js";
import type { AuthSessions } from "../auth-sessions.js";
import { conversationPage, conversationChanges } from "./repository.js";

/** Notifications only wake readers. The committed journal is always authoritative. */
export function registerConversationRoutes(
  app: FastifyInstance,
  store: Store,
  auth: AuthSessions,
) {
  const watchers = new Map<string, Set<() => void>>();
  const streams = new Set<() => void>();
  let listener: PoolClient | undefined,
    closed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const connect = async () => {
    let client: PoolClient | undefined;
    try {
      client = await store.db.pool.connect();
      if (closed) {
        client.release();
        return;
      }
      listener = client;
      const reconnect = () => {
        if (listener !== client) return;
        listener = undefined;
        client!.release(true);
        if (!closed) {
          retry = setTimeout(() => {
            retry = undefined;
            void connect();
          }, 2000);
          retry.unref();
        }
      };
      client.on("error", reconnect);
      client.on("end", reconnect);
      client.on("notification", (n) => {
        const prefix = store.db.schema + ":";
        if (n.channel === "pilot_conversation" && n.payload?.startsWith(prefix))
          for (const wake of watchers.get(n.payload.slice(prefix.length)) || [])
            wake();
      });
      await client.query("LISTEN pilot_conversation");
    } catch {
      if (client && listener === client) {
        listener = undefined;
        client.release(true);
      }
      if (!closed && !retry) {
        retry = setTimeout(() => {
          retry = undefined;
          void connect();
        }, 2000);
        retry.unref();
      }
    }
  };
  app.addHook("onReady", () => {
    void connect();
  });
  app.addHook("preClose", async () => {
    closed = true;
    if (retry) clearTimeout(retry);
    for (const stop of streams) stop();
    const client = listener;
    listener = undefined;
    if (client) client.release(true);
  });
  app.get("/api/sessions/:id/conversation", async (req) => {
    const id = idSchema.parse((req.params as any).id);
    const query = z
      .object({
        before: idSchema.optional(),
        limit: z.coerce.number().int().min(1).max(40).default(40),
      })
      .parse(req.query);
    return conversationPage(store, id, query.before, query.limit);
  });
  app.get("/api/sessions/:id/stream", async (req, reply) => {
    const id = idSchema.parse((req.params as any).id);
    if (!(await store.get("session", id)))
      throw Object.assign(new Error("对话不存在"), { statusCode: 404 });
    let cursor = z.coerce
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .parse(req.headers["last-event-id"] ?? (req.query as any).after ?? 0);
    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    reply.raw.write(": connected\n\n");
    let stopped = false,
      draining = false,
      pending = false,
      lastHeartbeat = Date.now();
    let stopAuth = () => {};
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      stopAuth();
      streams.delete(stop);
      const group = watchers.get(id);
      group?.delete(wake);
      if (!group?.size) watchers.delete(id);
      reply.raw.end();
    };
    const write = async (text: string) => {
      if (stopped || reply.raw.destroyed || reply.raw.write(text)) return;
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timeout);
          reply.raw.off("drain", done);
          reply.raw.off("close", done);
          resolve();
        };
        const timeout = setTimeout(() => {
          reply.raw.destroy();
          done();
        }, 15000);
        reply.raw.once("drain", done);
        reply.raw.once("close", done);
      });
    };
    const drain = async () => {
      if (stopped || draining) return;
      draining = true;
      try {
        do {
          pending = false;
          const changes = await conversationChanges(store, id, cursor);
          for (const frame of changes) {
            if (stopped) break;
            await write(
              `id: ${frame.cursor}\ndata: ${JSON.stringify(frame)}\n\n`,
            );
            cursor = frame.cursor;
          }
          if (changes.length === 200) pending = true;
        } while (pending && !stopped);
        if (Date.now() - lastHeartbeat >= 15000) {
          await write(": heartbeat\n\n");
          lastHeartbeat = Date.now();
        }
      } catch {
        stop();
      } finally {
        draining = false;
      }
    };
    const wake = () => {
      pending = true;
      void drain();
    };
    // Lost notifications or a listener reconnect never cause permanent gaps.
    const timer = setInterval(wake, 2000);
    timer.unref();
    const group = watchers.get(id) || new Set();
    group.add(wake);
    watchers.set(id, group);
    streams.add(stop);
    reply.raw.once("close", stop);
    stopAuth = auth.watch(req.cookies.pilot_session, () => {
      if (!stopped) reply.raw.write("event: auth.expired\ndata: {}\n\n");
      stop();
    });
    await drain();
  });
}
