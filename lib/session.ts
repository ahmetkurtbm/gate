import "server-only";
import { AUTH_ISSUER, isDemoMode } from "@/lib/config";
import { cookieName, seal, unseal } from "@/lib/sealed";

export type User = { id: string; name: string; email: string; role: "user" | "admin" };

export type Session = {
  user: User;
  /** auth'a "bu kişi hâlâ geçerli mi?" diye sormak için. Demoda yoktur. */
  accessToken?: string;
  checkedAt: number;
  exp: number;
};

export const SESSION_COOKIE = cookieName("gate-session");
export const SESSION_SECONDS = 8 * 60 * 60;
/** Engellenen ya da rolü değişen kişi en geç bu sürede fark edilir. */
const CHECK_EVERY_SECONDS = 2 * 60;
/** auth'a ulaşılamazsa açık oturumlar bu süre daha çalışır, sonra kapanır. */
const MAX_UNCHECKED_SECONDS = 15 * 60;

const now = () => Math.floor(Date.now() / 1000);

type Claims = { sub?: unknown; name?: unknown; email?: unknown; role?: unknown };

export function userFromClaims(claims: Claims): User | null {
  if (typeof claims.sub !== "string" || typeof claims.email !== "string") return null;
  return {
    id: claims.sub,
    email: claims.email,
    name: typeof claims.name === "string" && claims.name ? claims.name : claims.email,
    role: claims.role === "admin" ? "admin" : "user",
  };
}

export function newSession(user: User, accessToken?: string): Session {
  return { user, accessToken, checkedAt: now(), exp: now() + SESSION_SECONDS };
}

export function sealSession({ exp, ...session }: Session) {
  return seal("session", session, exp);
}

export async function readSession(cookie: string | undefined) {
  const session = await unseal<Session>("session", cookie);
  // auth'a sorulamayan oturum yalnızca demoda olabilir.
  return session?.accessToken || isDemoMode() ? session : null;
}

/**
 * Oturumu auth ile tazeler. Sonuç: aynı oturum (sorulmasına gerek yoktu ya da auth'a
 * ulaşılamadı), güncellenmiş yeni oturum, ya da null (oturum artık geçersiz).
 */
export async function refreshSession(session: Session): Promise<Session | null> {
  const age = now() - session.checkedAt;
  if (!session.accessToken || age < CHECK_EVERY_SECONDS) return session;

  const answer = await askAuthOnce(session.accessToken);
  if (answer === "unreachable") return age < MAX_UNCHECKED_SECONDS ? session : null;
  if (answer === "ended" || answer.id !== session.user.id) return null;
  return { ...session, user: answer, checkedAt: now() };
}

type Answer = User | "ended" | "unreachable";

/*
 * auth'un yanıtı (ulaşılamadıysa o da) kısa süre akılda tutulur. Böylece bir sayfanın
 * aynı anda gelen onlarca isteği auth'a tek soru olarak gider.
 */
const REMEMBER_MS = 30_000;
const MAX_ANSWERS = 5_000;
const answers = new Map<string, { answer: Promise<Answer>; until: number }>();

function askAuthOnce(accessToken: string) {
  const known = answers.get(accessToken);
  if (known && known.until > Date.now()) return known.answer;
  if (answers.size >= MAX_ANSWERS) answers.clear();
  const answer = askAuth(accessToken);
  answers.set(accessToken, { answer, until: Date.now() + REMEMBER_MS });
  return answer;
}

export function forgetAnswer(accessToken: string) {
  answers.delete(accessToken);
}

async function askAuth(accessToken: string): Promise<Answer> {
  try {
    const response = await fetch(`${AUTH_ISSUER}/oauth2/userinfo`, {
      headers: { authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) return userFromClaims(await response.json()) ?? "ended";
    // 429 ve 5xx auth'un geçici sorunudur; diğer 4xx yanıtlar "bu oturum bitti" demektir.
    return response.status >= 500 || response.status === 429 ? "unreachable" : "ended";
  } catch {
    return "unreachable";
  }
}
