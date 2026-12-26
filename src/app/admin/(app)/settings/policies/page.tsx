import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { policyValues } from "@/lib/policies";
import { SUGGESTED_TERMS } from "@/lib/terms";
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
  const [{ data }, values] = await Promise.all([createAdminClient().from("policy_versions").select("kind, version, body_md, is_draft, published_at").order("version", { ascending: false }), policyValues()]);
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/settings" label={a.back} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{a.title}</h1>
        <p className="text-muted">{a.intro}</p>
      </div>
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
              placeholders={k === "privacy" ? a.idDaysHint : k === "cancellation" ? a.rulesHint : a.termsHint}
              values={values}
              suggested={k === "rental_terms" ? SUGGESTED_TERMS : null}
            />
          );
        })}
      </Halves>
    </div>
  );
}
