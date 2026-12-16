import { logError } from "@/lib/errors";

// A browser error page reports what went wrong. Small, limited and anonymous.
const recent = new Map<string, number[]>();

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (times.length >= 5) return new Response(null, { status: 429 });
  recent.set(ip, [...times, now]);
  if (recent.size > 5000) recent.clear();
  const text = await request.text();
  if (text.length > 4000) return new Response(null, { status: 413 });
  let body: { message?: unknown; digest?: unknown; path?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  await logError({ source: "browser", message: body.message, digest: body.digest, path: body.path, userAgent: request.headers.get("user-agent") });
  return new Response(null, { status: 204 });
}
