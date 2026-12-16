"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { addToCart, useCart } from "./cart-store";

/**
 * Adds the product to the booking. Once it is in, the same place shows "In your booking" with a
 * link to the booking, so a second tap never adds a surprise extra unit.
 */
export function AddToBooking({ productId, className }: { productId: string; className?: string }) {
  const t = useMessages().cart;
  const router = useRouter();
  const inCart = useCart().some((l) => l.id === productId);
  if (inCart) {
    return (
      <Link
        href="/cart"
        className={cn(
          "flex min-h-[52px] items-center justify-center gap-2 rounded-card border-2 border-ink bg-surface px-4 font-semibold text-ink",
          className,
        )}
      >
        <Check aria-hidden className="size-5 text-success" />
        {t.viewCart}
      </Link>
    );
  }
  return (
    <Button
      size="lg"
      className={className}
      onClick={() => {
        addToCart(productId);
        router.refresh();
      }}
    >
      {t.add}
    </Button>
  );
}
