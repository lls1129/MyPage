import Link from "next/link";
import { PageShell } from "./components/PageShell";

export const metadata = { title: "lost · my world" };

const PLACES = [
  { href: "/", label: "home", glyph: "✿" },
  { href: "/photos", label: "photos", glyph: "❀" },
  { href: "/astronomy", label: "tonight's sky", glyph: "✦" },
  { href: "/blog", label: "the blog", glyph: "✎" },
];

export default function NotFound() {
  return (
    <PageShell>
      <section className="flex flex-col items-center text-center gap-5 py-10 sm:py-16">
        <div aria-hidden className="relative w-40 h-40">
          <div className="absolute inset-0 rounded-full bg-skynavy-700 shadow-soft" />
          <div className="absolute inset-3 rounded-full bg-gradient-to-br from-lavender-200 to-pink-200 opacity-90" />
          <span className="absolute -top-2 -right-1 text-2xl text-amber-400 animate-pulse">✦</span>
          <span className="absolute bottom-1 -left-3 text-lg text-pink-400">✧</span>
          <span className="absolute inset-0 flex items-center justify-center font-script text-5xl text-pink-800">
            404
          </span>
        </div>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[52px] leading-none">
          drifted off the map
        </h1>
        <p className="text-ink/75 max-w-prose">
          this page isn&apos;t here — maybe it moved, or maybe it was only ever a nice idea.
          here are a few places that definitely exist:
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {PLACES.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className="lift inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
            >
              <span aria-hidden>{p.glyph}</span> {p.label}
            </Link>
          ))}
        </div>
      </section>
    </PageShell>
  );
}
