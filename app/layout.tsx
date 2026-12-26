import type { Metadata, Viewport } from "next";
import { Quicksand, Caveat, Dancing_Script, Shadows_Into_Light, Nunito, Lora } from "next/font/google";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getShellSettings } from "@/lib/supabase/settings";
import { normalizeStyle, isDarkTheme, STYLE_COOKIES, THEMES, type SiteStyle } from "@/lib/theme";
import { EffectsLayer } from "./components/theme/EffectsLayer";
import { MusicCorner } from "./components/music/MusicCorner";
import { PageFade } from "./components/PageFade";
import { OPEN_GRAPH } from "@/lib/preview";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

const quicksand = Quicksand({
  variable: "--font-quicksand",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: ["500", "700"],
});

// The little signs in the texts (✦ ✿ → ✎ …), the same on every device. Made by
// app/fonts/make-signs.py, which also prints this range.
const signs = localFont({
  src: "./fonts/signs.woff2",
  variable: "--font-signs",
  weight: "100 900",
  display: "block",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+2190-2194, U+2197, U+21B5-21B7, U+21BA-21BB, U+21C4, U+2315, U+2318, U+25A2, U+25B6, U+25B8, U+25BE, U+25C6, U+25C9, U+25CB, U+25CD-25D0, U+2600-2601, U+2605-2606, U+2610, U+262F-2630, U+263E, U+2661, U+2665, U+2699, U+2702, U+2708, U+270E, U+2713, U+2715, U+2725-2727, U+273A, U+273F-2741, U+2744, U+275A, U+2764, U+2913, U+2922, U+29C9",
    },
  ],
});

// Optional fonts from the style picker. Not preloaded: the browser only
// downloads one when a visitor picks it.
const dancing = Dancing_Script({ variable: "--font-dancing", subsets: ["latin"], weight: ["500", "700"], preload: false, display: "swap" });
const shadows = Shadows_Into_Light({ variable: "--font-shadows", subsets: ["latin"], weight: "400", preload: false, display: "swap" });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], weight: ["400", "500", "600", "700"], preload: false, display: "swap" });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], weight: ["400", "500", "600", "700"], preload: false, display: "swap" });

/** The site default (admin's choice) with this visitor's picks on top. */
async function resolveStyle(): Promise<{ style: SiteStyle; base: SiteStyle }> {
  const [jar, settings] = await Promise.all([cookies(), getShellSettings()]);
  const base = normalizeStyle(settings.siteStyle);
  const style = normalizeStyle(
    {
      theme: jar.get(STYLE_COOKIES.theme)?.value,
      script: jar.get(STYLE_COOKIES.script)?.value,
      body: jar.get(STYLE_COOKIES.body)?.value,
      effect: jar.get(STYLE_COOKIES.effect)?.value,
      corners: jar.get(STYLE_COOKIES.corners)?.value,
    },
    base
  );
  return { style, base };
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: "my world ✿",
  description: "a personal corner of the internet",
  // Link previews take the title and description of each page.
  openGraph: OPEN_GRAPH,
  twitter: { card: "summary_large_image" },
  alternates: { types: { "application/rss+xml": "/blog/rss.xml" } },
};

// Without this, iOS Safari renders the page into a 980px layout
// viewport and scales it down to fit, which makes
// visualViewport.scale ≈ 0.4. Pointer-event clientX/Y and
// getBoundingClientRect() end up in different coordinate spaces and
// the overlay drawing offset grows linearly with distance from the
// origin. Locking width=device-width / scale=1 puts them back in
// sync.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

/** Out here, and not in the pages, so that it plays on from page to page.
 *  When it's hidden, the admin still has it. */
async function MusicHere() {
  const { music } = await getShellSettings();
  if (!(music.tunes || music.songs.length) || !(music.shown || (await getCurrentAdmin()))) return null;
  return <MusicCorner songs={music.songs} tunes={music.tunes} />;
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { style, base } = await resolveStyle();
  return (
    <html
      lang="en"
      className={`${signs.variable} ${quicksand.variable} ${caveat.variable} ${dancing.variable} ${shadows.variable} ${nunito.variable} ${lora.variable}`}
      data-theme={style.theme}
      data-script-font={style.script}
      data-body-font={style.body}
      data-effect={style.effect}
      data-corners={style.corners}
      // What "↺ site default" in the style picker goes back to.
      data-site-default={JSON.stringify(base)}
      style={{ colorScheme: isDarkTheme(style.theme) ? "dark" : "light" }}
    >
      <head>
        {/* Mobile browser bar tint follows the theme's page colour. */}
        <meta name="theme-color" content={THEMES.find((t) => t.id === style.theme)?.swatch[0] ?? "#FBEAF0"} />
      </head>
      <body className="min-h-screen">
        {children}
        <EffectsLayer />
        <PageFade />
        <Suspense fallback={null}>
          <MusicHere />
        </Suspense>
      </body>
    </html>
  );
}
