/**
 * Very small Markdown for policy text.
 * The text comes from the owner's policies, never from customers.
 */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
  );
}

type Block = { kind: "h" | "p"; text: string } | { kind: "ul" | "ol"; items: string[] };

/** Headings (## ), bulleted (- ) and numbered (1. ) lists, paragraphs and **bold**. */
export function Markdown({ source }: { source: string }) {
  const blocks: Block[] = [];
  for (const raw of source.trim().split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const last = blocks.at(-1);
    if (/^#{1,3}\s/.test(l)) blocks.push({ kind: "h", text: l.replace(/^#+\s/, "") });
    else if (/^[-*]\s/.test(l)) {
      const text = l.replace(/^[-*]\s/, "");
      if (last?.kind === "ul") last.items.push(text);
      else blocks.push({ kind: "ul", items: [text] });
    } else if (/^\d+\.\s/.test(l)) {
      const text = l.replace(/^\d+\.\s/, "");
      if (last?.kind === "ol") last.items.push(text);
      else blocks.push({ kind: "ol", items: [text] });
    } else blocks.push({ kind: "p", text: l });
  }
  return (
    <>
      {blocks.map((b, i) =>
        b.kind === "h" ? (
          <h2 key={i} className="mt-4 text-xl font-bold first:mt-0">
            {b.text}
          </h2>
        ) : b.kind === "p" ? (
          <p key={i}>{inline(b.text)}</p>
        ) : b.kind === "ul" ? (
          <ul key={i} className="flex list-disc flex-col gap-2 pl-5">
            {b.items.map((t, j) => (
              <li key={j}>{inline(t)}</li>
            ))}
          </ul>
        ) : b.kind === "ol" ? (
          <ol key={i} className="flex list-decimal flex-col gap-2 pl-5">
            {b.items.map((t, j) => (
              <li key={j}>{inline(t)}</li>
            ))}
          </ol>
        ) : null,
      )}
    </>
  );
}
