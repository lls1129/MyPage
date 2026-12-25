import Link from "next/link";
import { PageShell } from "./components/PageShell";
import { MoonCat } from "./components/drawings";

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
      <section className="flex flex-col items-center text-center gap-5 pt-4 pb-8">
        <div className="w-[240px] sm:w-[280px]">
          <MoonCat />
        </div>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[52px] leading-none">
          drifted off the map
        </h1>
        <p className="text-ink/75 max-w-prose">
          there&apos;s nothing at this address. maybe it moved, or maybe it was only ever a nice idea.
          here are a few places that do exist:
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
