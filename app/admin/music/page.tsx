import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../../components/PageShell";
import { requireAdminPage } from "@/lib/auth";
import { MUSIC_KEY, readMusic } from "@/lib/music";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { MusicEditor } from "./MusicEditor";

export const metadata: Metadata = {
  title: "music · my world",
};

export const dynamic = "force-dynamic";

export default async function MusicPage() {
  await requireAdminPage();
  const { data, error } = isAdminConfigured()
    ? await createAdminClient().from("app_settings").select("value,updated_at").eq("key", MUSIC_KEY).maybeSingle()
    : { data: null, error: null };
  return (
    <PageShell>
      <section className="mx-auto w-full max-w-[760px]">
        <Link href="/admin" className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
          ← admin home
        </Link>
        <header className="mt-3">
          <p className="label text-lavender-600">admin · music ✦</p>
          <h1 className="mt-1 font-script text-[40px] leading-none text-pink-600 md:text-[48px]">music</h1>
          <p className="mt-3 max-w-prose text-sm text-ink/80">
            the little round button in the lower left corner of every page. it never starts by itself: whoever wants music presses it.
          </p>
        </header>
        {error ? (
          <p className="mt-6 text-sm text-ink/75">the songs couldn’t be loaded just now. reload the page to try again.</p>
        ) : (
          <MusicEditor music={readMusic(data?.value)} updatedAt={(data?.updated_at as string | undefined) ?? null} />
        )}
      </section>
    </PageShell>
  );
}
