import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../../components/PageShell";
import { FavoritesGrid } from "./FavoritesGrid";

export const metadata: Metadata = {
  title: "my favourites · my world",
  description: "photos you've hearted",
  robots: { index: false },
};

export default function FavoritesPage() {
  return (
    <PageShell>
      <header className="mt-2">
        <Link href="/photos" className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
          ← all photos
        </Link>
        <p className="label text-lavender-600 mb-2 mt-2">photos ✦</p>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">my favourites ♡</h1>
      </header>
      <FavoritesGrid />
    </PageShell>
  );
}
