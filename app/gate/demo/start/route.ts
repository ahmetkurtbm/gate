import { NextResponse, type NextRequest } from "next/server";
import { GATE_URL, isDemoMode } from "@/lib/config";
import { safeNext } from "@/lib/oidc";
import { cookieOptions } from "@/lib/sealed";
import { SESSION_COOKIE, newSession, sealSession } from "@/lib/session";

/** Demo hesabıyla oturum açar. Auth bağlıysa ya da canlıdaysak yoktur. */
export async function POST(request: NextRequest) {
  if (!isDemoMode()) return new Response("Not found", { status: 404 });
  const form = await request.formData();
  const role = form.get("role") === "admin" ? "admin" : "user";
  const next = form.get("next");
  const session = newSession({ id: `demo-${role}`, name: role === "admin" ? "Demo Yönetici" : "Demo Kullanıcı", email: "demo@example.com", role });
  const response = NextResponse.redirect(new URL(safeNext(typeof next === "string" ? next : null), GATE_URL), 303);
  response.cookies.set(SESSION_COOKIE, await sealSession(session), cookieOptions(session.exp));
  return response;
}
