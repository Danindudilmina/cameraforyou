"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { MAX_QTY } from "@/lib/booking/cart";
import { addToCart, replaceInCart, setCartQty } from "./cart-store";

const btn = "flex size-11 items-center justify-center rounded-card border border-line hover:bg-hover disabled:opacity-40";

/** Quantity stepper and remove. The server re-checks availability and prices after each change. */
export function CartQty({ id, name, qty }: { id: string; name: string; qty: number }) {
  const t = useMessages().cart;
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (n: number) =>
    start(() => {
      setCartQty(id, n);
      router.refresh();
    });
  return (
    <div className="flex items-center justify-between gap-2" aria-busy={pending}>
      <div className="flex items-center gap-2" role="group" aria-label={t.qty}>
        {/* At 1 there is only Remove, not a dead minus beside it. */}
        {qty > 1 && (
          <button type="button" className={btn} onClick={() => set(qty - 1)} disabled={pending} aria-label={fill(t.less, { name })}>
            <Minus aria-hidden className="size-5" />
          </button>
        )}
        <output className="w-8 text-center font-semibold tabular" aria-live="polite">
          {qty}
        </output>
        <button type="button" className={btn} onClick={() => set(qty + 1)} disabled={qty >= MAX_QTY || pending} aria-label={fill(t.more, { name })}>
          <Plus aria-hidden className="size-5" />
        </button>
      </div>
      <button
        type="button"
        onClick={() => set(0)}
        disabled={pending}
        aria-label={fill(t.remove, { name })}
        className="flex min-h-11 items-center gap-2 rounded-card px-3 font-medium text-danger hover:bg-hover"
      >
        <Trash2 aria-hidden className="size-5" />
        {t.removeShort}
      </button>
    </div>
  );
}

/** "You may need": puts the extra straight in the booking. */
export function AddButton({ id, name }: { id: string; name: string }) {
  const t = useMessages().cart;
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={fill(t.addLabel, { name })}
      onClick={() =>
        start(() => {
          addToCart(id);
          router.refresh();
        })
      }
      className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-card border border-ink px-3 font-semibold hover:bg-hover"
    >
      <Plus aria-hidden className="size-5" />
      {t.addShort}
    </button>
  );
}

export function SwapButton({ from, to, label, note }: { from: string; to: string; label: string; note: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(() => {
          replaceInCart(from, to);
          router.refresh();
        })
      }
      className="flex min-h-11 flex-col items-start rounded-card border border-ink px-3 py-2 text-left hover:bg-hover"
    >
      <span className="font-semibold">{label}</span>
      <span className="text-sm text-muted">{note}</span>
    </button>
  );
}
