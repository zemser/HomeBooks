import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getFinappAuthMode, getSupabasePublicConfig } from "@/lib/supabase/config";
import { noRealtimeOptions } from "@/lib/supabase/noop-websocket";
import {
  PUBLIC_AUTH_PATH_PREFIXES,
  matchesPathPrefix,
} from "@/lib/routing/request-path";

function isPublicPath(pathname: string) {
  return matchesPathPrefix(pathname, PUBLIC_AUTH_PATH_PREFIXES);
}

function isApiPath(pathname: string) {
  return pathname.startsWith("/api/");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // These endpoints authenticate their own service credentials or publish OAuth discovery metadata.
  if (
    pathname === "/api/mcp"
    || pathname === "/api/cron/fx-rates"
    || pathname === "/api/cron/failed-imports"
    || pathname === "/.well-known/oauth-protected-resource"
    || pathname.startsWith("/.well-known/oauth-protected-resource/")
  ) {
    return NextResponse.next();
  }

  if (getFinappAuthMode() !== "supabase") {
    return NextResponse.next();
  }

  const { publishableKey, supabaseUrl } = getSupabasePublicConfig();
  let response = NextResponse.next();

  const supabase = createServerClient(supabaseUrl, publishableKey, {
    ...noRealtimeOptions,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next();
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims;

  if (!user && !isPublicPath(pathname) && !isApiPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/sign-in";
    redirectUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(redirectUrl);
  }

  if (!user && isApiPath(pathname)) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (user && isPublicPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/";
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
