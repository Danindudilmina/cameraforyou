import type { Instrumentation } from "next";

/** Server errors go to the error log (Settings → Errors), never to a third party. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logError } = await import("@/lib/errors");
  await logError({
    source: "server",
    message: err instanceof Error ? err.message : String(err),
    digest: typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined,
    path: request.path,
    context: `${context.routerKind} ${context.routeType} ${context.routePath}`,
    userAgent: request.headers["user-agent"],
  });
};
