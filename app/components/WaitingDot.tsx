import { countWaiting } from "@/lib/supabase/comments";
import { waitingWishes } from "@/lib/supabase/wishes";
import { waitingText } from "@/lib/wishes";

/** For the admin, in the corner of "admin" in the menu: somebody wrote a
 *  comment or a wish that waits. (It takes no room: the menu is full.) */
export async function WaitingDot() {
  const [comments, wishes] = await Promise.all([countWaiting(), waitingWishes()]);
  const waiting = waitingText(comments, wishes.length);
  if (!waiting) return null;
  return (
    <span data-testid="waiting-dot" className="absolute right-1 top-1 block h-2 w-2 rounded-full bg-amber-400">
      <span className="sr-only">{waiting}</span>
    </span>
  );
}
