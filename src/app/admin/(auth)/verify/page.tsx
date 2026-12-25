import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { VerifyForm } from "./VerifyForm";

export const metadata: Metadata = { title: "Two-step verification" };

export default function VerifyPage() {
  return (
    <>
      <h1 className="text-2xl font-bold md:text-3xl">{getMessages().admin.verify.title}</h1>
      <VerifyForm />
    </>
  );
}
