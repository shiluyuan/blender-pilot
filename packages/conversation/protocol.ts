import { z } from "zod";
import { idSchema, type PilotEvent, type Run } from "../contracts/index.js";

export const runStatusSchema = z.enum([
  "queued",
  "running",
  "cancelling",
  "succeeded",
  "failed",
  "cancelled",
  "interrupted",
]);
export const eventSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    runId: idSchema,
    projectId: idSchema.optional(),
    sessionId: idSchema.optional(),
    seq: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    type: z.string().min(1).max(160),
    payload: z.record(z.string(), z.unknown()),
    time: z.string().max(100).default(""),
  })
  .superRefine((event, ctx) => {
    const p = event.payload;
    const invalid = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (
      event.type === "run.status" &&
      !runStatusSchema.safeParse(p.status).success
    )
      invalid("Invalid run status");
    if (event.type === "message.delta" && typeof p.delta !== "string")
      invalid("Invalid text delta");
    if (event.type === "message.completed" && typeof p.text !== "string")
      invalid("Invalid message snapshot");
  });
export const runSchema = z
  .object({
    id: idSchema,
    projectId: idSchema,
    sessionId: idSchema,
    status: runStatusSchema,
    prompt: z.string(),
    assetIds: z.array(idSchema),
    verification: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .passthrough();
export type ConversationFrame = {
  cursor: number;
  runId: string;
  kind: "run" | "event";
  data: Run | PilotEvent;
};
export type ConversationPage = {
  runs: Run[];
  events: Record<string, PilotEvent[]>;
  cursor: number;
  before?: string;
};
export function parseConversationFrame(
  text: string,
  scope: { sessionId: string; projectId: string },
): ConversationFrame {
  if (text.length > 8 * 1024 * 1024) throw new Error("事件超过大小限制");
  const frame = z
    .object({
      cursor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
      runId: idSchema,
      kind: z.enum(["run", "event"]),
      data: z.unknown(),
    })
    .parse(JSON.parse(text));
  const data =
    frame.kind === "run"
      ? (runSchema.parse(frame.data) as Run)
      : eventSchema.parse(frame.data);
  if (
    (frame.kind === "run" ? (data as Run).id : (data as PilotEvent).runId) !==
      frame.runId ||
    (data.sessionId !== undefined && data.sessionId !== scope.sessionId) ||
    (data.projectId !== undefined && data.projectId !== scope.projectId)
  )
    throw new Error("事件不属于当前会话");
  return { ...frame, data };
}
