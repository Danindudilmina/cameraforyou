import { CircleAlert, CircleCheck } from "lucide-react";
import { FoldBox } from "@/components/ui/FoldBox";
import { getMessages } from "@/i18n";
import type { LaunchCheck } from "@/lib/launch";

export function LaunchChecklist({ checks }: { checks: LaunchCheck[] }) {
  const t = getMessages().admin.launch;
  const done = checks.filter((c) => c.ok).length;
  return (
    <FoldBox id="g-launch" className="scroll-mt-44 sm:scroll-mt-32" title={<h2 className="text-lg font-bold">{t.title}</h2>} note={`${done} / ${checks.length}`}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t.intro}</p>
        <ul className="flex flex-col gap-2">
          {checks.map((c) => (
            <li key={c.id} className="flex items-start gap-2">
              {c.ok ? <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" /> : <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />}
              <span>
                <span className="sr-only">{c.ok ? t.done : t.todo}: </span>
                {t.items[c.id as keyof typeof t.items]}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm font-medium">{t.manualTitle}</p>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          {t.manual.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </div>
    </FoldBox>
  );
}
