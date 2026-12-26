import Link from "next/link";
import { Light, Night } from "@/app/wishes/Light";
import "@/app/wishes/wishes.css";
import { listWishes } from "@/lib/supabase/wishes";
import { COLOR_NAMES, floats, SHAPES, wishes } from "@/lib/wishes";

/** A piece of the sky of /wishes, with the newest lights in it. */
export async function WishStrip() {
  const found = await listWishes();
  if (found.kind !== "ok") return null;
  // (While there are few, some of its own light it up.)
  const lights = found.wishes.slice(0, 7).map(({ id, shape, color }) => ({ id, shape, color }));
  for (let i = lights.length; i < 5; i++) lights.push({ id: `light-${i}`, shape: SHAPES[i], color: COLOR_NAMES[i] });
  const many = found.wishes.length;
  return (
    <Link href="/wishes" data-testid="wish-strip" className="night theme-keep lift group relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-lg border border-skynavy-500 p-5 text-cream shadow-soft sm:min-h-[190px] sm:p-6">
      <Night house={false} />
      <span aria-hidden className="absolute inset-y-0 right-0 w-full max-sm:top-[34%] max-sm:h-[52%] sm:w-[62%]">
        {lights.map((l, i) => (
          <span key={l.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${((i + 0.5) / lights.length) * 100}%`, top: `${[58, 34, 62, 30, 54, 36, 60][i]}%` }}>
            <span className="floats-by block" style={{ "--wait": `${floats(l.id, i).wait}s`, "--slow": `${floats(l.id, i).slow}s` } as React.CSSProperties}>
              <Light shape={l.shape} color={l.color} className="h-14 sm:h-[76px]" />
            </span>
          </span>
        ))}
      </span>
      <span className="relative">
        <span className="label block text-pink-200">wishes ✦</span>
        <span className="mt-1 block font-script text-[28px] leading-tight sm:text-[32px]">a sky full of wishes</span>
      </span>
      <span className="relative text-xs font-semibold text-cream/85 group-hover:text-cream">
        {many > 1 ? `${wishes(many)} so far, ` : ""}let one of yours fly →
      </span>
    </Link>
  );
}
