import type { Store } from "../db.js";
import type { Run, PilotEvent } from "../../../packages/contracts/index.js";
import type {
  ConversationPage,
  ConversationFrame,
} from "../../../packages/conversation/protocol.js";

export async function conversationPage(
  store: Store,
  sessionId: string,
  before?: string,
  limit = 40,
): Promise<ConversationPage> {
  return store.db.transaction(async (tx) => {
    await tx.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const session = await tx.query<{ event_cursor: string }>(
      `SELECT event_cursor FROM ${store.db.table("sessions")} WHERE id=$1`,
      [sessionId],
    );
    if (!session.rowCount)
      throw Object.assign(new Error("对话不存在"), { statusCode: 404 });
    let bound: { created_at: Date; id: string } | undefined;
    if (before) {
      bound = (
        await tx.query(
          `SELECT created_at,id FROM ${store.db.table("runs")} WHERE session_id=$1 AND id=$2`,
          [sessionId, before],
        )
      ).rows[0];
      if (!bound)
        throw Object.assign(new Error("历史分页位置无效"), { statusCode: 400 });
    }
    const rows = (
      await tx.query<{ data: Run }>(
        `SELECT data FROM ${store.db.table("runs")} WHERE session_id=$1 ${bound ? "AND (created_at,id)<($3,$4)" : ""} ORDER BY created_at DESC,id DESC LIMIT $2`,
        bound
          ? [sessionId, limit + 1, bound.created_at, bound.id]
          : [sessionId, limit + 1],
      )
    ).rows;
    const runs = rows
      .slice(0, limit)
      .map((r) => r.data)
      .reverse();
    const events: Record<string, PilotEvent[]> = Object.fromEntries(
      runs.map((r) => [r.id, []]),
    );
    if (runs.length) {
      const result = await tx.query<{ data: PilotEvent }>(
        `SELECT data FROM ${store.db.table("events")} WHERE run_id=ANY($1::text[]) ORDER BY run_id,seq`,
        [runs.map((r) => r.id)],
      );
      for (const row of result.rows) events[row.data.runId].push(row.data);
    }
    return {
      runs,
      events,
      cursor: Number(session.rows[0].event_cursor),
      ...(rows.length > limit ? { before: runs[0].id } : {}),
    };
  });
}
export async function conversationChanges(
  store: Store,
  sessionId: string,
  after: number,
): Promise<ConversationFrame[]> {
  const rows = (
    await store.db.query(
      `SELECT cursor,run_id,kind,data FROM ${store.db.table("conversation_events")} WHERE session_id=$1 AND cursor>$2 ORDER BY cursor LIMIT 200`,
      [sessionId, after],
    )
  ).rows;
  return rows.map((r) => ({
    cursor: Number(r.cursor),
    runId: r.run_id,
    kind: r.kind,
    data: r.data,
  }));
}
