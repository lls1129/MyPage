import { DEFAULT_LOCATION } from "@/lib/astronomy/location";

// Greeting by the time of day where the site lives (Santa Clara).
export function greeting(now: Date): string {
  const h = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: DEFAULT_LOCATION.timezone, hour: "numeric", hourCycle: "h23" }).format(now)
  );
  if (h < 5) return "up late? ☾";
  if (h < 12) return "good morning ☀";
  if (h < 17) return "good afternoon ✿";
  if (h < 21) return "good evening ✦";
  return "good night ☾";
}

export function Hero() {
  return (
    <header className="text-center py-10">
      <h1 className="font-script text-pink-600 leading-none text-[40px] md:text-[56px]">
        welcome to my world
      </h1>
      <p className="label text-lavender-600 mt-2">
        {greeting(new Date())} · drop in, stay a while
      </p>
    </header>
  );
}
