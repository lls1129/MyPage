import Link from "next/link";
import { PageShell } from "../components/PageShell";
import { requireAdminPage } from "@/lib/auth";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { signOut } from "./actions";
import { countWaiting } from "@/lib/supabase/comments";
import { waitingWishes } from "@/lib/supabase/wishes";
import { waitingText } from "@/lib/wishes";
import { BackupAge } from "./backup/BackupAge";
import { getLastBackup, getShellSettings } from "@/lib/supabase/settings";
import { TabToggle } from "../whats-new/TabToggle";
import { Cassette, Cat, HeartJar, Letters, Notebook, Prints, SleepingCat, Telescope } from "../components/drawings";

export const dynamic = "force-dynamic";

const TOOLS = [
  {
    href: "/admin/photos/upload",
    label: "upload photo",
    desc: "one or many. the day each was taken is read from the file.",
    drawing: <Prints />,
  },
  {
    href: "/admin/astrophotos/upload",
    label: "upload astrophoto",
    desc: "for the slow album under tonight’s sky, with telescope and exposure.",
    drawing: <Telescope />,
  },
  {
    href: "/admin/blog",
    label: "write",
    desc: "blog posts and drafts. publish one when it’s ready, or at a time you set.",
    drawing: <Notebook />,
  },
  {
    href: "/admin/comments",
    label: "comments and wishes",
    desc: "what people wrote under your posts, and wishes for the sky. nobody sees them before you say yes.",
    drawing: <Letters />,
  },
  {
    href: "/admin/bio",
    label: "about you",
    desc: "the bio page: your picture, your words, your links.",
    drawing: <Cat />,
  },
  {
    href: "/admin/music",
    label: "music",
    desc: "what the player in the corner plays: six tunes, and songs of your own.",
    drawing: <Cassette />,
  },
  {
    href: "/admin/deleted",
    label: "recently deleted",
    desc: "photos, astrophotos, posts and pets you deleted. bring them back, or delete them for good.",
    drawing: <SleepingCat />,
  },
  {
    href: "/admin/backup",
    label: "backup",
    desc: "everything on the site in one file: photos, posts, albums, pins, meals.",
    drawing: <HeartJar />,
  },
];

export default async function AdminHome() {
  await requireAdminPage();
  const [user, settings, lastBackup, comments, wishes] = await Promise.all([getCurrentAdmin(), getShellSettings(), getLastBackup(), countWaiting(), waitingWishes()]);
  const waiting = waitingText(comments, wishes.length);

  return (
    <PageShell>
      <section className="max-w-[680px] mx-auto w-full mt-6">
        <header>
          <p className="label text-lavender-600">admin ✦</p>
          <h1 className="font-script text-pink-600 text-[44px] md:text-[52px] leading-none mt-2">
            welcome back ✿
          </h1>
          <p className="text-sm text-ink/80 mt-3">
            signed in as <strong className="text-pink-800">{user?.email}</strong>
          </p>
        </header>

        <ul className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {TOOLS.map((tool) => (
            <li key={tool.href}>
              <Link
                href={tool.href}
                className="lift block h-full rounded-lg bg-white border border-pink-100 shadow-soft p-5 hover:border-pink-200"
              >
                <div className="flex items-center gap-4">
                  <div className="w-[72px] shrink-0">{tool.drawing}</div>
                  <div className="min-w-0">
                    <p className="font-script text-pink-800 text-xl leading-tight">
                      {tool.label}
                    </p>
                    <p className="text-xs text-ink/75 mt-1 leading-relaxed">
                      {tool.desc}
                    </p>
                    {tool.href === "/admin/comments" && waiting ? (
                      <p className="mt-1.5 text-xs font-semibold text-amber-900">{waiting}</p>
                    ) : null}
                    {tool.href === "/admin/backup" ? (
                      <div className="mt-1.5">
                        <BackupAge last={lastBackup} />
                      </div>
                    ) : null}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>

        {/* Temporary "what's new" tab — remove with app/whats-new. */}
        <div className="mt-4 rounded-lg bg-white border border-pink-100 shadow-soft p-5 flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-script text-pink-800 text-xl leading-tight">✦ the “what’s new” tab</p>
            <Link href="/whats-new" className="text-xs font-semibold text-pink-600 hover:text-pink-800 shrink-0">
              open the page →
            </Link>
          </div>
          <TabToggle visible={settings.whatsNew} />
        </div>

        <form action={signOut} className="mt-8">
          <button
            type="submit"
            className="lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-4 py-2 text-sm font-semibold"
          >
            ↻ sign out
          </button>
        </form>
      </section>
    </PageShell>
  );
}
