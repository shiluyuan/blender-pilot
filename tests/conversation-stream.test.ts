import "./database-env.js";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildApp } from "../apps/server/app.js";
import {
  conversationPage,
  conversationChanges,
} from "../apps/server/conversations/repository.js";
import type { Run } from "../packages/contracts/index.js";

test("session history windows, durable watermarks, transaction rollback, replay and authentication", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pilot-conversation-"));
  const { app, store } = await buildApp({
    dataRoot: dir,
    password: "conversation-test-password",
    internalToken: "conversation-internal-test-token",
    runnerUrl: "http://127.0.0.1:1",
    poll: false,
  });
  try {
    await store.put("project", "p", { id: "p", name: "P" });
    for (const id of ["s", "other"])
      await store.put("session", id, { id, projectId: "p", title: id });
    const makeRun = (n: number): Run => ({
      id: "r" + String(n).padStart(3, "0"),
      projectId: "p",
      sessionId: "s",
      prompt: "prompt " + n,
      assetIds: [],
      status: "succeeded",
      verification: "pending",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    });
    for (let i = 0; i < 1000; i++) {
      const run = makeRun(i);
      await store.put("run", run.id, run);
      await store.event({
        schemaVersion: 1,
        runId: run.id,
        projectId: "p",
        sessionId: "s",
        seq: 1,
        type: "message.completed",
        payload: { itemId: "reply", text: "answer " + i },
        time: "2026-12-01",
      });
    }
    const page = await conversationPage(store, "s");
    assert.equal(page.runs.length, 40);
    assert.equal(page.runs[0].id, "r960");
    assert.equal(page.before, "r960");
    assert.equal(page.cursor, 2000);
    const older = await conversationPage(store, "s", page.before);
    assert.equal(older.runs.length, 40);
    assert.equal(older.before, "r920");
    assert.equal(older.runs.at(-1)?.id, "r959");
    assert.equal(Object.values(page.events).flat().length, 40);
    const all = new Set(page.runs.map((run) => run.id));
    let cursorPage = older;
    while (true) {
      for (const run of cursorPage.runs) {
        assert(!all.has(run.id));
        all.add(run.id);
      }
      if (!cursorPage.before) break;
      cursorPage = await conversationPage(store, "s", cursorPage.before);
    }
    assert.equal(all.size, 1000);
    await assert.rejects(conversationPage(store, "other", page.before), /分页/);
    await assert.rejects(
      store.db.transaction(async (tx) => {
        await store.event(
          {
            runId: "r999",
            seq: 2,
            type: "message.delta",
            payload: { delta: "rolled back" },
          },
          tx,
        );
        throw new Error("rollback");
      }),
    );
    assert.equal((await conversationPage(store, "s")).cursor, 2000);
    assert.deepEqual(await conversationChanges(store, "s", 2000), []);
    await store.put("run", "r999", makeRun(999));
    assert.equal(
      (await conversationPage(store, "s")).cursor,
      2000,
      "unchanged reconciliation must not create frames",
    );
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { password: "conversation-test-password" },
    });
    const headers = { cookie: "pilot_session=" + login.cookies[0].value };
    assert.equal(
      (await app.inject({ url: "/api/sessions/s/conversation" })).statusCode,
      401,
    );
    assert.equal(
      (await app.inject({ url: "/api/sessions/missing/conversation", headers }))
        .statusCode,
      404,
    );
    const base = await app.listen({ host: "127.0.0.1", port: 0 });
    const abort = new AbortController();
    const response = await fetch(base + "/api/sessions/s/stream?after=0", {
      headers: { ...headers, "Last-Event-ID": "2000" },
      signal: abort.signal,
    });
    const reader = response.body!.getReader();
    let text = new TextDecoder().decode((await reader.read()).value);
    await store.event({
      schemaVersion: 1,
      runId: "r999",
      projectId: "p",
      sessionId: "s",
      seq: 2,
      type: "message.completed",
      payload: { text: "new", itemId: "next" },
      time: "2026-12-01",
    });
    const deadline = setTimeout(() => abort.abort(), 6000);
    while (!text.includes("id: 2001"))
      text += new TextDecoder().decode((await reader.read()).value);
    clearTimeout(deadline);
    assert(!text.includes("id: 2000\n"));
    assert(text.includes('"text":"new"'));
    await app.inject({ method: "POST", url: "/api/auth/logout", headers });
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      text += new TextDecoder().decode(chunk.value);
    }
    assert(text.includes("auth.expired"));
    assert.deepEqual(await conversationChanges(store, "other", 0), []);
    const active = { ...makeRun(1001), status: "running" as const };
    const uncertain = {
      ...makeRun(1002),
      status: "interrupted" as const,
      error: "任务提交回执尚未确认",
    };
    const settled = {
      ...makeRun(1003),
      status: "interrupted" as const,
      error: "已停止，等待用户检查",
    };
    await store.put("run", active.id, active);
    await store.put("run", uncertain.id, uncertain);
    await store.put("run", settled.id, settled);
    assert.equal(await store.hasActiveRun("p"), true);
    assert.equal(await store.hasActiveRun("missing"), false);
    assert.deepEqual(
      new Set((await store.reconcilingRuns()).map((run) => run.id)),
      new Set([active.id, uncertain.id]),
    );
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
