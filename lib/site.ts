import "server-only";
import { AUTH_URL, authConfig, isDemoMode } from "@/lib/config";

/** auth > Siteler sayfasında bu site için seçilenler. */
export type SiteInfo = { name: string; color: string | null; logo: string | null; background: string | null; open: boolean; publicPaths: string[] };

const REMEMBER_MS = 30_000;
let known: { site: SiteInfo | null; until: number } | undefined;
let asking: Promise<SiteInfo | null> | undefined;

/**
 * Site bilgisi 30 saniye akılda tutulur. auth'a ulaşılamazsa son bilinen kullanılır; hiç
 * bilinmiyorsa null döner ve lib/rules.ts'teki kurallar geçer (her sayfa giriş ister).
 */
export function getSite(): Promise<SiteInfo | null> {
  if (isDemoMode() || !authConfig.clientId) return Promise.resolve(null);
  if (known && known.until > Date.now()) return Promise.resolve(known.site);
  asking ??= askAuth()
    .catch((error) => { console.error("Site bilgisi alınamadı:", error); return known?.site ?? null; })
    .then((site) => { known = { site, until: Date.now() + REMEMBER_MS }; return site; })
    .finally(() => { asking = undefined; });
  return asking;
}

async function askAuth(): Promise<SiteInfo | null> {
  const response = await fetch(`${AUTH_URL}/api/site-info?client_id=${encodeURIComponent(authConfig.clientId!)}`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
  // Siteler sayfasına eklenmemiş uygulama: eski kurallar geçer.
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`auth ${response.status} döndü.`);
  return parseSite(await response.json());
}

export function parseSite(data: Record<string, unknown>): SiteInfo {
  if (typeof data?.name !== "string" || typeof data.open !== "boolean" || !Array.isArray(data.publicPaths)) throw new Error("Site bilgisi beklenen biçimde değil.");
  return {
    name: data.name,
    open: data.open,
    publicPaths: data.publicPaths.filter((path): path is string => typeof path === "string"),
    color: typeof data.color === "string" && /^#[0-9a-f]{6}$/i.test(data.color) ? data.color : null,
    logo: typeof data.logo === "string" && data.logo.startsWith("/api/sites/") ? AUTH_URL + data.logo : null,
    // Adres CSS içine yazılır; beklenen biçimin dışındaki hiçbir şey kabul edilmez.
    background: typeof data.background === "string" && /^\/api\/sites\/[\w-]+\/background\?v=\w+$/.test(data.background) ? AUTH_URL + data.background : null,
  };
}
