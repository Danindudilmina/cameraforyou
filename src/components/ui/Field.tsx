"use client";

import { useId, useState } from "react";
import { CircleAlert } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";

export const inputClass =
  "block w-full min-h-12 rounded-card border border-line bg-surface px-3 text-base text-ink " +
  "placeholder:text-muted/70 focus:border-magenta focus-visible:outline-2 focus-visible:outline-magenta " +
  "aria-invalid:border-danger disabled:bg-off-white disabled:text-muted";

type FieldShellProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  children: React.ReactNode;
};

/** Label always visible above, hint below the label, error in words beside the field. */
export function FieldShell({ id, label, hint, error, optional, children }: FieldShellProps) {
  const t = useMessages();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium text-ink">
        {label}
        {optional && <span className="font-normal text-muted"> ({t.fields.optional})</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-medium text-danger" role="alert">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="sr-only">{t.fields.errorPrefix} </span>
            {error}
          </span>
        </p>
      )}
    </div>
  );
}

type TextFieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  hint?: string;
  optional?: boolean;
  /** Checked when the customer leaves the field, not on every letter. Return an error message or null. */
  validate?: (value: string) => string | null;
  /** Error from the server or a failed submit. */
  error?: string | null;
};

export function TextField({ label, hint, optional, validate, error: externalError, className, onBlur, onChange, ...props }: TextFieldProps) {
  const id = useId();
  const [blurError, setBlurError] = useState<string | null>(null);
  const error = externalError ?? blurError;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <input
        id={id}
        className={cn(inputClass, className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        required={!optional}
        onBlur={(e) => {
          if (validate) setBlurError(validate(e.currentTarget.value));
          onBlur?.(e);
        }}
        onChange={(e) => {
          // Once fixed, clear the message straight away; new errors wait for the next blur.
          if (blurError && validate && !validate(e.currentTarget.value)) setBlurError(null);
          onChange?.(e);
        }}
        {...props}
      />
    </FieldShell>
  );
}

type SelectFieldProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "id"> & {
  label: string;
  hint?: string;
  error?: string | null;
};

export function SelectField({ label, hint, error, className, children, ...props }: SelectFieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        className={cn(inputClass, "appearance-none bg-[url(/icons/chevron-down.svg)] bg-[length:20px] bg-[right_12px_center] bg-no-repeat pr-10", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  );
}

/** Tick box with a 44px touch area. */
export function Checkbox({ label, className, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { label: React.ReactNode }) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 py-2.5", className)}>
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-magenta" {...props} />
      <span>{label}</span>
    </label>
  );
}

/** A choice shown as a bordered row, e.g. payment method. Selected rows get the magenta tint. */
export function RadioCard({
  label,
  description,
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; description?: string }) {
  return (
    <label
      className={cn(
        "flex min-h-13 cursor-pointer items-start gap-3 rounded-card border border-line bg-surface p-3",
        "has-checked:border-magenta has-checked:bg-magenta-tint has-focus-visible:outline-2 has-focus-visible:outline-magenta",
        className,
      )}
    >
      <input type="radio" className="mt-0.5 size-5 shrink-0 accent-magenta" {...props} />
      <span className="flex flex-col">
        <span className="font-medium">{label}</span>
        {description && <span className="text-sm text-muted">{description}</span>}
      </span>
    </label>
  );
}
