"use client";

import { useEffect, useState } from "react";
import { Check, ChevronRight, Monitor, Moon, Sun, SunMoon } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { Sheet } from "./Sheet";

/** Light / Dark / Auto, saved on this device only. Auto follows the phone's own setting. */
export const THEME_KEY = "cfy_theme";
type Choice = "auto" | "light" | "dark";

function applyTheme(c: Choice) {
  const root = document.documentElement;
  if (c === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", c);
}

/**
 * "Theme" as one row of a settings list (same look as the rows on More).
 * Tapping it opens a bottom sheet with Auto, Light and Dark. Render it inside a <ul>.
 */
export function ThemeRow() {
  const t = useMessages().common.theme;
  const [choice, setChoice] = useState<Choice | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch {}
    // Read once after the page appears (the saved choice lives only in this browser).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(saved === "light" || saved === "dark" ? saved : "auto");
  }, []);

  const pick = (c: Choice) => {
    setChoice(c);
    try {
      if (c === "auto") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, c);
    } catch {}
    applyTheme(c);
    setOpen(false);
  };

  const options: { c: Choice; label: string; Icon: typeof Sun }[] = [
    { c: "auto", label: t.auto, Icon: Monitor },
    { c: "light", label: t.light, Icon: Sun },
    { c: "dark", label: t.dark, Icon: Moon },
  ];
  const current = options.find((o) => o.c === choice);

  return (
    <li>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left font-semibold outline-offset-[-2px] hover:bg-hover">
        <SunMoon aria-hidden className="size-5 text-muted" />
        <span className="flex-1">{t.title}</span>
        {current && <span className="font-normal text-muted">{current.label}</span>}
        <ChevronRight aria-hidden className="size-5 text-muted" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t.title}>
        <div className="flex flex-col gap-3 pb-2">
          <ul role="radiogroup" aria-label={t.title} className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line">
            {options.map(({ c, label, Icon }) => (
              <li key={c}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={choice === c}
                  onClick={() => pick(c)}
                  className="flex min-h-14 w-full items-center gap-3 px-4 text-left font-semibold outline-offset-[-2px] hover:bg-hover"
                >
                  <Icon aria-hidden className="size-5 text-muted" />
                  <span className="flex-1">{label}</span>
                  {choice === c && <Check aria-hidden className="size-5 text-success" />}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">{t.help}</p>
        </div>
      </Sheet>
    </li>
  );
}
