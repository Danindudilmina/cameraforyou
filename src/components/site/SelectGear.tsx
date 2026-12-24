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
export function SelectionBar({ cart, total, allFree }: { cart: string; total: { total: string; days: string } | null; allFree: boolean }) {
  const messages = useMessages();
  const t = messages.catalogue.select;
  const lines = useCart();
  if (!lines.length) return null;
  const upToDate = serializeCart(lines) === cart;
  const count = plural(t.count, cartCount(lines));
  const notFree = upToDate && !allFree && (
    <span className="flex items-center gap-1 text-sm font-medium text-danger">
      <CircleAlert aria-hidden className="size-4 shrink-0" />
      {t.someNotFree}
    </span>
  );
  const price = upToDate && total ? total : null;
  return (
    <>
      <ActionBar>
        <p className="min-w-0 flex-1" aria-live="polite">
          <span className="block font-semibold">{count}</span>
          {notFree || (
            <span className="text-sm text-muted tabular">{price ? `${price.total}, ${price.days}` : "\u00a0"}</span>
          )}
        </p>
        <ButtonLink href="/cart" size="lg" className="flex-[1.2]">
          {messages.cart.continue}
        </ButtonLink>
      </ActionBar>
      {/* Wider screens: one bar across the bottom, lined up with the page (owner, 24 Dec); it stops above the footer. The WhatsApp button sits above it. */}
      <div className="sticky bottom-0 z-20 hidden border-t border-line bg-surface pt-3 pb-[max(12px,var(--safe-bottom))] md:block">
        <div className="mx-auto flex max-w-content items-center gap-6 px-6" aria-live="polite">
          <p className="min-w-0 flex-1">
            <span className="block text-lg font-semibold">{count}</span>
            {notFree}
          </p>
          {price && !notFree && (
            <p className="text-right whitespace-nowrap tabular">
              <span className="block text-lg font-semibold">{price.total}</span>
              <span className="block text-sm text-muted">{price.days}</span>
            </p>
          )}
          <ButtonLink href="/cart" size="lg" className="max-w-60 shrink-0">
            {messages.cart.continue}
          </ButtonLink>
        </div>
      </div>
    </>
  );
}
