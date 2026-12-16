/**
 * Browser-only helpers for the counter: photos are made smaller, then kept on the phone
 * (IndexedDB) until they are uploaded, so a dropped connection during pickup or return loses
 * nothing (spec 11). Steps themselves are kept in localStorage by the wizards.
 */

export async function shrinkPhoto(file: Blob, max = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
  if (!blob) throw new Error("jpeg");
  return blob;
}

const DB = "cfy-counter";
const STORE = "photos";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const photoStore = {
  put: (key: string, blob: Blob) => run("readwrite", (s) => s.put(blob, key)).catch(() => undefined),
  get: (key: string) => run<Blob | undefined>("readonly", (s) => s.get(key)).catch(() => undefined),
  remove: (key: string) => run("readwrite", (s) => s.delete(key)).catch(() => undefined),
};

/** Wizard steps saved on this phone, per booking. */
export function savedState<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export function saveState(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the wizard still works, it just won't survive a reload.
  }
}
export function clearState(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
