import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../../components/PageShell";
import { requireAdminPage } from "@/lib/auth";
import { BIO_KEY, readBio } from "@/lib/bio";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { BioEditor } from "./BioEditor";

export const metadata: Metadata = {
  title: "about you · my world",
};

export const dynamic = "force-dynamic";

export default async function EditBioPage() {
  await requireAdminPage();
  const { data } = isAdminConfigured()
    ? await createAdminClient().from("app_settings").select("value,updated_at").eq("key", BIO_KEY).maybeSingle()
    : { data: null };
  return (
    <PageShell>
      <section className="w-full">
        <Link href="/admin" className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
          ← admin home
        </Link>
        <header className="mt-3">
          <p className="label text-lavender-600">admin · bio ✦</p>
          <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none mt-1">about you</h1>
        </header>
        <BioEditor bio={readBio(data?.value)} updatedAt={(data?.updated_at as string | undefined) ?? null} />
      </section>
    </PageShell>
  );
}
