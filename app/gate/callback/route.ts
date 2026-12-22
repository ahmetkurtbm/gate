import { NextResponse, type NextRequest } from "next/server";
import { GATE_URL, isDemoMode } from "@/lib/config";
import { finishLogin, loginCookie, type PendingLogin } from "@/lib/oidc";
import { cookieOptions, unseal } from "@/lib/sealed";
import { SESSION_COOKIE, newSession, sealSession, userFromClaims } from "@/lib/session";

/** Auth'tan dönüş: gelen kod doğrulanır ve gate'in kendi oturumu açılır. */
export async function GET(request: NextRequest) {
  const cookie = loginCookie(request.nextUrl.searchParams.get("state"));
  const pending = isDemoMode() ? null : await unseal<PendingLogin>("login", request.cookies.get(cookie)?.value);
  const response = pending ? await openSession(request, pending) : errorPage("expired");
  response.cookies.delete({ name: cookie, ...cookieOptions(0) });
  response.headers.set("cache-control", "no-store");
  return response;
}

async function openSession(request: NextRequest, pending: PendingLogin) {
  // Kişi auth'taki izin ekranında "reddet" demiş olabilir.
  if (request.nextUrl.searchParams.get("error") === "access_denied") return errorPage("cancelled");
  try {
    const { claims, accessToken } = await finishLogin(request.nextUrl.search, pending);
    const user = userFromClaims(claims);
    if (!user) throw new Error("auth'tan gelen kimlikte e-posta yok.");
    const session = newSession(user, accessToken);
    const response = NextResponse.redirect(new URL(pending.next, GATE_URL));
    response.cookies.set(SESSION_COOKIE, await sealSession(session), cookieOptions(session.exp));
    return response;
  } catch (error) {
    console.error("Giriş tamamlanamadı:", error);
    return errorPage("failed");
  }
}

function errorPage(reason: string) {
  return NextResponse.redirect(new URL(`/gate/error?reason=${reason}`, GATE_URL));
}
