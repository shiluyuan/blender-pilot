/** Selection spans pages; shift ranges are intentionally limited to visible rows. */
export function selectResources<T extends { id: string }>(
  selected: readonly T[],
  visible: readonly T[],
  item: T,
  checked: boolean,
  anchor?: string,
  range = false,
): T[] {
  const start = visible.findIndex((row) => row.id === anchor),
    end = visible.findIndex((row) => row.id === item.id);
  const targets =
    range && start >= 0 && end >= 0
      ? visible.slice(Math.min(start, end), Math.max(start, end) + 1)
      : [item];
  const next = new Map(selected.map((row) => [row.id, row]));
  for (const row of targets)
    if (checked) next.set(row.id, row);
    else next.delete(row.id);
  return [...next.values()];
}
export function selectPage<T extends { id: string }>(
  selected: readonly T[],
  visible: readonly T[],
  checked: boolean,
): T[] {
  const next = new Map(selected.map((row) => [row.id, row]));
  for (const row of visible)
    if (checked) next.set(row.id, row);
    else next.delete(row.id);
  return [...next.values()];
}
