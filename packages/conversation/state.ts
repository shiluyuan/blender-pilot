import type { Run, PilotEvent } from "../contracts/index.js";
import type { ConversationFrame, ConversationPage } from "./protocol.js";
import { mergePilotEvents } from "./timeline.js";
export type ConversationTranscript = {
  runs: Run[];
  events: Record<string, PilotEvent[]>;
};

const order = (a: Run, b: Run) =>
  a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
export function mergeConversationPage(
  current: ConversationTranscript,
  page: ConversationPage,
  historical: boolean,
): ConversationTranscript {
  const byId = new Map(current.runs.map((r) => [r.id, r]));
  const events = { ...current.events };
  for (const run of page.runs) {
    if (!historical || !byId.has(run.id)) byId.set(run.id, run);
    events[run.id] = mergePilotEvents(
      current.events[run.id] || [],
      page.events[run.id] || [],
    );
  }
  return { runs: [...byId.values()].sort(order), events };
}
export function applyConversationFrames(
  current: ConversationTranscript,
  frames: readonly ConversationFrame[],
): ConversationTranscript {
  const byId = new Map(current.runs.map((r) => [r.id, r]));
  const batches = new Map<string, PilotEvent[]>();
  for (const frame of frames) {
    if (frame.kind === "run") byId.set(frame.runId, frame.data as Run);
    else {
      const event = frame.data as PilotEvent;
      const batch = batches.get(frame.runId) || [];
      batch.push(event);
      batches.set(frame.runId, batch);
      const run = byId.get(frame.runId);
      if (run && event.type === "run.status")
        byId.set(run.id, {
          ...run,
          status: event.payload.status as Run["status"],
          verification: String(event.payload.verification || run.verification),
          error: event.payload.error as string | undefined,
        });
    }
  }
  const events = { ...current.events };
  for (const [id, batch] of batches)
    if (byId.has(id)) events[id] = mergePilotEvents(events[id] || [], batch);
  return { runs: [...byId.values()].sort(order), events };
}
