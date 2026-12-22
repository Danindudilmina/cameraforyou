"use client";

import { Moon, Sun } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { isDarkNow, saveTheme } from "@/lib/theme";

/**
 * One tap between light and dark, for the black header bars. Shows what a tap gives: a sun in dark, a moon in light.
 * CSS picks the icon (globals.css), so the right one shows before the page's script loads. Auto stays in the Theme row.
 */
export function ThemeButton() {
  const t = useMessages().common.theme;
  return (
    <button
      type="button"
      aria-label={t.switch}
      title={t.switch}
      onClick={() => saveTheme(isDarkNow() ? "light" : "dark")}
      className="flex size-11 shrink-0 items-center justify-center rounded-card text-white hover:bg-white/10"
    >
      <Moon aria-hidden className="theme-moon size-6" />
      <Sun aria-hidden className="theme-sun size-6" />
    </button>
  );
}
