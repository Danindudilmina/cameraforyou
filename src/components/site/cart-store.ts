"use client";

import { useSyncExternalStore } from "react";
import { CART_COOKIE, MAX_QTY, parseCart, serializeCart, type CartLine } from "@/lib/booking/cart";

/*
 * The customer's booking (cart) is kept in a cookie so the server can price it on every page.
 * Nothing here is trusted: the server checks products, quantities and prices itself.
 */
const listeners = new Set<() => void>();

function readRaw(): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )${CART_COOKIE}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function write(lines: CartLine[]) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  const value = serializeCart(lines);
  document.cookie = value
    ? `${CART_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax${secure}`
    : `${CART_COOKIE}=; path=/; max-age=0; samesite=lax${secure}`;
  listeners.forEach((l) => l());
}

/** Cart lines on this device. Empty while rendering on the server. */
export function useCart(): CartLine[] {
  return parseCart(useSyncExternalStore(subscribe, readRaw, () => ""));
}

export function addToCart(id: string, qty = 1) {
  const lines = parseCart(readRaw());
  const found = lines.find((l) => l.id === id);
  if (found) found.qty = Math.min(MAX_QTY, found.qty + qty);
  else lines.push({ id, qty });
  write(lines);
}

export function setCartQty(id: string, qty: number) {
  const lines = parseCart(readRaw())
    .map((l) => (l.id === id ? { ...l, qty: Math.min(MAX_QTY, qty) } : l))
    .filter((l) => l.qty > 0);
  write(lines);
}

export function replaceInCart(oldId: string, newId: string) {
  const lines = parseCart(readRaw());
  const i = lines.findIndex((l) => l.id === oldId);
  if (i < 0) return;
  const existing = lines.find((l) => l.id === newId);
  if (existing) lines.splice(i, 1);
  else lines[i] = { id: newId, qty: lines[i].qty };
  write(lines);
}

export function clearCart() {
  write([]);
}
