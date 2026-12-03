import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/supabase/config";

const PUBLIC_PATHS = new Set(["/login", "/registreren"]);

/**
 * Refreshes the Supabase session on every page request and guards the application routes.
 * Signed-out visitors go to /login. Signed-in visitors do not see the login pages.
 * The real access check is still RLS in the database; this only decides what the browser sees.
 */
export async function proxy(request: NextRequest) {
  const { url, anonKey } = supabaseConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet)
          request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet)
          response.cookies.set(name, value, options);
      },
    },
  });

  // getUser() checks the token with Supabase, unlike getSession() which trusts the cookie alone.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.has(pathname);

  if (!user && !isPublic) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search =
      pathname === "/"
        ? ""
        : `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return withCookies(NextResponse.redirect(loginUrl), response);
  }

  if (user && isPublic) {
    const home = request.nextUrl.clone();
    home.pathname = "/vandaag";
    home.search = "";
    return withCookies(NextResponse.redirect(home), response);
  }

  return response;
}

/** Keeps refreshed session cookies when the proxy answers with a redirect. */
function withCookies(target: NextResponse, source: NextResponse): NextResponse {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie);
  }
  return target;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
