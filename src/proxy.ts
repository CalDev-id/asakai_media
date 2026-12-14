import { NextRequest, NextResponse } from "next/server";

const MAIN_ORIGIN = "https://asakai.id";
const API_HOSTS = new Set(["media-api.asakai.id", "asakaimedia.caldev.my.id"]);

function legacyDestination(pathname: string): string {
  if (pathname === "/robots.txt") return "/robots.txt";
  if (pathname === "/sitemap.xml") return "/sitemap.xml";

  if (pathname === "/admin/login" || pathname === "/login") return "/media/login/";
  if (pathname === "/admin") return "/media/admin/";
  if (pathname.startsWith("/admin/")) return "/media/admin" + pathname.slice("/admin".length);

  if (pathname === "/id" || pathname.startsWith("/id/")) {
    const path = "/media" + pathname;
    return path.endsWith("/") ? path : path + "/";
  }
  if (pathname === "/en" || pathname.startsWith("/en/")) {
    const path = "/media" + pathname;
    return path.endsWith("/") ? path : path + "/";
  }

  return "/media/";
}

export function proxy(request: NextRequest) {
  const incomingHost = request.headers.get("x-forwarded-host") || request.headers.get("host") || request.nextUrl.hostname;
  const hostname = incomingHost.split(",")[0].trim().split(":")[0].toLowerCase();
  if (!API_HOSTS.has(hostname)) return NextResponse.next();

  const pathname = request.nextUrl.pathname;
  if (pathname === "/api" || pathname.startsWith("/api/")) return NextResponse.next();
  if (pathname === "/media" || pathname.startsWith("/media/")) return NextResponse.next();

  const destination = new URL(legacyDestination(pathname), MAIN_ORIGIN);
  destination.search = request.nextUrl.search;
  return NextResponse.redirect(destination, 308);
}

export const config = { matcher: ["/:path*"] };
