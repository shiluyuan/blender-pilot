# Conversation and resource workspace

This change keeps Blender as the central workspace and the assistant in a collapsible right panel. It replaces the browser's per-run event subscriptions with a session subscription and gives shared assets a compact table and a common reference picker.

## Conversation transport

- `GET /api/sessions/:id/conversation` returns up to 40 complete turns, their persisted events, a session cursor and an optional `before` run ID. `?before=<runId>` loads older turns. Ordering uses `(created_at,id)`, so equal timestamps do not lose or duplicate turns.
- The snapshot is read in a PostgreSQL `REPEATABLE READ READ ONLY` transaction. The returned cursor describes the same committed database view as the runs and events.
- `GET /api/sessions/:id/stream?after=<cursor>` streams subsequent `{cursor,runId,kind,data}` frames. `kind` is `run` or `event`. `Last-Event-ID` takes precedence on reconnect. This connection remains open across completed and newly created turns.
- Schema migration 5 adds `sessions.event_cursor` and `conversation_events`. Database triggers acquire a session row lock, allocate its cursor and journal each new event or changed run receipt in the same transaction. Unchanged receipts do not create frames. Different sessions have independent counters.
- `LISTEN/NOTIFY` wakes readers after commit, including writes from other API processes. Notifications contain the schema/session ID, not conversation text. The journal is the source of truth. A two-second recovery poll covers lost notifications or a disconnected listener; it is not the primary delivery mechanism.
- The stream reads 200 frames per query and waits for writable drain. A stalled writer is disconnected after 15 seconds. Authentication revocation, expiry, client disconnect and server shutdown release subscriptions.
- Active-run checks and reconciliation use filtered SQL queries and indexes; they no longer load all historical runs every polling interval.
- Runner reconciliation remains at its existing interval. This change removes the second browser polling stage; it does not claim a new runner push transport or zero end-to-end latency.

The previous run endpoints remain available for compatibility and diagnostics. Original version-1 journals are not rewritten. Upgrade with the normal deployment command; database initialization applies the migration. Back up PostgreSQL before upgrades. Older application versions reject a newer schema; do not point an old binary at an upgraded database as a rollback strategy.

## Frontend state boundaries

| Module                                      | Responsibility                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `packages/conversation/protocol.ts`         | Versioned event/frame validation and ownership checks                                      |
| `packages/conversation/state.ts`            | Snapshot/history merge and session frame application                                       |
| `packages/conversation/timeline.ts`         | Shared live/replay projection, stable block IDs and authoritative message completion       |
| `apps/web/chat/useConversationTransport.ts` | Snapshot fetch, one session subscription, bounded batching, reconnect and history requests |
| `apps/web/chat/useConversationState.ts`     | Small session-owned display cache; drafts/uploads remain in their existing controller      |
| `apps/server/conversations/`                | History repository, replay, notifications, stream lifecycle and authentication             |

Text deltas are applied in batches of up to 50ms, 200 frames or 512 KiB, whichever comes first. Lifecycle and tool frames flush immediately. The timeline updates new events instead of re-sorting and rebuilding the entire event history on every text fragment. Published block snapshots remain immutable. A late delta cannot append to an authoritative completed message.

Cached conversations remain visible while refreshing. Loading earlier turns preserves the reading position. A failed or unsupported stream frame closes that subscription and displays an explicit resync action. The central Blender viewport is outside the transcript recovery boundary.

## Conversation controls

- Enter sends; Shift+Enter inserts a newline; IME confirmation does not send.
- At the beginning of an input, ArrowUp recalls previous prompts. ArrowDown returns toward the current draft; Escape restores it. Selection and modifier keys do not trigger recall.
- A standalone `@` opens the resource picker. This is an explicit picker shortcut, not an inline mention parser. The picker searches project files or shared assets through their APIs and supports pagination.
- References are shown in the composer and preserved with the turn. The combined upload/reference limit remains 12. Referencing a resource does not automatically import it into Blender.
- Execution details have their own bounded scroll area. Selecting text, scrolling upward or using history navigation pauses following; “查看最新进展” resumes it. Final replies remain outside this area.

## Shared resource center

The default view is a table with selection, name/preview, category, tags, size, creation time and actions. Grid view remains available and the user's preference is retained. No object counts or previews are fabricated when metadata is unavailable.

Selection is shared by both views. Page select/clear affects only visible rows; selections on other pages are retained. Shift selection spans visible rows. Batch import retains failed items for correction/retry and provides a per-item receipt. Referring more than 12 selected assets is blocked before submission. Search requests are cancelled when filters change, and out-of-date responses cannot replace current results.

`apps/web/resources/LibraryCollection.tsx` owns resource presentation; `selection.ts` owns selection rules; `ReferencePicker.tsx` owns cross-scope reference browsing. Existing server pagination, asset metadata editing, external uploads, packed dependencies and independent Blender copies are retained.

Categories are not a folder hierarchy. This update does not advertise shared-library folder creation/move/trash APIs, an inline autocomplete menu, multiple Agent cores, or a new runner streaming protocol that have not been implemented.

## Verification

Run:

```sh
npm run check
npm run verify:chat
npm run verify:interface
npm run verify:blender
```

`verify:blender` needs the native desktop dependencies, the pinned MCP addon and Codex. It uses a deterministic model protocol fixture unless an explicit live model configuration is supplied. Restricted test hosts can explicitly use `PILOT_TEST_POSTGRES_MODE=wasm-wire`; that tests SQL through the pg TCP driver but is not native PostgreSQL deployment acceptance.

The new regressions cover 1,000-turn database pagination without gaps, snapshot cursors, rollback, unchanged receipt deduplication, stream resume/authentication, live/replay equivalence, immutable snapshots, malformed/foreign frames, prompt recall and cross-page selection. Browser acceptance additionally checks 65-turn pagination with a stable reading anchor and one SSE, resource selection and `@` references. See the checked-in validation records for executed results and environment limits.

### Executed acceptance — 2026-12-01

- TypeScript checks and production build passed; 138 unit/API regressions and 16 deployment-script checks passed.
- [Conversation browser acceptance](validation/conversation-chat.json): 27 checks, including reconnect, draft isolation, new-conversation locking and 65-turn pagination.
- [Interface browser acceptance](validation/conversation-interface.json): 23 checks, including project-switch races, system health, table selection and responsive layout.
- [Native Blender acceptance](validation/conversation-native.json): Blender 4.3.2, mcp-for-blender 2.2.2 and Codex app-server 0.164; real tool calls, scene changes, asset reuse, exports and authenticated browser viewport.
- [Current screenshots](screenshots/workbench/README.md) show the actual Blender viewport and right-side conversation together.

The model used a deterministic Responses protocol fixture. Database tests explicitly used PostgreSQL WASM over TCP. These results do not claim live model inference, a native PostgreSQL deployment, physical Mac/Windows testing, or a fresh Docker deployment.
