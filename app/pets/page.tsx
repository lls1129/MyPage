import type { Metadata } from "next";
import { PageShell } from "../components/PageShell";
import { listPets, listAllPetsAsAdmin } from "@/lib/supabase/pets";
import { countDeleted } from "@/lib/supabase/deleted";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { PetsGrid } from "./PetsGrid";
import { PetDoor } from "./PetDoor";
import { PageHeader } from "../components/PageHeader";
import { Cat, SleepingCat } from "../components/drawings";

export const metadata: Metadata = {
  title: "pets · my world",
  description: "a little corner for the pets in our world",
};

export const dynamic = "force-dynamic";

export default async function PetsPage() {
  const admin = await getCurrentAdmin();
  const isAdmin = admin !== null;
  const [result, deletedCount] = await Promise.all([
    isAdmin ? listAllPetsAsAdmin() : listPets(),
    isAdmin ? countDeleted("pet") : 0,
  ]);
  const pets = result.kind === "ok" ? result.pets : [];

  return (
    <PageShell>
      <PageHeader
        label="pets ♡"
        title="our little crew"
        intro="a place for the small and furry ones: their names, their breeds, and the things only the people who live with them know."
        drawing={<Cat />}
      />

      {result.kind === "schema-missing" ? (
        <p className="text-sm text-pink-700 font-semibold mt-6">
          the pets table is missing — run migration 0029 in supabase to enable
          this section.
        </p>
      ) : result.kind === "error" ? (
        <p className="text-sm text-pink-700 font-semibold mt-6">
          {result.message}
        </p>
      ) : (
        <PetsGrid pets={pets} isAdmin={isAdmin} deletedCount={deletedCount} nobody={<SleepingCat />} />
      )}
      <PetDoor className="mt-8" />
    </PageShell>
  );
}
