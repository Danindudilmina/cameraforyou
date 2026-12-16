import { Archivo, Inter, Noto_Sans_Sinhala } from "next/font/google";

// next/font downloads these at build time and serves them from our own domain (self-hosted).

/** Headings: Archivo with its width axis, used slightly wide to echo the wordmark. */
export const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

/** Body text. */
export const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

/** Sinhala. Not preloaded: the browser only downloads it when Sinhala text is shown. */
export const notoSinhala = Noto_Sans_Sinhala({
  subsets: ["sinhala"],
  variable: "--font-noto-sinhala",
  display: "swap",
  preload: false,
});
