import "server-only";

/** Sondaki eğik çizgiyi atar; boş değer "tanımlı değil" sayılır. */
function address(value: string | undefined) {
  const trimmed = value?.trim().replace(/\/+$/, "");
  return trimmed || undefined;
}

export type Target = "web" | "api";

export const GATE_URL = address(process.env.GATE_URL) ?? "http://localhost:3000";

export const authConfig = {
  url: address(process.env.AUTH_URL),
  clientId: process.env.AUTH_CLIENT_ID?.trim(),
  clientSecret: process.env.AUTH_CLIENT_SECRET?.trim(),
};

export const AUTH_URL = authConfig.url;

/** better-auth'un OpenID Connect adresi. */
export const AUTH_ISSUER = `${authConfig.url}/api/auth`;

export const targets: Record<Target, string | undefined> = {
  web: address(process.env.WEB_URL),
  api: address(process.env.API_URL),
};

function secret(name: "SESSION_SECRET" | "SIGNING_SECRET") {
  // Demo gerçek anahtarı hiç kullanmaz; yoksa önizlemede alınan çerez canlıda da geçerdi.
  if (isDemoMode()) return `${name}-yalnizca-demo-icin-kullanilan-anahtar`;
  const value = process.env[name]?.trim();
  if (value && value.length >= 32) return value;
  throw new Error(`${name} en az 32 karakter olmalı.`);
}

/** Oturum çerezini şifreler; yalnızca gate bilir. */
export const sessionSecret = () => secret("SESSION_SECRET");
/** web ve api'ye giden kimliği imzalar; onlar da bilir. */
export const signingSecret = () => secret("SIGNING_SECRET");

/**
 * Demo: auth bağlı değilken sahte hesapla deneme. Canlıda hiçbir zaman açılmaz ve
 * demo kullanıcısı hiçbir projeye iletilmez.
 */
export function isDemoMode() {
  const isProduction = process.env.VERCEL ? process.env.VERCEL_ENV !== "preview" : process.env.NODE_ENV === "production";
  return !authConfig.url && !isProduction;
}

/** Canlıda eksik ayar varsa kapı kapalı kalır. */
export function missingSettings() {
  if (isDemoMode()) return [];
  const settings = {
    GATE_URL: process.env.GATE_URL,
    AUTH_URL: authConfig.url,
    AUTH_CLIENT_ID: authConfig.clientId,
    AUTH_CLIENT_SECRET: authConfig.clientSecret,
    SESSION_SECRET: (process.env.SESSION_SECRET?.trim().length ?? 0) >= 32,
    SIGNING_SECRET: (process.env.SIGNING_SECRET?.trim().length ?? 0) >= 32,
  };
  return Object.entries(settings).filter(([, value]) => !value).map(([name]) => name);
}
