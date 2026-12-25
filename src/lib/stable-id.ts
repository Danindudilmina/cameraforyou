import { createHash } from "node:crypto";

/**
 * An id worked out from what the record is about, for things that must exist only once. When two
 * people (or two taps) save the same thing at the same moment, both get the same id and the database
 * keeps only the first.
 */
export function stableId(...parts: (string | number)[]): string {
  const h = createHash("sha256").update(JSON.stringify(parts)).digest("hex");
  // The shape of a UUID, version 8 (made by the application).
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** The database already has a record with this id (or another value that must be unique). */
export const alreadyThere = (e: { code?: string } | null | undefined) => e?.code === "23505";
