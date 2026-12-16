import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ScannerPreview } from "./ScannerPreview";

export const metadata: Metadata = { title: "Scanner preview", robots: { index: false, follow: false } };

/** Development only: the scanner's look on a phone, with made-up results (nothing is saved). */
export default function ScannerPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 py-6">
      <ScannerPreview />
    </main>
  );
}
