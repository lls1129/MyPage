import { TopNav } from "./TopNav";
import { Footer } from "./Footer";
import { BackToTop } from "./ui/BackToTop";
import { CommandPalette } from "./ui/CommandPalette";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getShellSettings } from "@/lib/supabase/settings";

export async function PageShell({ children }: { children: React.ReactNode }) {
  const [admin, settings] = await Promise.all([getCurrentAdmin(), getShellSettings()]);
  // Temporary "what's new" tab — see app/whats-new/page.tsx.
  const showNew = settings.whatsNew;
  return (
    <div className="mx-auto w-full max-w-[1100px] px-5 sm:px-8 py-6 flex flex-col gap-8">
      <TopNav admin={admin} showNew={showNew} />
      {/* Page transition: every navigation mounts a fresh PageShell,
          so this fade-and-lift plays on each page change (and softly on
          first load). In-page updates (filters, router.refresh) don't
          remount, so they don't animate. The nav above stays still.
          React's <ViewTransition> + experimental.viewTransition was
          tried first but Next's navigations never started a view
          transition here (verified in Chrome), so it's plain CSS. */}
      <div className="page-in flex flex-col gap-8">{children}</div>
      <Footer />
      <BackToTop />
      <CommandPalette showNew={showNew} />
    </div>
  );
}
