"use client";

import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import Link from "next/link";
import type { Photo } from "@/lib/supabase/photos";
import type { PinFeed } from "./feed-actions";
import type { LunarHit } from "@/lib/astronomy/lunar-features";

export function FeedCard({
  feed,
  linkedPhotos = [],
}: {
  feed: PinFeed | null;
  linkedPhotos?: Photo[];
}) {
  if (!feed || feed.kind === "empty") return null;

  if (feed.kind === "error") {
    return (
      <CardShell tint="travel">
        <strong className="block text-pink-600 text-[11px] uppercase tracking-wider mb-1">
          ✦ feed error
        </strong>
        <p className="text-sm text-ink/85">{feed.message}</p>
      </CardShell>
    );
  }

  if (feed.kind === "earth-travel") {
    return (
      <CardShell tint="travel">
        <strong className="block text-pink-600 text-[11px] uppercase tracking-wider mb-1">
          ✈ travel guide
        </strong>
        {feed.guides.length > 0 ? (
          <ul className="flex flex-col gap-2 mt-1 mb-3 pb-3 border-b border-pink-200/60">
            {feed.guides.map((g) => (
              <li key={g.url} className="text-sm leading-snug">
                <a
                  href={g.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-pink-800 hover:text-pink-600"
                >
                  {g.title.replace(/\//g, " · ")}
                </a>{" "}
                <span className="text-[11px] text-lavender-600 font-semibold">
                  wikivoyage guide · {(g.distanceM / 1000).toFixed(1)} km
                </span>
                {g.extract ? (
                  <span className="block font-serif text-ink/85 text-[13px] mt-0.5 line-clamp-2">
                    {g.extract}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {feed.articles.length === 0 ? (
          <p className="text-sm text-ink/85">
            no nearby Wikipedia articles within 10km. probably remote ocean or
            unmapped.
          </p>
        ) : (
          <ul className="flex flex-col gap-3 mt-1">
            {feed.articles.slice(0, 3).map((a) => (
              <li key={a.url} className="flex gap-3">
                {a.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={optimizedSrc(a.thumbnail, 128)}
                    alt=""
                    className="w-12 h-12 object-cover rounded-sm border border-pink-100 shrink-0"
                  />
                ) : null}
                <div className="min-w-0">
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-pink-800 text-sm hover:text-pink-600 leading-snug"
                  >
                    {a.title}
                  </a>
                  <p className="text-[11px] text-lavender-600 font-semibold">
                    {(a.distanceM / 1000).toFixed(1)} km away
                  </p>
                  {a.extract ? (
                    <p className="font-serif text-ink/85 text-[13px] leading-snug mt-1 line-clamp-3">
                      {a.extract}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardShell>
    );
  }

  if (feed.kind === "earth-diary") {
    return (
      <CardShell tint="diary">
        <strong className="block text-lavender-600 text-[11px] uppercase tracking-wider mb-1">
          ✿ my memories
        </strong>
        {linkedPhotos.length > 0 ? (
          <>
            <p className="text-sm text-ink/85">
              {linkedPhotos.length} photo{linkedPhotos.length === 1 ? "" : "s"}{" "}
              from this place.
            </p>
            <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-3">
              {linkedPhotos.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/photos?photo=${encodeURIComponent(p.id)}`}
                    className="block aspect-square rounded-sm overflow-hidden border border-lavender-200 hover:border-lavender-400"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={optimizedSrc(p.image_url, 384)}
                      alt={p.caption || ""}
                      loading="lazy"
                      style={
                        p.rotation
                          ? { transform: `rotate(${p.rotation}deg)` }
                          : undefined
                      }
                      className="w-full h-full object-cover"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-ink/85">
            {feed.photoCount === 0
              ? "no photos in your album yet."
              : `your album has ${feed.photoCount} photo${feed.photoCount === 1 ? "" : "s"} so far.`}{" "}
            <Link
              href="/photos"
              className="text-lavender-600 underline decoration-lavender-200 underline-offset-2 hover:decoration-lavender-400 font-semibold"
            >
              browse the album →
            </Link>
          </p>
        )}
      </CardShell>
    );
  }

  if (feed.kind === "earth-astronomy") {
    const cloudLabel =
      feed.cloudCoverPct === null
        ? "—"
        : `${Math.round(feed.cloudCoverPct)}%`;
    const params = new URLSearchParams({
      lat: feed.lat.toFixed(4),
      lon: feed.lon.toFixed(4),
      tz: feed.timezone,
      name: "pin",
    });
    return (
      <CardShell tint="astronomy">
        <strong className="block text-amber-600 text-[11px] uppercase tracking-wider mb-1">
          ✦ sky tonight
        </strong>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-ink/85 mt-1">
          <li>
            <span className="text-amber-600 font-semibold">sunset</span>{" "}
            <span className="font-mono">{feed.sunset}</span>
          </li>
          <li>
            <span className="text-amber-600 font-semibold">sunrise</span>{" "}
            <span className="font-mono">{feed.sunrise}</span>
          </li>
          <li>
            <span className="text-amber-600 font-semibold">moon</span>{" "}
            {feed.moonPhase} · {Math.round(feed.moonIllumination * 100)}%
          </li>
          <li>
            <span className="text-amber-600 font-semibold">cloud</span>{" "}
            {cloudLabel}
          </li>
        </ul>
        <p className="text-xs text-amber-800 mt-2">
          <Link
            href={{ pathname: "/astronomy", query: Object.fromEntries(params) }}
            className="underline decoration-amber-200 underline-offset-2 hover:decoration-amber-400 font-semibold"
          >
            full sky tool for this spot →
          </Link>
        </p>
      </CardShell>
    );
  }

  if (feed.kind === "moon-travel") {
    return (
      <CardShell tint="travel">
        <strong className="block text-pink-600 text-[11px] uppercase tracking-wider mb-1">
          ✈ nearest landings
        </strong>
        <LunarList hits={feed.landings} accent="pink" />
        <p className="text-[11px] text-ink/60 mt-2">
          pin is in the {feed.region.toLowerCase()}
          {feed.features[0] ? <> · near {feed.features[0].name}</> : null}.
        </p>
      </CardShell>
    );
  }

  if (feed.kind === "moon-diary") {
    return (
      <CardShell tint="diary">
        <strong className="block text-lavender-600 text-[11px] uppercase tracking-wider mb-1">
          ✿ my moon notes
        </strong>
        <p className="text-sm text-ink/85">
          your observations around{" "}
          <em className="text-lavender-800">
            {feed.features[0]?.name ?? feed.region.toLowerCase()}
          </em>
          . telescope photos live in{" "}
          <Link
            href="/astronomy"
            className="text-lavender-600 underline decoration-lavender-200 underline-offset-2 hover:decoration-lavender-400 font-semibold"
          >
            the astrophoto album
          </Link>
          .
        </p>
      </CardShell>
    );
  }

  if (feed.kind === "moon-astronomy") {
    return (
      <CardShell tint="astronomy">
        <strong className="block text-amber-600 text-[11px] uppercase tracking-wider mb-1">
          ✦ named features nearby
        </strong>
        <LunarList hits={feed.features} accent="amber" />
        {feed.landings[0] ? (
          <p className="text-[11px] text-ink/60 mt-2">
            closest landing: {feed.landings[0].name} ·{" "}
            {formatKm(feed.landings[0].distanceKm)}
          </p>
        ) : null}
      </CardShell>
    );
  }

  return null;
}

function CardShell({
  tint,
  children,
}: {
  tint: "travel" | "diary" | "astronomy";
  children: React.ReactNode;
}) {
  const bg =
    tint === "travel"
      ? "from-pink-100 to-pink-50"
      : tint === "diary"
        ? "from-lavender-100 to-lavender-50"
        : "from-amber-100/70 to-amber-100/30";
  return (
    <div
      className={`rounded-md px-4 py-3 bg-gradient-to-br ${bg} border border-pink-100`}
    >
      {children}
    </div>
  );
}

function formatKm(km: number): string {
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString()} km`;
}

// Compact list of lunar features for Moon pin cards: name (links to
// Wikipedia), type + distance / "you're inside", and a one-line note.
function LunarList({
  hits,
  accent,
}: {
  hits: LunarHit[];
  accent: "pink" | "amber";
}) {
  if (hits.length === 0) return null;
  const nameCls = accent === "pink" ? "text-pink-800" : "text-amber-800";
  const metaCls = accent === "pink" ? "text-pink-600" : "text-amber-600";
  return (
    <ul className="flex flex-col gap-2">
      {hits.map((h) => (
        <li key={h.name} className="text-sm leading-snug">
          <a
            href={h.wikiUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${nameCls} font-semibold hover:underline`}
          >
            {h.name}
          </a>{" "}
          <span className={`text-[11px] font-semibold ${metaCls}`}>
            {h.type}
            {h.size > 0 ? ` · ${formatKm(h.size)} across` : ""} ·{" "}
            {h.inside ? "you're inside ✦" : `${formatKm(h.distanceKm)} away`}
          </span>
          <span className="block text-[12px] text-ink/75">{h.note}</span>
        </li>
      ))}
    </ul>
  );
}
