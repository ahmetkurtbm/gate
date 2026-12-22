import "server-only";
import { SignJWT } from "jose";
import { signingSecret, type Target } from "@/lib/config";
import type { User } from "@/lib/session";

export const IDENTITY_HEADER = "x-gate-identity";
export const REQUEST_ID_HEADER = "x-request-id";

/**
 * web ve api'ye giden imzalı kimlik kartı. Onlar imzayı doğrular; böylece gate'i atlayıp
 * doğrudan kendi adreslerine gelen istekleri reddedebilirler. Giriş gerekmeyen
 * adreslerde "sub" yoktur: "istek kapıdan geçti ama kim olduğu bilinmiyor".
 */
export function signIdentity(target: Target, requestId: string, user?: User) {
  const claims = user ? { name: user.name, email: user.email, role: user.role } : {};
  const token = new SignJWT({ ...claims, rid: requestId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("gate")
    .setAudience(target)
    .setIssuedAt()
    .setExpirationTime("60s");
  if (user) token.setSubject(user.id);
  return token.sign(new TextEncoder().encode(signingSecret()));
}
