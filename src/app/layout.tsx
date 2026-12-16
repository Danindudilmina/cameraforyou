import type { Metadata, Viewport } from "next";
import { archivo, inter, notoSinhala } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Camera For You: camera rental in Moratuwa",
    template: "%s | Camera For You",
  },
  description: "Cameras, lenses and lighting to rent in Moratuwa. Capture it your way.",
  // Preview builds stay out of search engines until launch (Phase 5).
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${inter.variable} ${notoSinhala.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
