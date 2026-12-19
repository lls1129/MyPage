import type { Metadata, Viewport } from "next";
import { Quicksand, Caveat, Noto_Serif_TC, Dancing_Script, Shadows_Into_Light, Nunito, Lora } from "next/font/google";
import { cookies } from "next/headers";
import { getShellSettings } from "@/lib/supabase/settings";
import { normalizeStyle, isDarkTheme, STYLE_COOKIES, THEMES, type SiteStyle } from "@/lib/theme";
import { EffectsLayer } from "./components/theme/EffectsLayer";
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

// Traditional Chinese serif for the divination stick / formal labels.
// CJK fonts are large so we skip preload — they'll load on demand.
const notoSerifTC = Noto_Serif_TC({
  variable: "--font-noto-serif-tc",
  weight: ["500", "700"],
  preload: false,
  display: "swap",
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
  openGraph: {
    title: "my world ✿",
    description: "a personal corner of the internet",
    type: "website",
    siteName: "my world",
  },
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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { style, base } = await resolveStyle();
  return (
    <html
      lang="en"
      className={`${quicksand.variable} ${caveat.variable} ${notoSerifTC.variable} ${dancing.variable} ${shadows.variable} ${nunito.variable} ${lora.variable}`}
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
      </body>
    </html>
  );
}
