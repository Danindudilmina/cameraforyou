/**
 * Choices first: "{deposit?…|…}" keeps the text before "|" when {deposit} has a value and the text
 * after it when the value is empty, 0 or missing. Either side may hold {placeholders}.
 * Used where a sentence reads differently without a deposit (deposits can be switched off).
 */
const CHOICE = /\{(\w+)\?((?:[^{}|]|\{\w+\})*)\|((?:[^{}|]|\{\w+\})*)\}/g;

export function choose(template: string, values: Record<string, string | number>): string {
  return template.replace(CHOICE, (_, key: string, yes: string, no: string) => {
    const v = values[key];
    return v === undefined || v === "" || v === 0 ? no : yes;
  });
}

/** Fills "{name}" placeholders: fill("Next free: {date}", { date: "22 Dec" }). */
export function fill(template: string, values: Record<string, string | number>): string {
  return choose(template, values).replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}

/** Picks the singular or plural form and fills {n}. */
export function plural(forms: { one: string; other: string }, n: number): string {
  return fill(n === 1 ? forms.one : forms.other, { n });
}
