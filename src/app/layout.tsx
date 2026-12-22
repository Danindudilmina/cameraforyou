import type { Metadata, Viewport } from "next";
import { archivo, inter, notoSinhala } from "./fonts";
import { getMessages } from "@/i18n";
import { isLive } from "@/lib/launch";
import { siteUrl } from "@/lib/booking/token";
import { I18nProvider } from "@/i18n/client";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const live = await isLive();
  return {
    metadataBase: new URL(siteUrl()),
    title: {
      default: "Camera For You: camera rental in Moratuwa, Bambalapitiya and Galle",
      template: "%s | Camera For You",
    },
    description: "Cameras, lenses and lighting to rent in Moratuwa, Bambalapitiya and Galle. Choose your dates, see the price and book online.",
    applicationName: "Camera For You",
    appleWebApp: { capable: true, title: "Camera For You", statusBarStyle: "black" },
    openGraph: { type: "website", siteName: "Camera For You", locale: "en_LK" },
    // Search engines are kept out until launch (SITE_LIVE=true and no demo data).
    robots: live ? { index: true, follow: true } : { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

/*
 * Netlify adds an empty line and a comment ("This site is hosted on Netlify…") inside <head>. React stops at the line
 * (error 418), builds the whole page again and loses the theme and splash marks on <html>. Both go before React starts.
 */
const HEAD_SCRIPT = `try{[].slice.call(document.head.childNodes).forEach(function(n){if(n.nodeType===3&&!n.data.trim()||n.nodeType===8&&/hosted on Netlify/.test(n.data))n.remove()})}catch(e){}`;

const THEME_SCRIPT = `try{var t=localStorage.getItem("cfy_theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

/*
 * Splash screen: plays once per browser visit to the customer site (any first page).
 * On admin, QR and design pages, on later page loads and with reduced motion, data-intro-seen is set at once.
 * A tap or key press skips it.
 */
const INTRO_SCRIPT = `try{var d=document.documentElement,s=sessionStorage,p=location.pathname;if(/^\\/(admin|q|design)(\\/|$)/.test(p)||s.getItem("cfy_intro")||matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.introSeen="1"}else{s.setItem("cfy_intro","1");var e=function(){d.dataset.introSeen="1"};setTimeout(e,2400);addEventListener("pointerdown",e,{once:true});addEventListener("keydown",e,{once:true})}}catch(e){document.documentElement.dataset.introSeen="1"}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${inter.variable} ${notoSinhala.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
        {/* Light / Dark choice saved on this phone, applied before the page paints (no flash). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
      </head>
      {/* Browser extensions (colour pickers, grammar checkers) add attributes to <body>: not our error. */}
      <body className="min-h-dvh antialiased" suppressHydrationWarning>
        <I18nProvider messages={getMessages("en")}>{children}</I18nProvider>
      </body>
    </html>
  );
}
