import { DEFAULT_LOCATION } from "@/lib/astronomy/location";
import { moonAt } from "@/lib/astronomy/moon";
import { nextPhaseEvents } from "@/lib/astronomy/moon-events";
import { MoonStripClient } from "./MoonStripClient";

/** Worked out here for the site's own place; the browser then does it again
 *  for the place this visitor has chosen on the astronomy page. */
export function MoonStrip() {
  const now = new Date();
  return <MoonStripClient initialSnapshot={moonAt(now, DEFAULT_LOCATION)} nowISO={now.toISOString()} events={nextPhaseEvents(now, 1)} />;
}
