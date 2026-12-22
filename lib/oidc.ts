import "server-only";
import * as oidc from "openid-client";
import { AUTH_ISSUER, GATE_URL, authConfig } from "@/lib/config";
import { cookieName } from "@/lib/sealed";

/** Giriş başlarken yazılır, auth'tan dönünce doğrulanıp silinir. */
export type PendingLogin = { state: string; nonce: string; verifier: string; next: string };
const LOGIN_COOKIE = cookieName("gate-login-");
/** Her girişin çerezi ayrıdır; iki sekmede başlatılan girişler birbirini bozmaz. */
export const loginCookie = (state: string | null) => `${LOGIN_COOKIE}${(state ?? "").replace(/[^\w-]/g, "").slice(0, 12)}`;
export const isLoginCookie = (name: string) => name.startsWith(LOGIN_COOKIE);
export const LOGIN_SECONDS = 10 * 60;

const CALLBACK_URL = `${GATE_URL}/gate/callback`;

let configuration: Promise<oidc.Configuration> | undefined;

/** auth'un adreslerini bir kez okur; okuyamazsa sonraki istekte yeniden dener. */
function getConfiguration() {
  configuration ??= oidc
    .discovery(new URL(AUTH_ISSUER), authConfig.clientId!, undefined, oidc.ClientSecretBasic(authConfig.clientSecret), {
      // Yalnızca yerel denemede şifresiz bağlantıya izin var.
      execute: new URL(AUTH_ISSUER).hostname === "localhost" ? [oidc.allowInsecureRequests] : [],
      timeout: 10,
    })
    .catch((error) => { configuration = undefined; throw error; });
  return configuration;
}

export async function startLogin(next: string): Promise<{ url: URL; pending: PendingLogin }> {
  const config = await getConfiguration();
  const pending = { state: oidc.randomState(), nonce: oidc.randomNonce(), verifier: oidc.randomPKCECodeVerifier(), next };
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: CALLBACK_URL,
    scope: "openid profile email",
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(pending.verifier),
    code_challenge_method: "S256",
  });
  return { url, pending };
}

export async function finishLogin(search: string, pending: PendingLogin) {
  const tokens = await oidc.authorizationCodeGrant(await getConfiguration(), new URL(`${CALLBACK_URL}${search}`), {
    expectedState: pending.state,
    expectedNonce: pending.nonce,
    pkceCodeVerifier: pending.verifier,
    idTokenExpected: true,
  });
  return { claims: tokens.claims()!, accessToken: tokens.access_token };
}

/** Çıkışta anahtarı auth'ta da iptal eder. Olmazsa çıkış yine tamamlanır. */
export async function revokeAccess(accessToken: string) {
  try { await oidc.tokenRevocation(await getConfiguration(), accessToken, { token_type_hint: "access_token" }); }
  catch (error) { console.error("Erişim anahtarı iptal edilemedi:", error); }
}

/** Girişten sonra yalnızca bu sitenin kendi sayfalarına dönülür. */
export function safeNext(value: string | null) {
  if (!value?.startsWith("/")) return "/";
  const url = URL.parse(value, GATE_URL);
  if (!url) return "/";
  const isOurs = url.origin === new URL(GATE_URL).origin;
  return isOurs && !url.pathname.startsWith("//") && !url.pathname.startsWith("/gate/") ? url.pathname + url.search : "/";
}
