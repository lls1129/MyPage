import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../../components/PageShell";
import { FavoritesGrid } from "./FavoritesGrid";
import { PageHeader } from "../../components/PageHeader";
import { HeartJar } from "../../components/drawings";

export const metadata: Metadata = {
  title: "my favourites · my world",
  description: "photos you’ve hearted",
  robots: { index: false },
};

export default function FavoritesPage() {
  return (
    <PageShell>
      <PageHeader
        label={
          <Link href="/photos" className="text-pink-600 hover:text-pink-800">
            ← all photos
          </Link>
        }
        title="my favourites"
        drawing={<HeartJar />}
      />
      <FavoritesGrid />
    </PageShell>
  );
}
