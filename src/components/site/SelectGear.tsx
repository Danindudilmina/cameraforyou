"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, Plus } from "lucide-react";
import { ActionBar } from "@/components/layout/BottomNav";
import { ButtonLink } from "@/components/ui/Button";
import { fill, plural } from "@/i18n/fill";
import { useMessages } from "@/i18n/client";
import { cartCount, serializeCart } from "@/lib/booking/cart";
import { cn } from "@/lib/cn";
import { addToCart, setCartQty, useCart } from "./cart-store";

/**
 * Pick several items straight from the gear list (owner, 22 Dec 2026). A selected item is in the
 * booking at once; tapping again takes it out. How many of each is set on the Booking page.
 */
export function SelectGear({ id, name }: { id: string; name: string }) {
  const t = useMessages().catalogue.select;
  const router = useRouter();
  const [, start] = useTransition();
  const line = useCart().find((l) => l.id === id);
  return (
    <button
      type="button"
      aria-pressed={Boolean(line)}
      aria-label={fill(t.label, { name })}
      onClick={() => {
        if (line) setCartQty(id, 0);
        else addToCart(id);
        // The total in the bar is worked out on the server.
        start(() => router.refresh());
      }}
      className={cn(
        "flex min-h-11 w-full items-center justify-center gap-2 rounded-card border px-2 font-semibold touch-manipulation",
        line ? "border-ink bg-ink text-surface" : "border-ink bg-surface text-ink hover:bg-hover",
      )}
    >
      {line ? <Check aria-hidden className="size-5 shrink-0" /> : <Plus aria-hidden className="size-5 shrink-0" />}
      {line ? (line.qty > 1 ? fill(t.onMany, { n: line.qty }) : t.on) : t.off}
    </button>
  );
}

/**
 * What is selected so far and the way forward. `cart` is the selection the server priced: until it
 * has caught up with the latest tap, the price is left out rather than shown wrong.
 */
export function SelectionBar({ cart, total, allFree }: { cart: string; total: string | null; allFree: boolean }) {
  const messages = useMessages();
  const t = messages.catalogue.select;
  const lines = useCart();
  if (!lines.length) return null;
  const upToDate = serializeCart(lines) === cart;
  const summary = (
    <p className="min-w-0 flex-1" aria-live="polite">
      <span className="block font-semibold">{plural(t.count, cartCount(lines))}</span>
      {upToDate && !allFree ? (
        <span className="flex items-center gap-1 text-sm font-medium text-danger">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {t.someNotFree}
        </span>
      ) : (
        <span className="text-sm text-muted tabular">{upToDate && total ? total : "\u00a0"}</span>
      )}
    </p>
  );
  return (
    <>
      <ActionBar>
        {summary}
        <ButtonLink href="/cart" size="lg" className="flex-[1.2]">
          {messages.cart.continue}
        </ButtonLink>
      </ActionBar>
      {/* Wider screens: stays in view at the bottom of the list, clear of the WhatsApp button. */}
      <div className="sticky bottom-[calc(16px+var(--safe-bottom))] z-20 mr-20 hidden items-center gap-6 self-end rounded-card whitespace-nowrap border border-ink bg-surface p-3 pl-4 md:flex">
        {summary}
        <ButtonLink href="/cart" className="min-w-44 shrink-0">
          {messages.cart.continue}
        </ButtonLink>
      </div>
    </>
  );
}
