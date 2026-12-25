import { readSupabaseEnv } from "./env";
import { createClient } from "./server";
import { createAdminClient, isAdminConfigured } from "./admin";
import { chunks } from "./chunks";
import { isLive } from "@/lib/deleted";

export type Astrophoto = {
  id: string;
  image_url: string;
  object_name: string;
  caption: string;
  taken_at: string | null;
  hidden: boolean;
  rotation: number;
  flipped: boolean;
  width: number | null;
  height: number | null;
  telescope: string | null;
  mount: string | null;
  camera: string | null;
  exposure_stack: string | null;
  processing: string | null;
  location: string | null;
  created_at: string;
  album_id: string | null;
  // Per-photo decoration overrides. NULL = inherit album setting.
  // See resolveDecoration() in lib/supabase/photos.ts for the
  // shared fallback rule.
  cover_frame: string | null;
  cover_filter: string | null;
  cover_frame_width: string | null;
  cover_overlays: unknown[];
  crop_x: number;
  crop_y: number;
  crop_w: number;
  crop_h: number;
  sort_order: number;
  // Finished picture (migration 0031): every visual edit rendered into
  // one image. NULL until first rendered; see lib/compose.
  rendered_url?: string | null;
  rendered_key?: string | null;
  rendered_w?: number | null;
  rendered_h?: number | null;
  // Set while it is in "recently deleted" (migration 0032).
  removed_at?: string | null;
};

export type AstrophotosResult =
  | { kind: "ok"; astrophotos: Astrophoto[] }
  | { kind: "unconfigured" }
  | { kind: "schema-missing" }
  | { kind: "error"; message: string };

export type AstrophotoResult =
  | { kind: "ok"; astrophoto: Astrophoto }
  | { kind: "not-found" }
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

export async function listAstrophotos(): Promise<AstrophotosResult> {
  const { configured } = readSupabaseEnv();
  if (!configured) return { kind: "unconfigured" };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("astrophotos")
      .select("*")
      .order("taken_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("id"); // same instant: always in the same order
    if (error) return classify(error);
    return { kind: "ok", astrophotos: ((data ?? []) as Astrophoto[]).filter(isLive) };
  } catch (e) {
    return { kind: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

export async function listAllAstrophotosAsAdmin(): Promise<AstrophotosResult> {
  if (!isAdminConfigured()) return { kind: "unconfigured" };
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("astrophotos")
      .select("*")
      .order("taken_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("id"); // same instant: always in the same order
    if (error) return classify(error);
    return { kind: "ok", astrophotos: ((data ?? []) as Astrophoto[]).filter(isLive) };
  } catch (e) {
    return { kind: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

/** Only what the visitor may see. */
export async function fetchAstrophotosByIds(ids: string[]): Promise<Astrophoto[]> {
  if (!ids.length || !readSupabaseEnv().configured) return [];
  try {
    const supabase = await createClient();
    const parts = await Promise.all(chunks(ids).map((part) => supabase.from("astrophotos").select("*").in("id", part)));
    return parts.flatMap((r) => (r.data ?? []) as Astrophoto[]).filter(isLive);
  } catch {
    return [];
  }
}

// asAdmin: read through the service-role client so admin can open
// HIDDEN astrophotos (RLS only lets visitors read non-hidden rows —
// clicking a hidden card in the admin grid used to 404).
export async function getAstrophoto(
  id: string,
  asAdmin = false
): Promise<AstrophotoResult> {
  const { configured } = readSupabaseEnv();
  if (!configured) return { kind: "unconfigured" };
  try {
    const supabase =
      asAdmin && isAdminConfigured() ? createAdminClient() : await createClient();
    const { data, error } = await supabase
      .from("astrophotos")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) return classify(error);
    if (!data || !isLive(data)) return { kind: "not-found" };
    return { kind: "ok", astrophoto: data as Astrophoto };
  } catch (e) {
    return { kind: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

export function storageKeyFromAstrophotoUrl(url: string): string | null {
  const marker = "/storage/v1/object/public/astrophotos/";
  const i = url.indexOf(marker);
  if (i === -1) return null;
  const tail = url.slice(i + marker.length);
  return tail.split("?")[0] || null;
}

/** This astrophoto and every other version of it (rows that show the same
 *  original file), newest first. Visitors get the visible ones only. */
export async function listAstrophotoVersions(photo: Astrophoto, asAdmin: boolean): Promise<Astrophoto[]> {
  try {
    const client = asAdmin && isAdminConfigured() ? createAdminClient() : await createClient();
    const { data } = await client
      .from("astrophotos")
      .select("*")
      .eq("image_url", photo.image_url)
      .order("created_at", { ascending: false })
      .order("id"); // same instant: always in the same order
    return ((data ?? []) as Astrophoto[]).filter(isLive);
  } catch {
    return [];
  }
}
