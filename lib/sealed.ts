import "server-only";
import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { GATE_URL, sessionSecret } from "@/lib/config";

/*
 * Şifreli çerezler. İçeriği tarayıcı okuyamaz ve değiştiremez, bu yüzden gate'in
 * veritabanına ihtiyacı yoktur.
 */
const key = (purpose: string) => createHash("sha256").update(`${purpose}:${sessionSecret()}`).digest();

export async function seal(purpose: string, data: Record<string, unknown>, expiresAt: number) {
  return new EncryptJWT(data)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setExpirationTime(expiresAt)
    .encrypt(key(purpose));
}

export async function unseal<T>(purpose: string, value: string | undefined): Promise<T | null> {
  if (!value) return null;
  try {
    const { payload } = await jwtDecrypt(value, key(purpose), { contentEncryptionAlgorithms: ["A256GCM"], keyManagementAlgorithms: ["dir"] });
    return payload as T;
  } catch {
    return null;
  }
}

const isSecure = GATE_URL.startsWith("https://");

/** "__Host-" öneki çerezi yalnızca bu adrese bağlar; https olmadan kullanılamaz. */
export const cookieName = (name: string) => `${isSecure ? "__Host-" : ""}${name}`;

export function cookieOptions(expiresAt: number) {
  return { httpOnly: true, secure: isSecure, sameSite: "lax" as const, path: "/", expires: new Date(expiresAt * 1000) };
}
