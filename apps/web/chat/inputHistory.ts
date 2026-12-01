/** Session-local prompt recall. Typing always starts a new draft. */
export type InputHistoryState = { index: number; draft: string } | undefined;
export function recallInput(
  history: readonly string[],
  state: InputHistoryState,
  text: string,
  direction: -1 | 1,
) {
  if (!history.length || (!state && direction === 1)) return undefined;
  const index = Math.max(
    0,
    Math.min(history.length, (state?.index ?? history.length) + direction),
  );
  const draft = state?.draft ?? text;
  return {
    text: index === history.length ? draft : history[index],
    state: index === history.length ? undefined : { index, draft },
  };
}
