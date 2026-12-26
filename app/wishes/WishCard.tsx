import { photoDateLabel } from "@/lib/photo-date";
import type { Wish } from "@/lib/wishes";
import { Light } from "./Light";
import { WishTools } from "./WishTools";

/** One that waits, for the admin. */
export const WishCard = ({ wish }: { wish: Wish }) => (
  <li data-wish-card={wish.id} className="flex items-start gap-3 rounded-lg border border-dashed border-amber-400 bg-white p-4">
    <Light shape={wish.shape} color={wish.color} glow={false} className="h-14 shrink-0" />
    <div className="min-w-0 flex-1">
      <p className="text-xs font-semibold text-lavender-600">
        {wish.name ? <span className="text-sm text-pink-800">{wish.name} </span> : null}
        {photoDateLabel(wish.createdAt, "short")?.toLowerCase()}
      </p>
      {/* Plain text: whatever somebody writes, nothing in it can run. */}
      <p className="mt-1 break-words font-serif text-[15px] leading-relaxed text-ink/90">{wish.body}</p>
      <WishTools id={wish.id} shown={false} />
    </div>
  </li>
);
