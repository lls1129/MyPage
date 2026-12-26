import type { Metadata } from "next";
import { PageShell } from "../components/PageShell";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { listWishes, waitingWishes } from "@/lib/supabase/wishes";
import { WishCard } from "./WishCard";
import { Wishes } from "./Wishes";

export const metadata: Metadata = {
  title: "a sky full of wishes · my world",
  description: "write a wish, choose its light, and let it fly.",
};

export default async function WishesPage() {
  const [found, me] = await Promise.all([listWishes(), getCurrentAdmin()]);
  const waiting = found.kind === "ok" ? await waitingWishes() : [];
  return (
    <PageShell>
      <header>
        <p className="label text-lavender-600">wishes ✦</p>
        <h1 className="mt-1 font-script text-[40px] leading-none text-pink-600 md:text-[48px]">a sky full of wishes</h1>
        <p className="mt-3 max-w-prose text-pretty text-sm text-ink/80">every light up there is something somebody wished for. tap one to read it, and add your own.</p>
      </header>
      {found.kind === "ok" ? (
        <Wishes wishes={found.wishes} isAdmin={!!me} />
      ) : (
        <p className="rounded-md border border-amber-200 bg-amber-100/60 px-3 py-2 text-sm font-semibold text-amber-900">
          {found.kind === "error" ? "the sky is behind clouds just now. reload the page to try again." : me ? "run migration 0038_wishes.sql in supabase to open the sky." : "the sky opens soon. come back in a little while ✦"}
        </p>
      )}
      {waiting.length ? (
        <section>
          <h2 className="label text-lavender-600">waiting for you</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {waiting.map((w) => (
              <WishCard key={w.id} wish={w} />
            ))}
          </ul>
        </section>
      ) : null}
    </PageShell>
  );
}
