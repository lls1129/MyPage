// Reads for the wishes (migration 0038).

import "server-only";
import { cache } from "react";
import { colorOf, shapeOf, type Wish } from "@/lib/wishes";
import { createAdminClient, isAdminConfigured } from "./admin";
import { readSupabaseEnv } from "./env";
import { isMissingTable } from "./missing";
import { createClient, getCurrentAdmin } from "./server";

/** (Not "*": who sent it is nobody's business, and visitors can't ask.) */
const COLUMNS = "id,name,body,shape,color,shown,by_admin,created_at";

type Row = { id: string; name: string; body: string; shape: string; color: string; shown: boolean; by_admin: boolean; created_at: string };
export const wishFrom = (r: Row): Wish => ({
  id: r.id,
  name: r.name,
  body: r.body,
  shape: shapeOf(r.shape),
  color: colorOf(r.color),
  shown: r.shown,
  byAdmin: r.by_admin,
  createdAt: r.created_at,
});

export type Wishes = { kind: "ok"; wishes: Wish[] } | { kind: "no table" } | { kind: "error" };

/** What everybody can see, newest first. */
export const listWishes = cache(async (): Promise<Wishes> => {
  if (!readSupabaseEnv().configured) return { kind: "no table" };
  try {
    const { data, error } = await (await createClient()).from("wishes").select(COLUMNS).eq("shown", true).order("created_at", { ascending: false }).limit(400);
    if (error) return { kind: isMissingTable(error) ? "no table" : "error" };
    return { kind: "ok", wishes: (data as Row[]).map(wishFrom) };
  } catch {
    return { kind: "error" };
  }
});

/** Those that wait for the admin, newest first; for anybody else, none do. */
export const waitingWishes = cache(async (): Promise<Wish[]> => {
  if (!isAdminConfigured() || !(await getCurrentAdmin())) return [];
  const { data, error } = await createAdminClient().from("wishes").select(COLUMNS).eq("shown", false).order("created_at", { ascending: false }).limit(300);
  return error ? [] : (data as Row[]).map(wishFrom);
});
