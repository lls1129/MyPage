import { useEffect, useState } from "react";
import type { PinBody } from "@/lib/supabase/pins";

const asked = new Map<string, Promise<string>>();

/** What the spot is called. Shows nothing until that's known, and when
 *  nobody knows. */
export function PlaceName({ body, lat, lon }: { body: PinBody; lat: number; lon: number }) {
  const spot = `/explore/place?body=${body}&lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
  const [known, setKnown] = useState({ spot: "", name: "" });
  useEffect(() => {
    let current = true;
    if (!asked.has(spot)) {
      asked.set(
        spot,
        fetch(spot)
          .then((r) => (r.ok ? r.text() : ""))
          .catch(() => "")
      );
    }
    asked.get(spot)!.then((name) => {
      if (!name) asked.delete(spot); // next time, ask again
      if (current) setKnown({ spot, name });
    });
    return () => {
      current = false;
    };
  }, [spot]);
  return known.spot === spot ? known.name : null;
}
