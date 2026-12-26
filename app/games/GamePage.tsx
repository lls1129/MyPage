import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../components/PageShell";
import { GAMES, gameOf, type GameSlug } from "@/lib/games/list";
import { PICTURES } from "./pictures";

export const metadataFor = (slug: GameSlug): Metadata => ({
  title: `${gameOf(slug).name} · my world`,
  description: gameOf(slug).line,
});

/** The page around a game, with six others below it: the ones after it. */
export function GamePage({ slug, children }: { slug: GameSlug; children: React.ReactNode }) {
  const at = GAMES.findIndex((g) => g.slug === slug);
  const others = [...GAMES.slice(at + 1), ...GAMES.slice(0, at)].slice(0, 6);
  return (
    <PageShell>
      {children}
      <nav aria-label="other games" className="mt-4">
        <h2 className="label mb-3 text-lavender-600">something else?</h2>
        <GameRow games={others} />
      </nav>
    </PageShell>
  );
}

/** Small pictures of up to six games beside each other. On a phone the row
 *  scrolls. */
export function GameRow({ games }: { games: readonly (typeof GAMES)[number][] }) {
  return (
    <ul className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 py-1 sm:mx-0 sm:px-0">
      {games.map((g) => (
        <li key={g.slug} className="w-[124px] shrink-0 snap-start scroll-ml-5 sm:w-auto sm:min-w-0 sm:flex-1">
          <Link href={`/games/${g.slug}`} className="lift block overflow-hidden rounded-md border border-pink-100 bg-white shadow-soft hover:border-pink-200">
            <span className={`block aspect-4/3 ${PICTURES[g.slug].behind}`}>{PICTURES[g.slug].picture}</span>
            <span className="block truncate px-2.5 py-1.5 text-center font-script text-[20px] leading-tight text-pink-800">{g.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
