/** Postgres tstzrange text, e.g. ["2026-12-22 04:30:00+00","2026-12-24 06:30:00+00"), to two dates. */
export function parseRange(text: string): { from: Date; to: Date } | null {
  const m = /^[[(]"?([^",]+)"?,"?([^",)\]]+)"?[)\]]$/.exec(text.trim());
  if (!m) return null;
  const iso = (s: string) => {
    let v = s.trim().replace(" ", "T");
    if (/[+-]\d{2}$/.test(v)) v += ":00";
    return new Date(v);
  };
  const from = iso(m[1]);
  const to = iso(m[2]);
  return Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) ? null : { from, to };
}
