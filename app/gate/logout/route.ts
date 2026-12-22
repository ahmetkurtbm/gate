import { NextResponse, type NextRequest } from "next/server";
import { GATE_URL } from "@/lib/config";
import { revokeAccess } from "@/lib/oidc";
import { cookieOptions } from "@/lib/sealed";
import { SESSION_COOKIE, forgetAnswer, readSession } from "@/lib/session";

/** web projesindeki "Çıkış yap" düğmesi buraya form gönderir. Yalnızca POST: bir bağlantı çıkış yaptıramaz. */
export async function POST(request: NextRequest) {
  const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (session?.accessToken) {
    await revokeAccess(session.accessToken);
    forgetAnswer(session.accessToken);
  }
  const response = NextResponse.redirect(new URL("/gate/signed-out", GATE_URL), 303);
  response.cookies.delete({ name: SESSION_COOKIE, ...cookieOptions(0) });
  return response;
}
