"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { canUndoDelete, isLive } from "@/lib/deleted";
import { latLonOf, pinPositionAt, type PinPosition } from "@/lib/pin-position";
import { pinLabel } from "@/lib/places";
import { createAdminClient } from "@/lib/supabase/admin";
import { chunks } from "@/lib/supabase/chunks";
import { listPins, type Pin, type PinBody, type PinType } from "@/lib/supabase/pins";
import type { PinChoice, Spot } from "./spots";

export async function createPin(input: {
  body: PinBody;
  type: PinType;
  position: [number, number, number];
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  await requireAdmin();
  if (input.body !== "earth" && input.body !== "moon") {
    return { ok: false, error: "Invalid body." };
  }
  if (!["travel", "diary", "astronomy"].includes(input.type)) {
    return { ok: false, error: "Invalid type." };
  }
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("pins")
    .insert({
      body: input.body,
      type: input.type,
      position_x: input.position[0],
      position_y: input.position[1],
      position_z: input.position[2],
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true, id: data.id as string };
}

export async function updatePinNote(id: string, note: string) {
  await requireAdmin();
  if (!id) return { ok: false, error: "Missing id." };
  const admin = createAdminClient();
  const { error } = await admin
    .from("pins")
    .update({ note: note.slice(0, 4000) })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true };
}

export async function updatePinType(id: string, type: PinType) {
  await requireAdmin();
  if (!id) return { ok: false, error: "Missing id." };
  if (!["travel", "diary", "astronomy"].includes(type)) {
    return { ok: false, error: "Invalid type." };
  }
  const admin = createAdminClient();
  const { error } = await admin
    .from("pins")
    .update({ type })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true };
}

export async function movePin(id: string, position: PinPosition): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  if (!id || position.length !== 3 || !position.every(Number.isFinite)) return { ok: false, error: "that isn’t a spot" };
  const [position_x, position_y, position_z] = position;
  const { error } = await createAdminClient().from("pins").update({ position_x, position_y, position_z }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true };
}

export async function deletePin(id: string) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "Missing id." };
  return removePins("id", id);
}

/** Move pins to "recently deleted", or delete them for good where the
 *  database can't do that yet (before migration 0035). */
async function removePins(
  column: "id" | "body",
  value: string
): Promise<{ ok: true; undoable: boolean; ids: string[] } | { ok: false; error: string }> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("pins").select("*").eq(column, value);
  if (error) return { ok: false, error: error.message };
  const pins = ((data ?? []) as Pin[]).filter(isLive);
  const ids = pins.map((p) => p.id);
  const undoable = pins.some(canUndoDelete);
  const removed_at = new Date().toISOString();
  for (const part of chunks(ids)) {
    const table = admin.from("pins");
    const { error: e } = await (undoable ? table.update({ removed_at }) : table.delete()).in("id", part);
    if (e) return { ok: false, error: e.message };
  }
  revalidatePath("/explore");
  return { ok: true, undoable, ids };
}

export async function linkPinPhotos(id: string, photoIds: string[]) {
  await requireAdmin();
  if (!id) return { ok: false, error: "Missing id." };
  const admin = createAdminClient();
  const { error } = await admin
    .from("pins")
    .update({ photo_ids: photoIds })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true };
}

export async function setExplorePinMode(mode: "inline" | "popup") {
  await requireAdmin();
  if (mode !== "inline" && mode !== "popup") {
    return { ok: false, error: "Invalid mode." };
  }
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: "explore_pin_mode", value: mode, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true };
}

export async function setPinDisplayMode(mode: "dot" | "card") {
  await requireAdmin();
  if (mode !== "dot" && mode !== "card") {
    return { ok: false, error: "Invalid mode." };
  }
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: "explore_pin_display", value: mode, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true };
}

export async function setCardPhotoMode(mode: "on-select" | "always") {
  await requireAdmin();
  if (mode !== "on-select" && mode !== "always") {
    return { ok: false, error: "Invalid mode." };
  }
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: "explore_card_photo", value: mode, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true };
}

export async function clearPinsForBody(body: PinBody) {
  await requireAdmin();
  if (body !== "earth" && body !== "moon") {
    return { ok: false as const, error: "Invalid body." };
  }
  return removePins("body", body);
}

async function asChoice(pin: Pin): Promise<PinChoice> {
  const { id, body, photo_ids } = pin;
  return { id, body, photo_ids, name: await pinLabel(pin), ...latLonOf([pin.position_x, pin.position_y, pin.position_z]) };
}

/** Every pin, for choosing one to put pictures on. Newest first. */
export async function pinsToChoose(): Promise<{ ok: true; pins: PinChoice[] } | { ok: false; error: string }> {
  await requireAdmin();
  const r = await listPins();
  if (r.kind !== "ok") return { ok: false, error: "your pins couldn’t be loaded. try again in a moment." };
  return { ok: true, pins: await Promise.all(r.pins.map(asChoice)) };
}

/** Put pictures on a pin, or on a new one at a spot that has none. */
export async function putOnGlobe(
  pictureIds: string[],
  at: { pinId: string } | Spot
): Promise<{ ok: true; pin: PinChoice } | { ok: false; error: string }> {
  await requireAdmin();
  if (!pictureIds.length) return { ok: false, error: "nothing selected" };
  const admin = createAdminClient();
  let change;
  if ("pinId" in at) {
    const found = await livePin(admin, at.pinId);
    if (!found.ok) return found;
    const photo_ids = Array.from(new Set([...(found.pin.photo_ids ?? []), ...pictureIds]));
    change = admin.from("pins").update({ photo_ids }).eq("id", at.pinId);
  } else {
    const [position_x, position_y, position_z] = pinPositionAt(at.lat, at.lon);
    change = admin.from("pins").insert({
      body: at.body === "moon" ? "moon" : "earth",
      type: "diary",
      note: at.name.slice(0, 200),
      position_x,
      position_y,
      position_z,
      photo_ids: Array.from(new Set(pictureIds)),
    });
  }
  const { data, error } = await change.select("*").single();
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true, pin: await asChoice(data as Pin) };
}

/** `madeAs`: the note `putOnGlobe` gave the pin, if it was made just now for
 *  these pictures. Then it goes away with the last one, unless somebody has
 *  written on it since. */
export async function takeOffGlobe(
  pictureIds: string[],
  pinId: string,
  madeAs: string | null
): Promise<{ ok: true; left: string[]; gone: boolean } | { ok: false; error: string }> {
  await requireAdmin();
  const admin = createAdminClient();
  const found = await livePin(admin, pinId);
  if (!found.ok) return found;
  const { photo_ids, note, type } = found.pin;
  const left = (photo_ids ?? []).filter((id) => !pictureIds.includes(id));
  const gone = madeAs !== null && !left.length && note === madeAs && type === "diary";
  const table = admin.from("pins");
  const { error } = await (gone ? table.delete() : table.update({ photo_ids: left })).eq("id", pinId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/explore");
  return { ok: true, left, gone };
}

async function livePin(
  admin: ReturnType<typeof createAdminClient>,
  id: string
): Promise<{ ok: true; pin: Pin } | { ok: false; error: string }> {
  const { data, error } = await admin.from("pins").select("*").eq("id", id).maybeSingle();
  if (error) return { ok: false, error: error.message };
  return data && isLive(data) ? { ok: true, pin: data as Pin } : { ok: false, error: "that pin is gone. reload the page." };
}
