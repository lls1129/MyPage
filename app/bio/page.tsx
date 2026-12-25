import type { Metadata } from "next";
import Link from "next/link";
import { BioPicture } from "../components/BioPicture";
import { Markdown } from "../components/Markdown";
import { PageHeader } from "../components/PageHeader";
import { PageShell } from "../components/PageShell";
import { Tape } from "../components/Tape";
import { MilkTea } from "../components/drawings";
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
      <article>
        <PageHeader label="about ✦" title={<span className="block break-words">{bio.greeting}</span>} drawing={<MilkTea />} />

        <div className="mt-9 grid grid-cols-1 gap-10 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-14">
          {/* The picture, a few facts and the links, on a card */}
          <aside className="relative self-start rounded-lg border border-pink-100 bg-white px-5 pb-5 pt-8 shadow-soft lg:sticky lg:top-10 lg:px-6">
            <Tape />
            <div className="flex items-center gap-6 lg:flex-col">
              <div className="relative shrink-0">
                <BioPicture url={bio.picture} className="h-24 w-24 border-4 border-white text-4xl shadow-soft ring-1 ring-pink-100 lg:h-36 lg:w-36 lg:text-6xl" />
                <span aria-hidden className="absolute -right-1.5 -top-1 font-script text-2xl leading-none text-pink-400">
                  ✦
                </span>
                <span aria-hidden className="absolute -bottom-1 -left-1.5 font-script text-xl leading-none text-lavender-400">
                  ✿
                </span>
              </div>
              {bio.facts.length > 0 ? (
                <dl className="w-full min-w-0 divide-y divide-dashed divide-pink-100">
                  {bio.facts.map((f, i) => (
                    <div key={i} className="py-2.5 first:pt-0 last:pb-0">
                      <dt className="label text-pink-600">{f.label}</dt>
                      <dd className="mt-1 break-words font-script text-[21px] leading-[1.15] text-pink-800">{f.text}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>

            {links.length > 0 ? (
              <ul className="mt-5 flex flex-wrap gap-2 border-t border-dashed border-pink-100 pt-5">
                {links.map((l, i) => (
                  <li key={i}>
                    <a
                      href={l.href}
                      {...(l.href.startsWith("mailto:") ? {} : { target: "_blank", rel: "me noreferrer" })}
                      className="lift inline-flex items-center rounded-pill border border-lavender-200 bg-lavender-50 px-3 py-1.5 text-xs font-semibold text-lavender-800 hover:border-lavender-400"
                    >
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}

            {admin ? (
              <div className="mt-5 flex flex-col items-start gap-2 border-t border-dashed border-pink-100 pt-5">
                <Link
                  href="/admin/bio"
                  className="lift rounded-pill bg-pink-200 text-white border border-pink-200 hover:border-pink-400 px-4 py-1.5 text-sm font-semibold"
                >
                  ✎ edit this page
                </Link>
                {unfinished.length > 0 ? (
                  <p className="text-[11px] text-lavender-600">
                    {unfinished.join(", ")} {unfinished.length === 1 ? "has" : "have"} no address yet, so visitors
                    don’t see {unfinished.length === 1 ? "it" : "them"}.
                  </p>
                ) : null}
              </div>
            ) : null}
          </aside>

          <section className="min-w-0 max-w-[640px] break-words">
            <Markdown>{bio.text}</Markdown>
            <div aria-hidden className="mt-12 text-center font-script text-3xl text-pink-400">
              ✦ ✿ ✦
            </div>
          </section>
        </div>
      </article>
    </PageShell>
  );
}
