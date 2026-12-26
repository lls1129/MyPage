import { PageShell } from "./components/PageShell";
import { PetDoor } from "./pets/PetDoor";
import { Hero } from "./components/home/Hero";
import { UtilityStrip } from "./components/home/UtilityStrip";
import { HomeGrid } from "./components/home/HomeGrid";
import { MealStrip } from "./components/home/MealStrip";
import { MemoryStrip } from "./components/home/MemoryStrip";
import { MoonStrip } from "./components/home/MoonStrip";
import { DeepSkyStrip } from "./components/home/DeepSkyStrip";
import { GamesStrip } from "./components/home/GamesStrip";
import { WishStrip } from "./components/home/WishStrip";
import { CameraStrip } from "./components/home/CameraStrip";

export default function Home() {
  return (
    <PageShell>
      <Hero />
      <UtilityStrip />
      <HomeGrid />
      <div className="grid gap-4 lg:grid-cols-3 [&>:not(:only-child):first-child]:lg:col-span-2 [&>:only-child]:lg:col-span-3">
        <MemoryStrip />
        <PetDoor tall />
      </div>
      <div className="grid gap-4 lg:grid-cols-2 [&>:only-child]:lg:col-span-2">
        <MoonStrip />
        <DeepSkyStrip />
      </div>
      <MealStrip />
      <CameraStrip />
      <WishStrip />
      <GamesStrip />
    </PageShell>
  );
}
