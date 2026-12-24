import type { Metadata } from "next";
import Link from "next/link";
import { BioPicture } from "../components/BioPicture";
import { Markdown } from "../components/Markdown";
import { PageShell } from "../components/PageShell";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getBio } from "@/lib/supabase/settings";

export const metadata: Metadata = {
  title: "bio · my world",
  description: "a little about who's behind this corner of the internet",
};

export const dynamic = "force-dynamic";

export default async function BioPage() {
  const [bio, admin] = await Promise.all([getBio(), getCurrentAdmin()]);
  const links = bio.links.filter((l) => l.href);
  const unfinished = bio.links.filter((l) => !l.href).map((l) => l.label);

  return (
    <PageShell>
      <article className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-10 lg:gap-14 mt-4">
        {/* Side column — picture, facts, links */}
        <aside className="flex flex-col items-center lg:items-start gap-6 lg:sticky lg:top-8 self-start">
          <div className="relative">
            <BioPicture url={bio.picture} className="w-32 h-32 border-2 border-white shadow-soft text-5xl" />
            <span
              aria-hidden
              className="absolute -top-2 -right-1 font-script text-pink-400 text-2xl"
            >
              ✦
            </span>
            <span
              aria-hidden
              className="absolute -bottom-2 -left-2 font-script text-lavender-400 text-xl"
            >
              ✿
            </span>
          </div>

          {bio.facts.length > 0 ? (
            <dl className="flex flex-col gap-4 w-full max-w-[240px] lg:max-w-none">
              {bio.facts.map((f, i) => (
                <div key={i}>
                  <dt className="label text-pink-600">{f.label}</dt>
                  <dd className="text-ink/90 text-sm font-medium mt-1 break-words">{f.text}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {links.length > 0 ? (
            <ul className="flex flex-wrap justify-center lg:justify-start gap-2 w-full">
              {links.map((l, i) => (
                <li key={i}>
                  <a
                    href={l.href}
                    {...(l.href.startsWith("mailto:") ? {} : { target: "_blank", rel: "me noreferrer" })}
                    className="lift inline-flex items-center rounded-pill px-3 py-1.5 text-xs font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}

          {admin ? (
            <div className="flex flex-col items-center lg:items-start gap-2">
              <Link
                href="/admin/bio"
                className="lift rounded-pill bg-pink-200 text-white border border-pink-200 hover:border-pink-400 px-4 py-1.5 text-sm font-semibold"
              >
                ✎ edit this page
              </Link>
              {unfinished.length > 0 ? (
                <p className="text-[11px] text-lavender-600 max-w-[240px] text-center lg:text-left">
                  {unfinished.join(", ")} {unfinished.length === 1 ? "has" : "have"} no address yet, so visitors
                  don’t see {unfinished.length === 1 ? "it" : "them"}.
                </p>
              ) : null}
            </div>
          ) : null}
        </aside>

        {/* Main editorial column */}
        <section className="max-w-[640px] min-w-0">
          <p className="label text-lavender-600 mb-2">about ✦</p>
          <h1 className="font-script text-pink-600 text-[40px] md:text-[56px] leading-none break-words">
            {bio.greeting}
          </h1>

          <div className="mt-8 break-words">
            <Markdown>{bio.text}</Markdown>
          </div>

          <div
            aria-hidden
            className="mt-12 text-center font-script text-pink-400 text-3xl"
          >
            ✦ ✿ ✦
          </div>
        </section>
      </article>
    </PageShell>
  );
}
