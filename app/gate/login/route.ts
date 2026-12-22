import { NextResponse, type NextRequest } from "next/server";
import { GATE_URL, isDemoMode } from "@/lib/config";
import { LOGIN_SECONDS, isLoginCookie, loginCookie, safeNext, startLogin } from "@/lib/oidc";
import { cookieOptions, seal } from "@/lib/sealed";

/** Girişi başlatır: ziyaretçiyi auth'a yollar. */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  if (isDemoMode()) return NextResponse.redirect(new URL(`/gate/demo?next=${encodeURIComponent(next)}`, GATE_URL));

  try {
    const { url, pending } = await startLogin(next);
    const expiresAt = Math.floor(Date.now() / 1000) + LOGIN_SECONDS;
    const response = NextResponse.redirect(url);
    // Yarım kalmış girişlerin çerezleri birikmesin.
    const unfinished = request.cookies.getAll().filter(({ name }) => isLoginCookie(name));
    if (unfinished.length >= 5) for (const { name } of unfinished) response.cookies.delete({ name, ...cookieOptions(0) });
    response.cookies.set(loginCookie(pending.state), await seal("login", pending, expiresAt), cookieOptions(expiresAt));
    response.headers.set("cache-control", "no-store");
    return response;
  } catch (error) {
    console.error("Giriş başlatılamadı:", error);
    return NextResponse.redirect(new URL("/gate/error?reason=auth", GATE_URL));
  }
}
