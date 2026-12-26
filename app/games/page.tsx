import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../components/PageShell";
import { PageHeader } from "../components/PageHeader";
import { Playroom } from "../components/drawings";
import { GAMES } from "@/lib/games/list";
import { PetDoor } from "../pets/PetDoor";
import { Best } from "./Best";
import { PICTURES } from "./pictures";

export const metadata: Metadata = {
  title: "games · my world",
  description: "twelve small games for a quiet minute, on a phone or a laptop",
};

export default function GamesPage() {
  return (
    <PageShell>
      <PageHeader
        label="mini games ✦"
        title="stay and play"
        intro="twelve small ones for a quiet minute. they fit a phone and a laptop, nobody is in a hurry, and your best results stay in this browser."
        drawing={<Playroom />}
      />
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {GAMES.map((g) => (
          <li key={g.slug}>
            <Link href={`/games/${g.slug}`} data-to={g.slug} className="group lift flex h-full flex-col overflow-hidden rounded-lg border-2 border-pink-100 bg-white shadow-soft hover:border-pink-200">
              <span className={`block aspect-4/3 ${PICTURES[g.slug].behind}`}>{PICTURES[g.slug].picture}</span>
              <span className="flex flex-1 flex-col p-3 sm:p-5">
                <span className="label text-[10px] text-lavender-600 sm:text-[11px]">{g.mood}</span>
                <span className="mt-0.5 font-script text-[25px] leading-tight text-pink-800 sm:text-[28px]">{g.name}</span>
                <span className="mt-1 text-[13px] leading-snug text-ink/80 sm:text-sm">{g.line}</span>
                <span className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-3">
                  <span className="text-xs font-semibold text-pink-600">play →</span>
                  <Best slug={g.slug} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <PetDoor className="mt-5" />
    </PageShell>
  );
}
