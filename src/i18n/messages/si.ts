import type { DeepPartial } from "../types";
import type { Messages } from "./en";

/**
 * Sinhala interface text. Keys missing here fall back to English.
 * Translations are added in Phase 5 and must be checked by a native speaker.
 */
export const si: DeepPartial<Messages> = {
  languages: {
    en: "English",
    si: "සිංහල",
    ta: "தமிழ்",
  },
};
