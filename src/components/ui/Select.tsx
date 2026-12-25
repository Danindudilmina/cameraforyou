"use client";

import { Children, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { inputClass } from "@/components/ui/styles";
import { cn } from "@/lib/cn";

type Opt = { value: string; label: ReactNode; text: string; disabled: boolean };
type ChangeEvent = { target: { value: string }; currentTarget: { value: string } };

type Props = {
  id?: string;
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: ChangeEvent) => void;
  /** Send the form as soon as the choice changes (filters). */
  autoSubmit?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

function textOf(n: ReactNode): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join("");
  if (isValidElement(n)) return textOf((n.props as { children?: ReactNode }).children);
  return "";
}

function readOptions(children: ReactNode): Opt[] {
  const out: Opt[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;
    if (el.type === "option") {
      const label = el.props.children;
      out.push({ value: String(el.props.value ?? textOf(label)), label, text: textOf(label), disabled: Boolean(el.props.disabled) });
    } else if (el.props.children) out.push(...readOptions(el.props.children));
  });
  return out;
}

/** Our own dropdown, the same everywhere (owner, 22 Dec 2026): a field-sized button and a full-width list
 * with 44px rows, instead of the browser's own pop-up. Works in forms through a hidden field. */
export function Select({ id, name, value, defaultValue, onChange, autoSubmit, disabled, className, children, ...aria }: Props) {
  const options = readOptions(children);
  const autoId = useId();
  const buttonId = id ?? autoId;
  const listId = `${buttonId}-list`;
  const [own, setOwn] = useState(String(defaultValue ?? options[0]?.value ?? ""));
  const current = value !== undefined ? String(value) : own;
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const selected = options.find((o) => o.value === current) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, listId]);

  const show = () => {
    const r = button.current?.getBoundingClientRect();
    setUp(Boolean(r && window.innerHeight - r.bottom < 312 && r.top > window.innerHeight - r.bottom));
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    setOpen(true);
  };
  const choose = (o: Opt) => {
    if (o.disabled) return;
    setOpen(false);
    button.current?.focus();
    if (o.value === current) return;
    if (value === undefined) setOwn(o.value);
    onChange?.({ target: { value: o.value }, currentTarget: { value: o.value } });
    if (autoSubmit && hidden.current) {
      hidden.current.value = o.value;
      hidden.current.form?.requestSubmit();
    }
  };
  const step = (d: number) => {
    let i = active;
    for (let n = 0; n < options.length; n++) {
      i = Math.min(options.length - 1, Math.max(0, i + d));
      if (!options[i].disabled) break;
    }
    setActive(i);
  };

  return (
    <div ref={box} className="relative">
      {name && <input ref={hidden} type="hidden" name={name} value={current} />}
      <button
        ref={button}
        id={buttonId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        {...aria}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) show();
            else step(e.key === "ArrowDown" ? 1 : -1);
          } else if ((e.key === "Enter" || e.key === " ") && open) {
            e.preventDefault();
            if (options[active]) choose(options[active]);
          } else if (e.key === "Escape" && open) {
            // Close only the list, not a bottom sheet around it.
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          } else if (e.key === "Tab") setOpen(false);
        }}
        className={cn(inputClass, "flex items-center gap-2 pr-3 text-left disabled:cursor-not-allowed disabled:opacity-60", className)}
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label}</span>
        <ChevronDown aria-hidden className={cn("size-5 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={buttonId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          className={cn(
            "absolute inset-x-0 z-30 max-h-72 overflow-y-auto overscroll-contain rounded-card border border-line bg-surface py-1 shadow-sm",
            up ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          {options.map((o, i) => (
            <li
              key={`${o.value}-${i}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={o.value === current}
              aria-disabled={o.disabled || undefined}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}
              onPointerEnter={() => setActive(i)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 px-3",
                i === active && "bg-off-white",
                o.value === current && "font-semibold",
                o.disabled && "cursor-not-allowed text-muted",
              )}
            >
              <span className="min-w-0 flex-1">{o.label}</span>
              {o.value === current && <Check aria-hidden className="size-5 shrink-0 text-magenta" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
