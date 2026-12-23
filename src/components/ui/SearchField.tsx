import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { inputClass } from "./styles";

/** Search box with its button inside the field, the same on phones and computers. Put it in a <form role="search">. */
export function SearchField({ label, submit, className, ...props }: React.ComponentProps<"input"> & { label: string; submit: string }) {
  return (
    <label className={cn("relative block min-w-0 flex-1", className)}>
      <span className="sr-only">{label}</span>
      <input type="search" enterKeyHint="search" {...props} className={cn(inputClass, "pr-12 [&::-webkit-search-cancel-button]:hidden")} />
      <button type="submit" aria-label={submit} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-card hover:bg-hover">
        <Search aria-hidden className="size-5" />
      </button>
    </label>
  );
}
