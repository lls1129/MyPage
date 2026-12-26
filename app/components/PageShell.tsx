import { Suspense } from "react";
import { TopNav } from "./TopNav";
import { Footer } from "./Footer";
import { BackToTop } from "./ui/BackToTop";
import { CommandPalette } from "./ui/CommandPalette";
import { DeletedNotice } from "./DeletedNotice";
import { WaitingDot } from "./WaitingDot";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getShellSettings } from "@/lib/supabase/settings";

// The parts that look something up do it on their own: awaited in here, it
// would keep the page's content from starting its own questions.
export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-5 sm:px-8 py-6 flex flex-col gap-8">
      <Nav />
      {/* Page transition: every navigation mounts a fresh PageShell,
          so this fade-and-lift plays on each page change (not on the first
          page of a visit, see PageFade). In-page updates (filters,
          router.refresh) don't remount, so they don't animate. The nav
          above stays still.
          React's <ViewTransition> + experimental.viewTransition was
          tried first but Next's navigations never started a view
          transition here (verified in Chrome), so it's plain CSS. */}
      <main className="page-in flex flex-col gap-8">{children}</main>
      <Footer />
      <BackToTop />
      <Extras />
    </div>
  );
}

async function Nav() {
  const [admin, { whatsNew }] = await Promise.all([getCurrentAdmin(), getShellSettings()]);
  // (The dot comes when it's known; the page doesn't wait for it.)
  const dot = admin ? (
    <Suspense fallback={null}>
      <WaitingDot />
    </Suspense>
  ) : null;
  return <TopNav admin={admin} showNew={whatsNew} dot={dot} />;
}

async function Extras() {
  const [admin, { whatsNew }] = await Promise.all([getCurrentAdmin(), getShellSettings()]);
  return (
    <>
      <CommandPalette showNew={whatsNew} />
      {admin ? <DeletedNotice /> : null}
    </>
  );
}
