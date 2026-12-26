import { howMany } from "@/lib/comments";
import { countWaiting } from "@/lib/supabase/comments";

/** For the admin, in the corner of "admin" in the menu: somebody wrote a
 *  comment that waits. (It takes no room: the menu is full.) */
export async function WaitingDot() {
  const waiting = await countWaiting();
  if (!waiting) return null;
  return (
    <span data-testid="waiting-dot" className="absolute right-1 top-1 block h-2 w-2 rounded-full bg-amber-400">
      <span className="sr-only">{howMany(waiting, "comment")} waiting</span>
    </span>
  );
}
