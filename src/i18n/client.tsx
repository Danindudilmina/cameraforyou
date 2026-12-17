"use client";

import { createContext, useContext } from "react";
import type { Messages } from "./messages/en";

// No default: the text arrives once from the root layout, instead of also being bundled into the JavaScript.
const MessagesContext = createContext<Messages | null>(null);

/** Gives client components the interface text for the current language. */
export function I18nProvider({ messages, children }: { messages: Messages; children: React.ReactNode }) {
  return <MessagesContext.Provider value={messages}>{children}</MessagesContext.Provider>;
}

export function useMessages(): Messages {
  const m = useContext(MessagesContext);
  if (!m) throw new Error("useMessages needs <I18nProvider> (root layout)");
  return m;
}
