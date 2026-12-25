"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import { removeFavorites, toggleFavorite, useFavorites } from "@/lib/favorites";
import { getFavoritePhotos, type FavPhoto } from "./actions";
import { PlaySign } from "../../components/PlaySign";

export function FavoritesGrid() {
  const ids = useFavorites();
  const [photos, setPhotos] = useState<FavPhoto[] | null>(null);
  const key = ids.join(",");

  useEffect(() => {
    let off = false;
    if (ids.length === 0) {
      setPhotos([]);
      return;
    }
    getFavoritePhotos(ids).then((r) => {
      if (off) return;
      setPhotos(r);
      // Forget favourites that no longer exist (deleted / hidden).
      const found = new Set(r.map((p) => p.id));
      const gone = ids.filter((id) => !found.has(id));
      if (gone.length) removeFavorites(gone);
    });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (photos === null) {
    return <p className="text-sm text-ink/60">gathering your favourites…</p>;
  }
  if (photos.length === 0) {
    return (
      <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center flex flex-col items-center gap-3">
        <p className="font-script text-pink-600 text-3xl leading-none">nothing here yet</p>
        <p className="text-sm text-ink/70 max-w-prose">
          open any photo and tap <span className="font-semibold">♡ favourite</span>{" "}— it&apos;ll wait for you here.
          favourites live in this browser only.
        </p>
        <Link
          href="/photos"
          className="lift rounded-pill px-4 py-2 text-sm font-semibold bg-pink-200 text-white shadow-soft hover:bg-pink-400"
        >
          browse photos →
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink/60">
        {photos.length} favourite{photos.length === 1 ? "" : "s"} · saved in this browser
      </p>
      <ul className="columns-2 md:columns-3 gap-3 [column-fill:_balance]" data-testid="favorites-grid">
        {photos.map((p) => (
          <li key={p.id} className="relative mb-3 break-inside-avoid group">
            <Link
              href={`/photos?photo=${encodeURIComponent(p.id)}`}
              className="lift block rounded-md overflow-hidden border border-pink-100 shadow-soft bg-white"
            >
              <span className="relative block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={optimizedSrc(p.src, 640)}
                  srcSet={optimizedSrcSet(p.src, [384, 640, 828, 1200])}
                  sizes="(min-width: 768px) 33vw, 50vw"
                  alt={p.caption}
                  width={p.w ?? undefined}
                  height={p.h ?? undefined}
                  loading="lazy"
                  className="block w-full h-auto"
                />
                <PlaySign photo={p} />
              </span>
              {p.caption ? (
                <span className="block px-3 py-2 font-script text-pink-800 text-lg leading-tight truncate">{p.caption}</span>
              ) : null}
            </Link>
            <button
              type="button"
              onClick={() => toggleFavorite(p.id)}
              aria-label="remove from favourites"
              title="remove from favourites"
              className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 text-pink-600 border border-pink-100 shadow-soft text-sm opacity-90 hover:opacity-100"
            >
              ♥
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
