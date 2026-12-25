// "Recently deleted": deleted things keep their row, stamped with
// removed_at, until the admin deletes them forever. Shared by server and
// client code.

/** What /admin/deleted can hold. Meals keep their own list on /meals. */
export type DeletedKind = "photo" | "astrophoto" | "post" | "pet" | "pin";

export type Removable = { removed_at?: string | null };

/** Not in "recently deleted". Also true while the column doesn't exist
 *  yet (before migration 0032), so nothing disappears. */
export function isLive(row: Removable): boolean {
  return !row.removed_at;
}

/** Can this row be deleted with a way back? False before migration 0032:
 *  the column is missing and deleting is permanent. */
export function canUndoDelete(row: object): boolean {
  return "removed_at" in row;
}

/** The question to ask before deleting. */
export function deleteQuestion(what: string, undoable: boolean): string {
  return undoable
    ? `Delete ${what}? You can bring it back from “recently deleted”.`
    : `Delete ${what}? This can’t be undone.`;
}
