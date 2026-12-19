import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PickersPreview } from "./PickersPreview";

export const metadata: Metadata = { title: "Pickers preview", robots: { index: false, follow: false } };

/** Development only: the admin search box with dropdown (units), with sample data. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-bold">Pickers</h1>
      <PickersPreview />
    </main>
  );
}
