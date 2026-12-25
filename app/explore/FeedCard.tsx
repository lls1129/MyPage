"use client";

import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import Link from "next/link";
import type { PinPicture } from "@/lib/supabase/pins";
import type { PinFeed } from "./feed-actions";
import type { LunarHit } from "@/lib/astronomy/lunar-features";

export function FeedCard({
  feed,
  pictures = [],
}: {
  feed: PinFeed | null;
  pictures?: PinPicture[];
}) {
  if (!feed || feed.kind === "empty") return null;

  if (feed.kind === "error") {
    return (
      <CardShell tint="travel" title="✦ feed error">
        <p className="text-sm text-ink/85">{feed.message}</p>
      </CardShell>
    );
  }

  if (feed.kind === "earth-travel") {
    return (
      <CardShell tint="travel" title="✈ around here">
        {feed.guides.length + feed.articles.length === 0 ? (
          <p className="text-sm text-ink/85">
            nothing on Wikipedia within 10 km of here. a quiet place, or the open sea.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {feed.guides.map((g) => (
              <Reading key={g.url} href={g.url} title={g.title.replace(/\//g, " · ")} from="wikivoyage guide" metres={g.distanceM} text={g.extract} />
            ))}
            {feed.articles.slice(0, 4).map((a) => (
              <Reading key={a.url} href={a.url} title={a.title} from="wikipedia" metres={a.distanceM} text={a.extract} picture={a.thumbnail} />
            ))}
          </ul>
        )}
      </CardShell>
    );
  }

  if (feed.kind === "earth-diary") {
    return (
      <CardShell tint="diary" title="✿ my memories">
        {pictures.length > 0 ? (
          <FromHere pictures={pictures} />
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
      <CardShell tint="astronomy" title="✦ sky tonight">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-ink/85 mt-1">
          <li>
            <span className="text-amber-800 font-semibold">sunset</span>{" "}
            <span className="tabular-nums">{feed.sunset}</span>
          </li>
          <li>
            <span className="text-amber-800 font-semibold">sunrise</span>{" "}
            <span className="tabular-nums">{feed.sunrise}</span>
          </li>
          <li>
            <span className="text-amber-800 font-semibold">moon</span>{" "}
            {feed.moonPhase} · {Math.round(feed.moonIllumination * 100)}%
          </li>
          <li>
            <span className="text-amber-800 font-semibold">cloud</span>{" "}
            {cloudLabel}
          </li>
        </ul>
        <p className="text-[11px] text-ink/60 mt-2">
          {feed.timezoneKnown ? "times on the clocks there." : "the time zone there isn’t known right now, so the times can be a little off."}
        </p>
        <p className="text-xs text-amber-800 mt-1">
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
      <CardShell tint="travel" title="✈ nearest landings">
        <LunarList hits={feed.landings} accent="pink" />
      </CardShell>
    );
  }

  if (feed.kind === "moon-diary") {
    return (
      <CardShell tint="diary" title="✿ my moon notes">
        {pictures.length > 0 ? (
          <FromHere pictures={pictures} />
        ) : (
          <p className="text-sm text-ink/85">
            your observations around <em className="text-lavender-800">{feed.features[0].name}</em>. telescope photos
            live in{" "}
            <Link
              href="/astronomy"
              className="text-lavender-600 underline decoration-lavender-200 underline-offset-2 hover:decoration-lavender-400 font-semibold"
            >
              the astrophoto album
            </Link>
            .
          </p>
        )}
      </CardShell>
    );
  }

  if (feed.kind === "moon-astronomy") {
    return (
      <CardShell tint="astronomy" title="✦ named features nearby">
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

function FromHere({ pictures }: { pictures: PinPicture[] }) {
  return (
    <>
      <p className="text-sm text-ink/85">
        {pictures.length} photo{pictures.length === 1 ? "" : "s"} from this place.
      </p>
      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-3">
        {pictures.slice(0, 8).map((p) => (
          <li key={p.id}>
            <Link
              href={p.href}
              className="block aspect-square rounded-sm overflow-hidden border border-lavender-200 hover:border-lavender-400"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={optimizedSrc(p.src, 384)} alt={p.name} loading="lazy" className="w-full h-full object-cover" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

const TINTS = {
  travel: ["from-pink-100/80 to-pink-50", "text-pink-600"],
  diary: ["from-lavender-100/80 to-lavender-50", "text-lavender-600"],
  astronomy: ["from-amber-100/60 to-amber-100/20", "text-amber-800"],
};

function CardShell({ tint, title, children }: { tint: keyof typeof TINTS; title: string; children: React.ReactNode }) {
  const [ground, ink] = TINTS[tint];
  return (
    <section className={`rounded-lg border border-pink-100 bg-gradient-to-br p-4 sm:p-5 ${ground}`}>
      <h2 className={`label mb-2.5 ${ink}`}>{title}</h2>
      {children}
    </section>
  );
}

/** Something to read about a place, elsewhere. */
function Reading({ href, title, from, metres, text, picture }: { href: string; title: string; from: string; metres: number; text?: string | null; picture?: string | null }) {
  return (
    <li>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="lift flex h-full gap-3 rounded-md border border-pink-100 bg-white p-3 hover:border-pink-200"
      >
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={optimizedSrc(picture, 256)} alt="" loading="lazy" className="h-[72px] w-[72px] shrink-0 rounded-sm object-cover" />
        ) : null}
        <span className="min-w-0">
          <span className="block text-sm font-semibold leading-snug text-pink-800">{title}</span>
          <span className="block text-[11px] font-semibold text-lavender-600">
            {from} · {(metres / 1000).toFixed(1)} km away
          </span>
          {text ? <span className="mt-1 line-clamp-3 font-serif text-[13px] leading-snug text-ink/85">{text}</span> : null}
        </span>
      </a>
    </li>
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
  const metaCls = accent === "pink" ? "text-pink-600" : "text-amber-800";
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
            {h.inside ? "you’re inside ✦" : `${formatKm(h.distanceKm)} away`}
          </span>
          <span className="block text-[12px] text-ink/75">{h.note}</span>
        </li>
      ))}
    </ul>
  );
}
