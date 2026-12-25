import type { Metadata } from "next";
import { PageShell } from "../components/PageShell";
import { Divination } from "./Divination";
import { PageHeader } from "../components/PageHeader";
import { CrystalBall } from "../components/drawings";

export const metadata: Metadata = {
  title: "divination · my world",
  description: "tarot, i ching, fortune sticks, moon blocks: six small ways to ask",
};

export default function DivinationPage() {
  return (
    <PageShell>
      <PageHeader
        label="divination ✦"
        title="six quiet questions"
        intro="a card, six lines, a trigram, a stick, two moon blocks and your stars. drawn anew each time. take them as company more than counsel: asking is the point."
        drawing={<CrystalBall />}
      />

      <Divination />

      <p className="text-center text-xs text-lavender-600 mt-2">
        ✿ for fun and quiet moments. the people you trust know you better.
      </p>
    </PageShell>
  );
}
