import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../../components/PageShell";
import { RenderWorker } from "../../components/composer/RenderWorker";
import { requireAdminPage } from "@/lib/auth";
import { listDeleted, photosCanBeRestored } from "@/lib/supabase/deleted";
import { DeletedList } from "./DeletedList";

export const metadata: Metadata = {
  title: "recently deleted · my world",
};

export const dynamic = "force-dynamic";

export default async function DeletedPage() {
  await requireAdminPage();
  const [items, ready] = await Promise.all([listDeleted(), photosCanBeRestored()]);
  return (
    <PageShell>
      <RenderWorker />
      <section className="max-w-[860px] mx-auto w-full">
        <Link href="/admin" className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
          ← admin home
        </Link>
        <header className="mt-3">
          <p className="label text-lavender-600">admin ✦</p>
          <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none mt-1">
            recently deleted
          </h1>
          <p className="text-sm text-ink/80 mt-3 max-w-prose">
            what you delete waits here until you bring it back or delete it for good. visitors can’t
            see any of it. deleted meals have their own list on{" "}
            <Link href="/meals" className="text-pink-600 underline decoration-pink-200 underline-offset-2 hover:decoration-pink-400 font-semibold">
              the meals page
            </Link>
            .
          </p>
        </header>
        {!ready ? (
          <p className="mt-6 rounded-md bg-amber-100/60 border border-amber-200 px-3 py-2 text-[12px] text-amber-900 font-semibold">
            deleting a photo is still permanent: run migration 0032_recently_deleted.sql in supabase
            to be able to bring photos back.
          </p>
        ) : null}
        <DeletedList items={items} />
      </section>
    </PageShell>
  );
}
