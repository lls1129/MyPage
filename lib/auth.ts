import { redirect } from "next/navigation";
import { createClient, getCurrentAdmin } from "./supabase/server";
import { getAdminEmail, readSupabaseEnv } from "./supabase/env";

// Throws-via-redirect if the caller isn't the admin. Use at the top of every
// admin Server Action so it can't be invoked from outside the admin session.
export async function requireAdmin(redirectTo = "/login") {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const adminEmail = getAdminEmail();
  if (!user || !adminEmail || user.email?.toLowerCase() !== adminEmail) {
    redirect(`${redirectTo}?next=/admin`);
  }
  return { id: user.id, email: user.email! };
}

// The same for pages: the first line of every page under /admin. proxy.ts and
// the admin layout check too, but Next runs a page even when the layout around
// it turns somebody away, so a page must not count on them.
export async function requireAdminPage() {
  // Without Supabase there is nothing to see; the layout says what to set up.
  if (readSupabaseEnv().configured && !(await getCurrentAdmin())) redirect("/login?next=/admin");
}
