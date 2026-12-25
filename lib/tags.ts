/** Tags as somebody types them ("Beach, sunset"): small letters, each once. */
export function parseTags(raw: string): string[] {
  return Array.from(new Set(raw.split(/[,，、\n]/).map((t) => t.trim().toLowerCase()).filter(Boolean)));
}

/** Add tags to those a photo has, or take some off; the others stay. */
export function changeTags(had: string[], add: string[], remove: string[]): string[] {
  return Array.from(new Set([...had.filter((t) => !remove.includes(t)), ...add]));
}

/** Every tag of these photos and how many of them have it, by name. */
export function countTags(photos: { tags: string[] | null }[]): [tag: string, count: number][] {
  const counts = new Map<string, number>();
  for (const { tags } of photos) for (const t of new Set(tags)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return Array.from(counts).sort(([a], [b]) => a.localeCompare(b));
}
