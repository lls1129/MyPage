import type { Metadata } from "next";
import { PageShell } from "../components/PageShell";
import { Divination } from "./Divination";

export const metadata: Metadata = {
  title: "divination · my world",
  description: "tarot, i ching, fortune sticks, moon blocks: six small ways to ask",
};

export default function DivinationPage() {
  return (
    <PageShell>
      <header className="mt-2">
        <p className="label text-lavender-600 mb-2">divination ✦</p>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">
          six quiet questions
        </h1>
        <p className="text-ink/80 text-sm mt-3 max-w-prose">
          a card, six lines, a trigram, a stick, two moon blocks and your stars.
          drawn anew each time. take them as company more than counsel: asking
          is the point.
        </p>
      </header>

      <Divination />

      <p className="text-center text-xs text-lavender-600 mt-2">
        ✿ for fun and quiet moments. the people you trust know you better.
      </p>
    </PageShell>
  );
}
