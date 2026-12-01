import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { api, checkAuthentication } from "../api";
import {
  terminal,
  type Session,
  type Run,
  type PilotEvent,
} from "../../../packages/contracts/index";
import {
  parseConversationFrame,
  type ConversationFrame,
  type ConversationPage,
} from "../../../packages/conversation/protocol";
import {
  applyConversationFrames,
  mergeConversationPage,
} from "../../../packages/conversation/state";
import type { Transcript } from "./useConversationState";

/** One transport per visible session. Snapshot watermark closes the fetch/subscribe gap. */
export function useConversationTransport({
  session,
  authenticated,
  setTranscript,
  onSettled,
}: {
  session?: Session;
  authenticated: boolean;
  setTranscript: Dispatch<SetStateAction<Transcript>>;
  onSettled: () => void;
}) {
  const [state, setState] = useState<{
    owner?: string;
    status: string;
    error?: string;
    before?: string;
    loadingOlder?: boolean;
  }>({ status: "loading" });
  const [revision, refresh] = useState(0);
  const settled = useRef(onSettled);
  settled.current = onSettled;
  const owner = useRef(session?.id);
  owner.current = session?.id;
  const historyRequest = useRef<AbortController | undefined>(undefined);
  useEffect(() => {
    if (!session || !authenticated) return;
    const id = session.id,
      controller = new AbortController();
    let disposed = false,
      source: EventSource | undefined,
      cursor = 0;
    let queue: ConversationFrame[] = [],
      queueBytes = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState({ owner: id, status: "loading" });
    const flush = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
      if (disposed || !queue.length) return;
      const batch = queue;
      queue = [];
      queueBytes = 0;
      setTranscript((current) => applyConversationFrames(current, batch));
      if (
        batch.some(
          (f) => f.kind === "run" && terminal.has((f.data as Run).status),
        )
      )
        settled.current();
    };
    void api<ConversationPage>(`/sessions/${id}/conversation`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
    })
      .then((page) => {
        if (disposed) return;
        setTranscript((current) => mergeConversationPage(current, page, false));
        cursor = page.cursor;
        setState({ owner: id, status: "connecting", before: page.before });
        source = new EventSource(`/api/sessions/${id}/stream?after=${cursor}`);
        source.onopen = () => {
          if (!disposed)
            setState((s) => ({ ...s, status: "live", error: undefined }));
        };
        source.onerror = () => {
          if (!disposed) {
            flush();
            setState((s) => ({ ...s, status: "reconnecting" }));
            void checkAuthentication();
          }
        };
        source.addEventListener("auth.expired", () => {
          source?.close();
          void checkAuthentication();
        });
        source.onmessage = (message) => {
          if (disposed) return;
          try {
            const frame = parseConversationFrame(message.data, {
              sessionId: id,
              projectId: session.projectId,
            });
            if (frame.cursor <= cursor) return;
            if (frame.cursor !== cursor + 1)
              throw new Error("会话事件不连续，请重新同步");
            queue.push(frame);
            queueBytes += message.data.length;
            cursor = frame.cursor;
            if (
              frame.kind === "run" ||
              (frame.data as PilotEvent).type !== "message.delta" ||
              queue.length >= 200 ||
              queueBytes >= 512 * 1024
            )
              flush();
            else timer ??= setTimeout(flush, 50);
          } catch (error) {
            flush();
            source?.close();
            setState((s) => ({ ...s, status: "error", error: String(error) }));
          }
        };
      })
      .catch((error) => {
        if (!disposed)
          setState({ owner: id, status: "error", error: String(error) });
      });
    return () => {
      disposed = true;
      controller.abort();
      historyRequest.current?.abort();
      source?.close();
      if (timer) clearTimeout(timer);
      queue = [];
    };
  }, [session?.id, session?.projectId, authenticated, setTranscript, revision]);
  const loadOlder = useCallback(async () => {
    if (
      !session ||
      !state.before ||
      state.loadingOlder ||
      state.owner !== session.id
    )
      return;
    const id = session.id,
      before = state.before;
    const controller = new AbortController();
    historyRequest.current?.abort();
    historyRequest.current = controller;
    setState((s) => ({ ...s, loadingOlder: true }));
    try {
      const page = await api<ConversationPage>(
        `/sessions/${id}/conversation?before=${encodeURIComponent(before)}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(30000),
          ]),
        },
      );
      if (owner.current !== id || controller.signal.aborted) return;
      setTranscript((current) => mergeConversationPage(current, page, true));
      setState((s) => ({ ...s, before: page.before, error: undefined }));
    } catch (error) {
      if (owner.current === id && !controller.signal.aborted)
        setState((s) => ({ ...s, error: String(error) }));
    } finally {
      if (owner.current === id && !controller.signal.aborted)
        setState((s) => ({ ...s, loadingOlder: false }));
    }
  }, [
    session?.id,
    state.before,
    state.loadingOlder,
    state.owner,
    setTranscript,
  ]);
  return {
    ...(!session || !authenticated
      ? { status: "idle" }
      : state.owner === session.id
        ? state
        : { status: "loading" }),
    loadOlder,
    retry: () => refresh((n) => n + 1),
  };
}
