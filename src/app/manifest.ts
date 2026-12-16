import type { MetadataRoute } from "next";

/** Lets customers add the site to their phone's home screen (spec 12). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Camera For You",
    short_name: "Camera For You",
    description: "Cameras, lenses and lighting to rent in Moratuwa, Bambalapitiya and Galle.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/brand/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
