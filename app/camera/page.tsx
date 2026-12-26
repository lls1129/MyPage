import type { Metadata } from "next";
import { PageShell } from "../components/PageShell";
import { PhotoBooth } from "../components/drawings";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { Camera } from "./Camera";

export const metadata: Metadata = {
  title: "camera · my world",
  description: "a little photo booth: cat ears, soft skin, starry skies and postcards. nothing leaves your device",
};

export default async function CameraPage() {
  return (
    <PageShell>
      <Camera canKeep={Boolean(await getCurrentAdmin())} drawing={<PhotoBooth />} />
    </PageShell>
  );
}
