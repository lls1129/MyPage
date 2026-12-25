// Reads for the admin's "recently deleted" page.

import "server-only";
import { picturesIn } from "@/lib/blog";
import { finishedOf } from "@/lib/compose/finished";
import type { DeletedKind } from "@/lib/deleted";
import { pinLabel } from "@/lib/places";
import { createAdminClient, isAdminConfigured } from "./admin";
import type { Pin } from "./pins";

export type DeletedItem = {
  kind: DeletedKind;
  id: string;
  name: string;
  /** Picture to recognise it by. */
  image: string | null;
  removed_at: string;
};

type Shown = Pick<DeletedItem, "name" | "image">;
const SOURCES: Record<DeletedKind, { table: string; item: (row: Record<string, unknown>) => Shown | Promise<Shown> }> = {
  photo: {
    table: "photos",
    item: (r) => ({ name: (r.caption as string) || "untitled", image: finishedOf(r)?.src ?? null }),
  },
  astrophoto: {
    table: "astrophotos",
    item: (r) => ({ name: (r.object_name as string) || "untitled", image: finishedOf(r)?.src ?? null }),
  },
  post: {
    table: "blog_posts",
    item: (r) => ({ name: (r.title as string) || "untitled", image: picturesIn((r.body as string) ?? "")[0] ?? null }),
  },
  pet: {
    table: "pets",
    item: (r) => ({ name: r.name as string, image: (r.image_url as string | null) ?? null }),
  },
  pin: {
    table: "pins",
    item: async (r) => ({ name: await pinLabel(r as Pin), image: null }),
  },
};

/** Everything that can be brought back, newest first. Kinds whose table
 *  or removed_at column doesn't exist yet are simply empty. */
export async function listDeleted(): Promise<DeletedItem[]> {
  if (!isAdminConfigured()) return [];
  const admin = createAdminClient();
  const lists = await Promise.all(
    (Object.keys(SOURCES) as DeletedKind[]).map(async (kind) => {
      const { data } = await admin
        .from(SOURCES[kind].table)
        .select("*")
        .not("removed_at", "is", null)
        .order("removed_at", { ascending: false });
      return Promise.all(
        (data ?? []).map(
          async (r): Promise<DeletedItem> => ({
            kind,
            id: r.id as string,
            removed_at: r.removed_at as string,
            ...(await SOURCES[kind].item(r)),
          })
        )
      );
    })
  );
  return lists.flat().sort((a, b) => (a.removed_at < b.removed_at ? 1 : -1));
}

/** How many are waiting there, for the link on a page. */
export async function countDeleted(kind: DeletedKind): Promise<number> {
  if (!isAdminConfigured()) return 0;
  const { count } = await createAdminClient()
    .from(SOURCES[kind].table)
    .select("id", { count: "exact", head: true })
    .not("removed_at", "is", null);
  return count ?? 0;
}

/** Is migration 0032 in place, so that photos can be brought back? */
export async function photosCanBeRestored(): Promise<boolean> {
  if (!isAdminConfigured()) return false;
  const { error } = await createAdminClient().from("photos").select("removed_at").limit(1);
  return !error;
}
