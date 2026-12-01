import test from "node:test";
import assert from "node:assert/strict";
import {
  appendTimeline,
  emptyTimeline,
  timelineBlocks,
  reduceTimeline,
} from "../apps/web/chat/timeline.js";
import { parseConversationFrame } from "../packages/conversation/protocol.js";
import { recallInput } from "../apps/web/chat/inputHistory.js";
import {
  selectPage,
  selectResources,
} from "../apps/web/resources/selection.js";
import type { PilotEvent } from "../packages/contracts/index.js";
const event = (
  seq: number,
  type: string,
  payload: Record<string, unknown>,
): PilotEvent => ({
  schemaVersion: 1,
  runId: "r",
  sessionId: "s",
  projectId: "p",
  seq,
  type,
  payload,
  time: "2026-12-01",
});

test("incremental projection matches replay at every split and never mutates older snapshots", () => {
  const events = [
    event(1, "message.delta", { itemId: "a", delta: "before" }),
    event(2, "tool.started", { callId: "t", name: "create" }),
    event(3, "message.delta", { itemId: "a", delta: "after" }),
    event(4, "tool.completed", { callId: "t", result: "ok" }),
    event(5, "message.completed", {
      itemId: "a",
      text: "corrected text",
      phase: "final_answer",
    }),
    event(6, "scene.receipt", { callId: "t", receipt: { objects: 1 } }),
  ];
  for (let split = 0; split <= events.length; split++) {
    const first = appendTimeline(emptyTimeline(), events.slice(0, split));
    const before = JSON.stringify(timelineBlocks(first));
    const final = appendTimeline(first, events.slice(split));
    assert.deepEqual(timelineBlocks(final), reduceTimeline(events));
    assert.equal(JSON.stringify(timelineBlocks(first)), before);
  }
  const one = appendTimeline(emptyTimeline(), events.slice(0, 2));
  const two = appendTimeline(one, [events[2]]);
  assert.equal(one.tools.get("r:t"), two.tools.get("r:t"));
});
test("stream boundary rejects malformed JSON, future versions, foreign ownership and invalid status", () => {
  const frame = {
    cursor: 1,
    runId: "r",
    kind: "event",
    data: event(1, "message.delta", { delta: "ok" }),
  };
  const scope = { sessionId: "s", projectId: "p" };
  assert.equal(parseConversationFrame(JSON.stringify(frame), scope).cursor, 1);
  for (const data of [
    { ...frame.data, schemaVersion: 2 },
    { ...frame.data, sessionId: "foreign" },
    { ...frame.data, projectId: "foreign" },
    { ...frame.data, runId: "other" },
    { ...frame.data, type: "run.status", payload: { status: "invented" } },
    { ...frame.data, payload: { delta: 123 } },
  ])
    assert.throws(() =>
      parseConversationFrame(JSON.stringify({ ...frame, data }), scope),
    );
  assert.throws(() => parseConversationFrame("invalid", scope));
});
test("prompt recall restores the unsent draft and stops at history bounds", () => {
  const first = recallInput(["one", "two"], undefined, "unsent", -1)!;
  assert.equal(first.text, "two");
  const second = recallInput(["one", "two"], first.state, first.text, -1)!;
  assert.equal(second.text, "one");
  assert.equal(
    recallInput(["one", "two"], second.state, second.text, -1)?.text,
    "one",
  );
  assert.deepEqual(recallInput(["one", "two"], first.state, first.text, 1), {
    text: "unsent",
    state: undefined,
  });
  assert.equal(recallInput([], undefined, "draft", -1), undefined);
});
test("resource ranges stay within a page, while selecting and clearing a page preserves other pages", () => {
  const rows = [{ id: "a" }, { id: "b" }, { id: "c" }],
    other = { id: "elsewhere" };
  assert.deepEqual(
    selectResources([other, rows[0]], rows, rows[2], true, "a", true).map(
      (x) => x.id,
    ),
    ["elsewhere", "a", "b", "c"],
  );
  assert.deepEqual(selectPage([other, ...rows], rows, false), [other]);
  assert.deepEqual(
    selectResources([other], rows, rows[2], true, "missing", true),
    [other, rows[2]],
  );
  assert.equal(selectPage([...rows], rows, true).length, 3);
});

test("late text deltas cannot change an authoritative completion", () => {
  const finished = appendTimeline(emptyTimeline(), [
    event(1, "message.completed", { itemId: "a", text: "final" }),
  ]);
  const late = appendTimeline(finished, [
    event(2, "message.delta", { itemId: "a", delta: "late" }),
  ]);
  assert.equal((timelineBlocks(late)[0] as { text: string }).text, "final");
});
