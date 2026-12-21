import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { PolicyEditor } from "./PolicyEditor";
import { Halves } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Policies" };

const KINDS = ["rental_terms", "cancellation", "privacy"] as const;
const PATHS = { rental_terms: "/terms", cancellation: "/cancellation-policy", privacy: "/privacy" };

export default async function PoliciesPage() {
  await requireStaff(["owner"]);
  const t = getMessages();
  const a = t.admin.policiesEditor;
  const { data } = await createAdminClient().from("policy_versions").select("kind, version, body_md, is_draft, published_at").order("version", { ascending: false });
  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/settings" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-off-white">
        <ArrowLeft aria-hidden className="size-5" />
        {a.back}
      </Link>
      <h1 className="text-3xl font-bold">{a.title}</h1>
      <p className="text-muted">{a.intro}</p>
      <Halves>
        {KINDS.map((k) => {
          const latest = (data ?? []).find((p) => p.kind === k);
          return (
            <PolicyEditor
              key={k}
              kind={k}
              title={t.policies.titles[k]}
              path={PATHS[k]}
              version={latest?.version ?? 0}
              body={latest?.body_md ?? ""}
              draft={latest?.is_draft ?? true}
              placeholders={k === "privacy" ? a.idDaysHint : k === "cancellation" ? a.rulesHint : null}
            />
          );
        })}
      </Halves>
    </div>
  );
}
