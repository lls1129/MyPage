import { finishedOf } from "@/lib/compose/finished";
import type { createAdminClient } from "./admin";
import { fetchAstrophotosByIds } from "./astrophotos";
import { readSupabaseEnv } from "./env";
import { fetchPhotosByIds, type Photo } from "./photos";
import { createClient } from "./server";

export type PinBody = "earth" | "moon";
export type PinType = "travel" | "diary" | "astronomy";

export type Pin = {
  id: string;
  body: PinBody;
  type: PinType;
  position_x: number;
  position_y: number;
  position_z: number;
  note: string;
  /** Photos and astrophotos, in the order they were added. */
  photo_ids: string[];
  created_at: string;
  // Set while it is in "recently deleted" (migration 0035).
  removed_at?: string | null;
};

/** A picture on a pin, as the globe shows it. */
export type PinPicture = {
  id: string;
  src: string;
  name: string;
  /** Where it lives on the site. */
  href: string;
  /** For the viewer on the globe. Astrophotos have a page of their own. */
  photo?: Photo;
};

export type PinsResult =
  | { kind: "ok"; pins: Pin[] }
  | { kind: "unconfigured" }
  | { kind: "schema-missing" }
  | { kind: "error"; message: string };

function classify(error: { code?: string; message: string }) {
  const looksLikeMissingTable =
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /does not exist/i.test(error.message) ||
    /schema cache/i.test(error.message);
  return looksLikeMissingTable
    ? ({ kind: "schema-missing" } as const)
    : ({ kind: "error", message: error.message } as const);
}

export async function listPins(): Promise<PinsResult> {
  const { configured } = readSupabaseEnv();
  if (!configured) return { kind: "unconfigured" };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("pins")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) return classify(error);
    // photo_ids was added in migration 0005 — default it to [] for rows
    // returned before the migration was run so client useEffects don't crash
    // on `.length` of undefined.
    const pins = (data ?? []).map((row) => ({
      ...row,
      photo_ids: Array.isArray(row.photo_ids) ? row.photo_ids : [],
    })) as Pin[];
    return { kind: "ok", pins };
  } catch (e) {
    return { kind: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

/** The pictures on these pins, by id. What the visitor may not see is left out. */
export async function picturesOn(pins: Pin[]): Promise<Record<string, PinPicture>> {
  const ids = Array.from(new Set(pins.flatMap((p) => p.photo_ids)));
  const [photos, astrophotos] = await Promise.all([fetchPhotosByIds(ids), fetchAstrophotosByIds(ids)]);
  const pictures: PinPicture[] = [
    ...Array.from(photos.values(), (photo) => ({
      id: photo.id,
      src: finishedOf(photo)?.src ?? "",
      name: photo.caption,
      href: `/photos?photo=${encodeURIComponent(photo.id)}`,
      photo,
    })),
    ...astrophotos.map((a) => ({
      id: a.id,
      src: finishedOf(a)?.src ?? "",
      name: a.object_name,
      href: `/astronomy/photo/${a.id}`,
    })),
  ];
  return Object.fromEntries(pictures.map((p) => [p.id, p]));
}

/** A photo that becomes an astrophoto (or the other way round) gets a new id,
 *  and keeps its place on the globe. */
export async function replaceOnPins(admin: ReturnType<typeof createAdminClient>, oldId: string, newId: string) {
  const { data } = await admin.from("pins").select("id,photo_ids").contains("photo_ids", [oldId]);
  for (const pin of (data ?? []) as Pick<Pin, "id" | "photo_ids">[]) {
    const photo_ids = pin.photo_ids.map((id) => (id === oldId ? newId : id));
    await admin.from("pins").update({ photo_ids }).eq("id", pin.id);
  }
}
