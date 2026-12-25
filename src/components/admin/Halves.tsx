import type { ReactNode } from "react";

/** The one layout for admin forms and detail pages: full width on every screen (owner, 22 Dec 2026),
 * with any side information stacked underneath. Lists and dashboards are full width too. */
export const halvesClass = "grid gap-4 md:gap-6";

export function Halves({ children, side }: { children: ReactNode; side?: ReactNode }) {
  return (
    <div className={halvesClass}>
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">{children}</div>
      {side && <div className="flex min-w-0 flex-col gap-4 md:gap-6">{side}</div>}
    </div>
  );
}
