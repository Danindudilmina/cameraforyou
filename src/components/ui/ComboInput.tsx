"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { inputClass } from "@/components/ui/styles";
import { cn } from "@/lib/cn";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Suggestions; the person can still type something new. */
  options: string[];
  onPick: (value: string) => void;
};

/** A text box with our own suggestion list (full width, same look as the other fields), instead of the
 * browser's own datalist pop-up, which looks different in every browser. */
export function ComboInput({ value, onChange, options, onPick, className, onBlur, ...rest }: Props) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = value.trim().toLowerCase();
  // Typing filters the list; once a listed name is chosen, the arrow shows them all again.
  const exact = options.some((o) => o.toLowerCase() === q);
  const list = !q || exact ? options : options.filter((o) => o.toLowerCase().includes(q));
  const pick = (o: string) => {
    onPick(o);
    setOpen(false);
    setActive(-1);
  };
  return (
    <div className="relative">
      <input
        {...rest}
        value={value}
        onChange={(e) => {
          onChange(e);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
          setOpen(false);
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, list.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && open && active >= 0 && list[active]) {
            e.preventDefault();
            pick(list[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        role="combobox"
        aria-expanded={open && list.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        className={cn(inputClass, "pr-12", className)}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onMouseDown={(e) => {
          e.preventDefault();
          setOpen((o) => !o);
        }}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink"
      >
        <ChevronDown className="size-5" />
      </button>
      {open && list.length > 0 && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-card border border-line bg-surface py-1 shadow-sm">
          {list.map((o, i) => (
            <li
              key={o}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              className={cn("flex min-h-11 cursor-pointer items-center px-3", i === active ? "bg-off-white" : "hover:bg-off-white", o === value && "font-semibold")}
            >
              {o}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
