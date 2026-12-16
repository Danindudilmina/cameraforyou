/**
 * Very small Markdown for policy text: paragraphs, numbered or bulleted lines, and **bold**.
 * The text comes from the owner's policies, never from customers.
 */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
  );
}

export function Markdown({ source }: { source: string }) {
  const lines = source.trim().split("\n").map((l) => l.trim()).filter(Boolean);
  const numbered = lines.every((l) => /^\d+\.\s/.test(l));
  if (numbered) {
    return (
      <ol className="flex list-decimal flex-col gap-2 pl-5">
        {lines.map((l, i) => (
          <li key={i}>{inline(l.replace(/^\d+\.\s/, ""))}</li>
        ))}
      </ol>
    );
  }
  return (
    <>
      {lines.map((l, i) => (
        <p key={i}>{inline(l.replace(/^[-*]\s/, ""))}</p>
      ))}
    </>
  );
}
