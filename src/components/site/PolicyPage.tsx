import { notFound } from "next/navigation";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { getPolicy, type PolicyKind } from "@/lib/policies";
import { Markdown } from "@/components/site/Markdown";

export async function PolicyPage({ kind }: { kind: PolicyKind }) {
  const t = getMessages().policies;
  const p = await getPolicy(kind);
  if (!p) notFound();
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Colombo" }).format(new Date(p.publishedAt));
  return (
    <article className="mx-auto flex max-w-prose flex-col gap-4 px-4 pt-6 pb-12 sm:px-6 md:pt-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold md:text-4xl">{t.titles[kind]}</h1>
        <p className="text-sm text-muted">{fill(t.version, { version: p.version, date })}</p>
      </header>
      {p.draft && <p className="rounded-card border border-line bg-surface p-3 font-medium">{t.draft}</p>}
      <div className="flex flex-col gap-3">
        <Markdown source={p.body} />
      </div>
    </article>
  );
}
