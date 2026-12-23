import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { getMessages } from "@/i18n";

/**
 * Keeps the Supabase sign-in fresh on admin and account pages, and sends signed-out people
 * to the login page. Every admin page and action also checks permissions on the server.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        if (headers) for (const [k, v] of Object.entries(headers)) response.headers.set(k, v);
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isPublicAdmin = ["/admin/login", "/admin/setup", "/admin/forgot", "/admin/reset"].includes(path);

  if (path.startsWith("/admin") && !isPublicAdmin && !signedIn) {
    // No answer from the sign-in service is not "signed out": say so, and never show an admin page.
    if (error && isAuthRetryableFetchError(error)) {
      const t = getMessages().errorPage;
      const html = `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${t.title}</title><body style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;line-height:1.5"><h1 style="font-size:24px">${t.title}</h1><p>${t.text}</p><p><a href="" style="display:inline-block;padding:12px 0;font-weight:600;color:inherit">${t.retry}</a></p></body></html>`;
      return new NextResponse(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "Retry-After": "5" } });
    }
    const to = request.nextUrl.clone();
    to.pathname = "/admin/login";
    to.search = "";
    return NextResponse.redirect(to);
  }

  // Admin pages are never stored by browsers or shared caches.
  if (path.startsWith("/admin") || path.startsWith("/q/")) response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/q/:path*", "/account/:path*", "/checkout/:path*", "/checkout", "/booking/:path*", "/cart"],
};
