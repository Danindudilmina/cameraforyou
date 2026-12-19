"use client";

/** A select that applies its filter as soon as it changes (the form still works without it). */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

/** A date field that applies as soon as a whole date is chosen (the form still works without it). */
export function AutoSubmitDate(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input type="date" {...props} onChange={(e) => e.currentTarget.value && e.currentTarget.form?.requestSubmit()} />;
}
