import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../../components/PageShell";
import { requireAdminPage } from "@/lib/auth";
import { isAdminConfigured } from "@/lib/supabase/admin";
import { getLastBackup } from "@/lib/supabase/settings";
import { BackupAge } from "./BackupAge";
import { BackupButton } from "./BackupButton";
import { Restore } from "./Restore";

export const metadata: Metadata = {
  title: "backup · my world",
};

export const dynamic = "force-dynamic";

export default async function BackupPage() {
  await requireAdminPage();
  const last = await getLastBackup();
  return (
    <PageShell>
      <section className="max-w-[640px] mx-auto w-full">
        <Link href="/admin" className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
          ← admin home
        </Link>
        <header className="mt-3">
          <p className="label text-lavender-600">admin ✦</p>
          <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none mt-1">backup</h1>
          <p className="text-sm text-ink/80 mt-3 max-w-prose">
            everything on your site in one zip file to keep: every photo and video as you uploaded it and
            how it looks on the site, your posts, albums, pins, pets, meals and settings. nothing on the
            site changes.
          </p>
          <p className="text-sm text-ink/80 mt-2 max-w-prose">
            hidden and deleted things are in it too, so keep the file to yourself.
          </p>
          <div className="mt-3">
            <BackupAge last={last} />
          </div>
        </header>
        <BackupButton ready={isAdminConfigured()} />
        <Restore ready={isAdminConfigured()} />
      </section>
    </PageShell>
  );
}
