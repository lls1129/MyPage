import Link from "next/link";
import { GameRow } from "@/app/games/GamePage";
import { GAMES } from "@/lib/games/list";

/** Six of the small games, a tap away. Tomorrow it's the other six. */
export function GamesStrip() {
  const day = Math.floor(Date.now() / 86_400_000);
  return (
    <section className="rounded-lg border border-pink-100 bg-white p-5 shadow-soft">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="label text-pink-600">a little play ✦</h2>
        <Link href="/games" className="-my-1 rounded-pill px-2 py-1 text-xs font-semibold text-pink-600 hover:text-pink-800">
          all {GAMES.length} games →
        </Link>
      </div>
      <GameRow games={GAMES.filter((_, i) => i % 2 === day % 2)} />
    </section>
  );
}
