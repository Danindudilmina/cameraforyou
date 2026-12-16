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

const THEME_SCRIPT = `try{var t=localStorage.getItem("cfy_theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${inter.variable} ${notoSinhala.variable}`} suppressHydrationWarning>
      <head>
        {/* Light / Dark choice saved on this phone, applied before the page paints (no flash). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">
        <I18nProvider messages={getMessages("en")}>{children}</I18nProvider>
      </body>
    </html>
  );
}
