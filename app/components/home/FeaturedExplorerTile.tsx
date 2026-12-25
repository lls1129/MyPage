import Link from "next/link";
import { MoonDisk } from "@/app/astronomy/components/MoonDisk";
import { DEFAULT_LOCATION } from "@/lib/astronomy/location";
import { moonAt } from "@/lib/astronomy/moon";

// The same stars for everybody: x, y in percent, size, and whether they twinkle.
const STARS = Array.from({ length: 70 }, (_, i) => {
  const [a, b, c] = [12.9898, 78.233, 37.719].map((k) => (((Math.sin((i + 1) * k) * 43758.5453) % 1) + 1) % 1);
  return { x: (a * 100).toFixed(1), y: (b * 100).toFixed(1), size: (0.6 + 1.7 * c * c).toFixed(2), twinkles: i % 9 === 0 };
});

/** The way to the explorer: the Earth as it's lit at this hour, and the Moon
 *  with the phase it has today. */
export function FeaturedExplorerTile() {
  const now = new Date();
  const hour = String(now.getUTCHours()).padStart(2, "0");
  return (
    <Link
      href="/explore"
      className="theme-keep night group lift relative col-span-1 row-span-2 block aspect-[4/3] overflow-hidden rounded-lg border-2 border-[color:var(--mw-surface,#fff)] bg-[radial-gradient(ellipse_at_72%_40%,#2B2468_0%,#1A1740_50%,#0F0D2E_100%)] text-cream shadow-soft md:col-span-2 md:row-span-2 md:aspect-auto"
    >
      <span aria-hidden className="absolute inset-0">
        {STARS.map((s, i) => (
          <span
            key={i}
            className={"absolute rounded-full bg-cream " + (s.twinkles ? "twinkle" : "opacity-60")}
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.size}px`, height: `${s.size}px`, animationDelay: s.twinkles ? `${(i % 5) * -1.3}s` : undefined }}
          />
        ))}
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/globe/1/home/earth-${hour}.webp`}
        alt=""
        width={840}
        height={840}
        decoding="async"
        className="absolute -right-[7%] top-[4%] aspect-square w-[72%] max-w-none transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none md:-right-[4%] md:top-[3%] md:h-[108%] md:w-auto"
      />
      <span aria-hidden className="absolute left-[9%] top-[11%] scale-[0.72] sm:scale-100">
        <MoonDisk phaseFraction={moonAt(now, DEFAULT_LOCATION).phaseFraction} size={64} glow darkColor="#1D1A45" />
      </span>
      <span aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top_right,rgba(15,13,46,0.88)_8%,rgba(15,13,46,0.35)_38%,transparent_58%)]" />

      <span className="absolute inset-x-5 bottom-5 md:inset-x-7 md:bottom-6">
        <span className="label block text-pink-200">3d explorer</span>
        <span className="mt-1 block font-script text-[28px] leading-[1.1] text-cream md:text-[36px]">
          spin the earth
          <br />
          and the moon ✦
        </span>
        <span className="mt-2.5 inline-block rounded-pill border border-cream/25 bg-cream/10 px-3.5 py-1.5 text-xs font-semibold backdrop-blur-sm transition-colors group-hover:bg-cream/20">step inside →</span>
      </span>
      <span className="absolute right-4 top-3.5 hidden text-[11px] font-medium text-cream/60 sm:block">the earth right now</span>
    </Link>
  );
}
