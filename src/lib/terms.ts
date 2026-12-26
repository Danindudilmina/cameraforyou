import { fill } from "@/i18n/fill";
import type { Messages } from "@/i18n";
import { formatRs } from "@/lib/format";
import { cancellationLines } from "@/lib/policy-text";
import type { LateStep } from "@/lib/booking/counter";
import type { CancellationTier } from "@/lib/booking/rules";

/**
 * What the on/off switches and Settings put into the rental terms (owner, 26 Dec 2026). An empty value
 * means "switched off", so "{deposit?…|}" in the wording disappears. Saved on each booking as
 * price_snapshot.terms: the wording a customer agreed to never changes when a switch does.
 */
export type TermsValues = { deposit: string; advance: string; late: string; cancel: string; idDays: string };

export type TermsRules = {
  depositsOn: boolean;
  advanceOn: boolean;
  advance: { percent: number };
  lateFeeOn: boolean;
  lateSteps: LateStep[];
  graceHours: number;
  cancellationFeeOn: boolean;
  cancellation: CancellationTier[];
  refundByUs: number;
  idRetentionDays: number;
};

export function termsValues(s: TermsRules, t: Messages["policies"]): TermsValues {
  const w = t.terms;
  return {
    deposit: s.depositsOn ? "1" : "",
    advance: s.advanceOn ? `${s.advance.percent}%` : "",
    late: s.lateFeeOn ? lateSentence(s.lateSteps, s.graceHours, w) : "",
    cancel: s.cancellationFeeOn
      ? fill(w.cancelRules, { rules: cancellationLines(s.cancellation, s.refundByUs, t.rules).map((l) => l.replace(/^- /, "").replace(/\*\*/g, "")).join("; ") })
      : w.cancelFree,
    idDays: String(s.idRetentionDays),
  };
}

function lateSentence(steps: LateStep[], grace: number, w: Messages["policies"]["terms"]): string {
  const sorted = [...steps].sort((a, b) => a.up_to_hours - b.up_to_hours);
  if (!sorted.length) return "";
  // Lines the free hours already cover never apply, as on Review.
  const used = sorted.filter((s) => s.up_to_hours > grace);
  const price = (s: LateStep) => (s.by === "rupees" ? formatRs(s.amount) : s.amount === 0.5 ? w.halfDay : s.amount === 1 ? w.oneDay : fill(w.days, { n: s.amount }));
  const list = (used.length ? used : sorted.slice(-1)).map((s) => fill(w.lateStep, { hours: s.up_to_hours, price: price(s) })).join("; ");
  return [grace > 0 ? fill(w.lateFree, { hours: grace }) : "", fill(w.lateList, { list }), w.lateBeyond].filter(Boolean).join(" ");
}

const NUMBERED = /^\d+\.\s/;

/** Fills the wording, drops what is switched off, and counts the numbered points again so none is missing. */
export function fillPolicy(body: string, values: Record<string, string>): string {
  const lines = fill(body, values).split("\n").map((l) => l.trimEnd());
  const out: string[] = [];
  let n = 0;
  lines.forEach((line, i) => {
    if (!line) {
      const next = lines.slice(i + 1).find(Boolean);
      const last = out.at(-1);
      if (!last || (NUMBERED.test(last) && next && NUMBERED.test(next))) return;
      out.push(line);
    } else if (NUMBERED.test(line)) out.push(line.replace(NUMBERED, `${++n}. `));
    else {
      if (/^#/.test(line)) n = 0;
      out.push(line);
    }
  });
  return out.join("\n").trim();
}

/** The terms as this customer agreed to them. Bookings made before the values were saved use today's. */
export function agreedTerms(body: string, snapshot: unknown, now: TermsValues): string {
  const saved = (snapshot as { terms?: Partial<TermsValues> } | null)?.terms;
  return fillPolicy(body, { ...now, ...saved });
}

/** Words in {curly brackets} that nothing fills in, or a bracket left open: customers would see them as they are. */
export function brokenPlaceholder(body: string): string | null {
  const known = { deposit: "1", advance: "1", late: "1", cancel: "1", idDays: "1", rules: "1" };
  // Each choice needs a known word too: an unknown one would silently count as switched off.
  const unknown = [...body.matchAll(/\{(\w+)/g)].find((m) => !(m[1] in known));
  if (unknown) return `{${unknown[1]}}`;
  return /[{}]/.exec(fill(body, known) + fill(body, {}).replace(/\{\w+\}/g, ""))?.[0] ?? null;
}

/** Suggested rental terms (26 Dec 2026), for the owner to read, change and publish. A draft until a lawyer has checked it. */
export const SUGGESTED_TERMS = `1. **Who can rent.** You must be 18 or over. Bring your original NIC (or passport for visitors) when you collect. We check that it matches the name on the booking and take a photo of it.
2. **Payment.** {advance?You pay {advance} of the rental by bank transfer to confirm the booking. The rest is paid when you collect, in cash or by bank transfer.|You can pay the rental now by bank transfer, or when you collect, in cash or by bank transfer.}{deposit? The refundable deposit is also paid when you collect.|}
{deposit?3. **Deposit.** The deposit is returned when the gear comes back complete and undamaged. We may keep part of it to cover damage, missing items or unpaid charges, and we will show you how we worked it out.|}
4. **Rental time.** A rental day is 24 hours from your pickup time. Return the gear to the same place at the agreed time.
5. **Late return.** {late?{late} |}If you will be late, please tell us early: someone else may have booked the gear after you.
6. **Care.** Keep the gear dry, clean and with you. Do not lend it to anyone else or take it apart. Tell us straight away if anything goes wrong.
7. **Damage and loss.** You are responsible for damage, loss or theft while the gear is with you, up to its replacement value. Report theft to the police and to us the same day.
8. **Cancelling.** {cancel}
9. **Your ID.** We use your ID only to check who you are. Only the owner can see the photo, and it is deleted {idDays} days after your last booking closes.`;
