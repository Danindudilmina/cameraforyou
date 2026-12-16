"use client";

import { createContext, useContext } from "react";
import { en, type Messages } from "./messages/en";

const MessagesContext = createContext<Messages>(en);

/** Gives client components the interface text for the current language. */
export function I18nProvider({ messages, children }: { messages: Messages; children: React.ReactNode }) {
  return <MessagesContext.Provider value={messages}>{children}</MessagesContext.Provider>;
}

export function useMessages(): Messages {
  return useContext(MessagesContext);
}
