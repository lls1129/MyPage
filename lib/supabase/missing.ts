// Telling "this column / table isn't there yet" apart from real errors, so
// the site keeps working between a deploy and its SQL being run.

type DbError = { code?: string; message: string } | null | undefined;

/** Postgres says 42703; PostgREST says PGRST204 when writing. */
export function isMissingColumn(error: DbError, column?: string): boolean {
  if (!error) return false;
  const missing = error.code === "42703" || error.code === "PGRST204";
  return missing && (!column || error.message.includes(column));
}

/** Postgres says 42P01; PostgREST says PGRST205. */
export function isMissingTable(error: DbError): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /relation .* does not exist|could not find the table/i.test(error.message)
  );
}

/**
 * Run a query that leaves out deleted rows. Where the removed_at column
 * doesn't exist yet nothing can be deleted, so the same query runs again
 * without that condition.
 */
export async function withoutDeleted<R extends { error: DbError }>(
  query: (skipDeleted: boolean) => PromiseLike<R>
): Promise<R> {
  const r = await query(true);
  return isMissingColumn(r.error, "removed_at") ? query(false) : r;
}
