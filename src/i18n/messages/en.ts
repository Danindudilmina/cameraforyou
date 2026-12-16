/**
 * English interface text. This file is the source of truth for every message key.
 * Sinhala (si.ts) and Tamil (ta.ts) provide the same keys; missing keys fall back to English.
 */
export const en = {
  brand: {
    name: "Camera For You",
    tagline: "Capture it your way.",
    taglineShort: "CAPTURE IT YOUR WAY.",
  },
  common: {
    close: "Close",
    back: "Back",
    retry: "Try again",
    loading: "Loading",
    offline: "You're offline. Check your connection and try again.",
  },
  languages: {
    en: "English",
    si: "සිංහල",
    ta: "தமிழ்",
  },
  logoReview: {
    title: "Logo check",
    intro:
      "Each original image is shown next to its redrawn SVG version (above it on a phone). Please compare them before we use the new files on the site.",
    zoomed: "enlarged",
    cover: "Full cover image, for reference",
    original: "Original image",
    redrawn: "Redrawn (SVG)",
    wordmark: "Wordmark",
    icon: "Icon",
    onDark: "On black",
    onLight: "On a light background",
    sizes: "Small sizes",
    sizesNote: "Below 32px the word \"you\" is left out because it cannot be read. The lens circle stays.",
    appIcon: "App icon, favicon and social picture",
    overlay: "Overlay test",
    overlayNote:
      "The redrawn icon is laid exactly on top of the original in \"difference\" mode. Where the two match, the result is black. The thin outlines you see are normal edge smoothing in the small JPG; a real mismatch would show as a thick coloured band.",
    differences: "Things to know",
    noteYou:
      "The two images use different lettering for \"you\": thin and round in profile.jpg, bold and geometric in the small icon on cover.jpg. I followed profile.jpg because it is the large, clear version. Tell me if you prefer the cover style.",
    noteFont:
      "The wordmark is drawn from the free font Montserrat (Regular) with slightly wider spacing, and \"you\" from the free font Hind. If you have the original logo file or know its font, I can match it exactly.",
    noteColour:
      "The magenta measured in both images is #BF3D7F, which is #BF3C7E with normal JPG noise. The SVG files use #BF3C7E.",
  },
} as const;

type Widen<T> = T extends string ? string : { [K in keyof T]: Widen<T[K]> };
export type Messages = Widen<typeof en>;
