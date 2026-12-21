import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailCatalogue } from "@/lib/messages/catalogue";
import { getMessages } from "@/i18n";
import { TemplateEditor } from "./TemplateEditor";
import { Halves } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage() {
  await requireStaff(["owner"]);
  const t = getMessages().admin.messagesEditor;
  const wa = getMessages().emails.wa;
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "message_templates").single();
  const edited = (data?.value ?? {}) as Record<string, { subject: string; body: string }>;
  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/settings" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-off-white">
        <ArrowLeft aria-hidden className="size-5" />
        {t.back}
      </Link>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <Halves>
        <ul className="flex flex-col gap-3">
          {emailCatalogue().map((m) => (
            <li key={m.id}>
              <TemplateEditor id={m.id} label={m.label} to={m.to} placeholders={m.placeholders} builtIn={{ subject: m.subject, body: m.body }} edited={edited[m.id] ?? null} />
            </li>
          ))}
        </ul>
        <h2 className="mt-2 text-2xl font-bold">{t.waTitle}</h2>
        <p className="text-muted">{t.waIntro}</p>
        <ul className="flex flex-col gap-3">
          {emailCatalogue()
            .filter((m) => wa[m.id])
            .map((m) => (
              <li key={`wa-${m.id}`}>
                <TemplateEditor
                  kind="wa"
                  id={m.id}
                  label={m.label}
                  to="customer"
                  placeholders={m.placeholders}
                  builtIn={{ subject: "", body: wa[m.id] }}
                  edited={edited[`wa_${m.id}`] ? { subject: "", body: edited[`wa_${m.id}`].body } : null}
                />
              </li>
            ))}
        </ul>
      </Halves>
    </div>
  );
}
