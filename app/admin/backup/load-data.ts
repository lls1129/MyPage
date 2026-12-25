import type { BackupData, BackupTable } from "@/lib/backup";
import { backupData, type BackupPart, type BackupPlace } from "./actions";

/** Everything in the database, for the admin's browser. */
export async function loadData(signal: AbortSignal): Promise<BackupData> {
  const data: BackupData = {};
  let next: BackupPlace | null = null;
  do {
    const r: BackupPart | null = await backupData(next).catch(() => null);
    signal.throwIfAborted();
    if (!r) throw new Error("couldn’t reach the server.");
    if (!r.ok) throw new Error(r.error);
    for (const [table, rows] of Object.entries(r.data) as [BackupTable, never[]][]) {
      data[table] = [...(data[table] ?? []), ...rows];
    }
    next = r.next;
  } while (next);
  return data;
}
