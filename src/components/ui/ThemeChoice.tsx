"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";

/** Light / Dark / Auto, saved on this device only. Auto follows the phone's own setting. */
export const THEME_KEY = "cfy_theme";
type Choice = "auto" | "light" | "dark";

function applyTheme(c: Choice) {
  const root = document.documentElement;
  if (c === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", c);
}

export function ThemeChoice() {
  const t = useMessages().common.theme;
  const [choice, setChoice] = useState<Choice | null>(null);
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
  };

  const options: { c: Choice; label: string; Icon: typeof Sun }[] = [
    { c: "auto", label: t.auto, Icon: Monitor },
    { c: "light", label: t.light, Icon: Sun },
    { c: "dark", label: t.dark, Icon: Moon },
  ];
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">{t.title}</legend>
      <div className="grid grid-cols-3 gap-2">
        {options.map(({ c, label, Icon }) => (
          <button
            key={c}
            type="button"
            aria-pressed={choice === c}
            onClick={() => pick(c)}
            className={cn(
              "flex min-h-12 items-center justify-center gap-2 rounded-card border px-2 font-semibold",
              choice === c ? "border-ink bg-ink text-surface" : "border-line bg-surface hover:border-ink",
            )}
          >
            <Icon aria-hidden className="size-5 shrink-0" />
            {label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">{t.help}</p>
    </fieldset>
  );
}
