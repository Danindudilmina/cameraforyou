/*
 * Bottom bar icons in outline and filled forms. The current page uses the filled icon.
 * 24 × 24, drawn to match lucide's 2px stroke style.
 */

type P = { filled?: boolean; className?: string };
const common = { viewBox: "0 0 24 24", "aria-hidden": true as const, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function HomeIcon({ filled, className }: P) {
  return (
    <svg {...common} className={className}>
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill={filled ? "currentColor" : "none"} />
    </svg>
  );
}

export function GearIcon({ filled, className }: P) {
  return (
    <svg {...common} className={className}>
      {filled ? (
        <path
          fill="currentColor"
          fillRule="evenodd"
          stroke="none"
          d="M9 4h6l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.5zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"
        />
      ) : (
        <>
          <path d="M9 4h6l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.5z" />
          <circle cx="12" cy="13" r="3.5" />
        </>
      )}
    </svg>
  );
}

export function BookingIcon({ filled, className }: P) {
  return (
    <svg {...common} className={className}>
      <path d="M5 7h14l-1 13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z" fill={filled ? "currentColor" : "none"} />
      <path d="M9 7V6a3 3 0 0 1 6 0v1" />
    </svg>
  );
}

export function AccountIcon({ filled, className }: P) {
  return (
    <svg {...common} className={className}>
      <circle cx="12" cy="8" r="4" fill={filled ? "currentColor" : "none"} />
      <path d="M4 21a8 8 0 0 1 16 0z" fill={filled ? "currentColor" : "none"} />
    </svg>
  );
}

/** Bookmark for saved gear (never a heart). */
export function SavedIcon({ filled, className }: P) {
  return (
    <svg {...common} className={className}>
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z" fill={filled ? "currentColor" : "none"} />
    </svg>
  );
}

/** Speech bubble with a handset: stands for WhatsApp in the header. */
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg {...common} className={className}>
      <path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.3z" />
      <path d="M9 8.6c0-.4.3-.6.6-.6h1c.2 0 .4.2.5.4l.5 1.3c.1.2 0 .5-.2.6l-.6.5a5.5 5.5 0 0 0 2.8 2.8l.5-.6c.2-.2.4-.3.6-.2l1.3.5c.2.1.4.3.4.5v1c0 .3-.2.6-.6.6A6.4 6.4 0 0 1 9 8.6z" strokeWidth="1.5" />
    </svg>
  );
}
