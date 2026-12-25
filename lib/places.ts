import "server-only";
import { isTimezone } from "./astronomy/location";
import { latLonOf } from "./pin-position";
import { earthPlace, moonPlace } from "./place-names";
import type { Pin, PinBody } from "./supabase/pins";

/** The time zone at a spot. The weather service knows, borders and open sea
 *  included. Null when it doesn't answer. */
export async function zoneAt(lat: number, lon: number): Promise<string | null> {
  try {
    const res = await fetch(
      // To about a kilometre.
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=cloud_cover&timezone=auto`,
      { next: { revalidate: 30 * 24 * 60 * 60 }, signal: AbortSignal.timeout(2500) }
    );
    if (!res.ok) return null;
    const zone: unknown = (await res.json())?.timezone;
    return typeof zone === "string" && isTimezone(zone) ? zone : null;
  } catch {
    return null;
  }
}

/** "Japan", "Pacific Ocean", "Mare Imbrium". Empty when nobody knows. */
export async function placeName(body: PinBody, lat: number, lon: number): Promise<string> {
  return body === "moon" ? moonPlace(lat, lon) : earthPlace(await zoneAt(lat, lon), lat, lon);
}

/** What to call a pin in a list: by its note, or else by where it is. */
export async function pinLabel(pin: Pin): Promise<string> {
  const note = pin.note.trim().split("\n")[0];
  if (note) return note.length > 60 ? `${note.slice(0, 59)}…` : note;
  const { lat, lon } = latLonOf([pin.position_x, pin.position_y, pin.position_z]);
  const place = await placeName(pin.body, lat, lon);
  return `${pin.type} pin${place ? `, ${place}` : ""}`;
}
