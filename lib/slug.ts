/** A name as the last part of an address: "Night Sky 2026!" → "night-sky-2026".
 *  Empty when nothing in it can be used (other alphabets, emoji). */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
