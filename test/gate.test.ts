import { decodeJwt, jwtVerify } from "jose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { safeNext } from "@/lib/oidc";
import { secondsToWait } from "@/lib/rate-limit";
import { findRule, normalizePath } from "@/lib/rules";
import { SESSION_COOKIE, newSession, readSession, sealSession, userFromClaims, type Session } from "@/lib/session";
import { proxy } from "@/proxy";

const GATE = "https://gate.test";
let requests = 0;

// Her oturumun anahtarı ayrı: auth yanıtları anahtara göre akılda tutulur.
let tokens = 0;

type Options = { method?: string; headers?: Record<string, string>; session?: Partial<Session> & { role?: "user" | "admin" }; ip?: string };

async function visit(path: string, { method = "GET", headers = {}, session, ip }: Options = {}) {
  const all = new Headers({ "x-forwarded-for": ip ?? `10.1.${Math.floor(++requests / 250)}.${requests % 250}`, ...headers });
  if (session) {
    const { role = "user", ...rest } = session;
    const cookie = await sealSession({ ...newSession({ id: "u1", name: "Ayşe", email: "ayse@test.dev", role }, `token-${++tokens}`), ...rest });
    all.set("cookie", [headers.cookie, `${SESSION_COOKIE}=${cookie}`].filter(Boolean).join("; "));
  }
  return proxy(new NextRequest(`${GATE}${path}`, { method, headers: all }));
}

const destination = (response: Response) => response.headers.get("x-middleware-rewrite");
const forwarded = (response: Response, name: string) => response.headers.get(`x-middleware-request-${name}`);
const ago = (seconds: number) => Math.floor(Date.now() / 1000) - seconds;

// Site bilgisi bütün testlerde sahtedir; kendi testleri aşağıda gerçeğini çalıştırır.
const site = vi.hoisted(() => ({ current: null as null | import("@/lib/site").SiteInfo }));
vi.mock("@/lib/site", async (original) => ({ ...(await original<typeof import("@/lib/site")>()), getSite: async () => site.current }));

beforeEach(() => { site.current = null; vi.spyOn(console, "warn").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

describe("adres kuralları", () => {
  it("gizlenmiş yönetici adreslerini de yönetici kuralına sokar", () => {
    for (const path of ["/admin", "/admin/", "/admin/users", "/%61dmin", "/ADMIN", "/Adm%69n/x"]) {
      expect(findRule(normalizePath(path)!).access, path).toBe("admin");
    }
    expect(findRule("/administrator").access).toBe("user");
    expect(findRule("/api/publicity").access).toBe("user");
  });

  it("belirsiz adresleri reddeder", async () => {
    for (const path of ["//admin", "/a//b", "/a%2fadmin", "/a%5cb", "/%2561dmin", "/%zz", "/a/%2e%2e/admin", "/a%00", "/admin.rsc", "/admin.RSC/", "/admin.segments/_tree.segment", "/_next/data/x/admin.json"]) {
      expect(normalizePath(path), path).toBeNull();
    }
    for (const path of ["/%2561dmin", "/admin.rsc.rsc"]) expect((await visit(path, { session: {} })).status, path).toBe(400);
  });
});

describe("kapı", () => {
  it("girişi olmayanı giriş sayfasına yollar ve döneceği yeri hatırlar", async () => {
    const response = await visit("/raporlar?ay=5");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${GATE}/gate/login?next=%2Fraporlar%3Fay%3D5`);
  });

  it("sayfanın arka plan isteğini giriş sayfasına yollamaz", async () => {
    expect((await visit("/resim.png", { headers: { "sec-fetch-mode": "no-cors" } })).status).toBe(401);
    expect((await visit("/raporlar", { headers: { "sec-fetch-mode": "navigate" } })).status).toBe(303);
  });

  it("api'ye girişsiz gelene yönlendirme değil 401 döner", async () => {
    const response = await visit("/api/orders");
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "Önce giriş yapmalısın." });
  });

  it("isteği imzalı kimlikle doğru projeye iletir", async () => {
    const response = await visit("/api/orders?x=1", { session: {} });
    expect(destination(response)).toBe("https://api.test/api/orders?x=1");
    const { payload } = await jwtVerify(forwarded(response, "x-gate-identity")!, new TextEncoder().encode(process.env.SIGNING_SECRET), { issuer: "gate", audience: "api" });
    expect(payload).toMatchObject({ sub: "u1", email: "ayse@test.dev", role: "user", rid: response.headers.get("x-request-id") });
    expect(payload.exp! - payload.iat!).toBe(60);
  });

  it("herkese açık adreste kimliği boş gönderir", async () => {
    const response = await visit("/api/public/status");
    expect(destination(response)).toBe("https://api.test/api/public/status");
    expect(decodeJwt(forwarded(response, "x-gate-identity")!).sub).toBeUndefined();
  });

  it("uydurma kimlik başlığını ve kendi çerezini içeri geçirmez", async () => {
    const response = await visit("/", { session: {}, headers: { "x-gate-identity": "sahte", "x-gate-role": "admin", cookie: "tema=koyu" } });
    expect(decodeJwt(forwarded(response, "x-gate-identity")!).role).toBe("user");
    expect(response.headers.get("x-middleware-override-headers")).not.toContain("x-gate-role");
    expect(forwarded(response, "cookie")).toBe("tema=koyu");
  });

  it("yönetici sayfasını yalnızca yöneticiye açar", async () => {
    expect((await visit("/admin", { session: {} })).status).toBe(403);
    expect((await visit("/api/admin/x", { session: {} })).status).toBe(403);
    for (const path of ["/gate", "/gate/"]) expect((await visit(path, { session: {} })).status).toBe(403);
    expect(destination(await visit("/admin", { session: { role: "admin" } }))).toBe("https://web.test/admin");
  });

  it("bozuk, süresi dolmuş ya da başka amaçla üretilmiş çerezi kabul etmez", async () => {
    expect((await visit("/api/x", { headers: { cookie: `${SESSION_COOKIE}=bozuk` } })).status).toBe(401);
    expect((await visit("/api/x", { session: { exp: ago(1) } })).status).toBe(401);
    // Demoda açılmış oturum: auth anahtarı yoktur.
    expect((await visit("/api/x", { session: { role: "admin", accessToken: undefined } })).status).toBe(401);
    const { seal } = await import("@/lib/sealed");
    const other = await seal("login", { user: { id: "u1", role: "admin" }, checkedAt: ago(0) }, ago(-60));
    expect(await readSession(other)).toBeNull();
  });

  it("başka siteden gelen yazma isteğini durdurur", async () => {
    const blocked: Record<string, string>[] = [{ origin: "https://kotu.test" }, { origin: "null" }, { "sec-fetch-site": "cross-site" }];
    for (const headers of blocked) expect((await visit("/api/orders", { method: "POST", session: {}, headers })).status).toBe(403);
    expect(destination(await visit("/api/orders", { method: "POST", session: {}, headers: { origin: GATE } }))).toBe("https://api.test/api/orders");
  });

  it("çok hızlı gelen adresi yavaşlatır, diğerlerini etkilemez", async () => {
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await visit("/gate/login", { ip: "10.9.9.9" })).status);
    expect(statuses.slice(0, 20)).not.toContain(429);
    expect(statuses[20]).toBe(429);
    expect((await visit("/gate/login", { ip: "10.9.9.8" })).status).not.toBe(429);
    expect(secondsToWait("yeni", 1, 0)).toBe(0);
    expect(secondsToWait("yeni", 1, 1000)).toBe(59);
    expect(secondsToWait("yeni", 1, 60_000)).toBe(0);
  });
});

describe("oturumun auth ile tazelenmesi", () => {
  const stubAuth = (response: () => Promise<Response>) => {
    const fetchMock = vi.fn(response);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("yeni sorulmuş oturum için auth'u yormaz", async () => {
    const fetchMock = stubAuth(async () => new Response(null, { status: 500 }));
    await visit("/", { session: { checkedAt: ago(30) } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("aynı anda gelen istekler için auth'a bir kez sorar", async () => {
    const fetchMock = stubAuth(async () => Response.json({ sub: "u1", email: "ayse@test.dev", role: "user" }));
    const session = { accessToken: "ortak", checkedAt: ago(200) };
    const responses = await Promise.all(Array.from({ length: 10 }, () => visit("/", { session })));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(responses.every((response) => destination(response) === "https://web.test/")).toBe(true);
  });

  it("engellenen kişiyi çıkarır ve çerezini siler", async () => {
    stubAuth(async () => new Response(null, { status: 401 }));
    const response = await visit("/api/orders", { session: { checkedAt: ago(200) } });
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toMatch(/__Host-gate-session=;.*Secure/);
  });

  it("rolü alınan yöneticiyi hemen durdurur", async () => {
    stubAuth(async () => Response.json({ sub: "u1", email: "ayse@test.dev", role: "user" }));
    expect((await visit("/api/admin/x", { session: { role: "admin", checkedAt: ago(200) } })).status).toBe(403);
  });

  it("başka birinin kimliği dönerse oturumu kapatır", async () => {
    stubAuth(async () => Response.json({ sub: "u2", email: "b@test.dev", role: "admin" }));
    expect((await visit("/api/orders", { session: { checkedAt: ago(200) } })).status).toBe(401);
  });

  it("auth'a ulaşılamazsa 15 dakika bekler, sonra kapatır", async () => {
    stubAuth(async () => { throw new Error("ağ yok"); });
    expect(destination(await visit("/", { session: { checkedAt: ago(200) } }))).toBe("https://web.test/");
    expect((await visit("/", { session: { checkedAt: ago(16 * 60) } })).status).toBe(303);
  });
});

describe("giriş", () => {
  it("girişten sonra yalnızca kendi sayfalarımıza döner", () => {
    expect(safeNext("/raporlar?ay=5")).toBe("/raporlar?ay=5");
    for (const next of [null, "https://kotu.test", "//kotu.test", "/\\kotu.test", "/x/..//kotu.test", "/gate/login", "javascript:alert(1)"]) expect(safeNext(next), String(next)).toBe("/");
  });

  it("tanımadığı rolü yetkisiz sayar", () => {
    expect(userFromClaims({ sub: "1", email: "a@b.c", role: "superadmin" })?.role).toBe("user");
    expect(userFromClaims({ sub: "1" })).toBeNull();
  });
});

describe("eksik ayar", () => {
  it("demo gerçek anahtarı kullanmaz", async () => {
    vi.stubEnv("AUTH_URL", "");
    vi.resetModules();
    const { sessionSecret } = await import("@/lib/config");
    expect(sessionSecret()).not.toBe(process.env.SESSION_SECRET);
  });

  async function freshProxy() {
    vi.resetModules();
    vi.spyOn(console, "error").mockImplementation(() => {});
    return (await import("@/proxy")).proxy;
  }

  it("canlıda auth yoksa demo açılmaz, kapı kapalı kalır", async () => {
    vi.stubEnv("AUTH_URL", "");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    const response = await (await freshProxy())(new NextRequest(`${GATE}/api/public/x`));
    expect(response.status).toBe(503);
  });

  it("demo kullanıcısı hiçbir projeye iletilmez", async () => {
    vi.stubEnv("AUTH_URL", "");
    const demoProxy = await freshProxy();
    const response = await demoProxy(new NextRequest(`${GATE}/api/public/x`));
    expect(response.status).toBe(503);
    expect(destination(response)).toBeNull();
  });
});

describe("site ayarları", () => {
  const info = { name: "Ayşe Diyet", color: "#7a1f5c", logo: null, background: null, open: true, publicPaths: [] as string[] };

  it("yalnızca seçilen sayfaları girişsiz açar", async () => {
    site.current = { ...info, publicPaths: ["/", "/blog"] };
    for (const path of ["/", "/blog", "/BLOG/yazi"]) expect(destination(await visit(path)), path).toContain("https://web.test/");
    for (const path of ["/randevu", "/blogcu", "/admin"]) expect((await visit(path)).status, path).toBe(303);
    expect((await visit("/api/orders")).status).toBe(401);
  });

  it("bütün site açılsa da yönetim ve api kapalı kalır", async () => {
    // auth bozuk ya da kötü niyetli bir liste yollasa bile.
    site.current = { ...info, publicPaths: ["/*", "/admin", "/api"] };
    expect(destination(await visit("/randevu"))).toBe("https://web.test/randevu");
    for (const path of ["/admin", "/%61dmin/x"]) expect((await visit(path)).status, path).toBe(303);
    for (const path of ["/api/orders", "/api/admin/x"]) expect((await visit(path)).status, path).toBe(401);
  });

  it("açık sayfanın resimleri görünür, korumalı resimler görünmez", async () => {
    site.current = { ...info, publicPaths: ["/", "/resimler"] };
    const image = async (url: string) => (await visit(`/_next/image?${url}&w=640&q=75`, { headers: { "sec-fetch-mode": "no-cors" } })).status;
    for (const url of ["url=%2F_next%2Fstatic%2Fmedia%2Fa.png", "url=%2Fresimler%2Fa.png", "url=https%3A%2F%2Fcdn.test%2Fa.png"]) expect(await image(url), url).toBe(200);
    for (const url of ["url=%2Fuyeler%2Fa.png", "url=%2Fadmin%2Fa.png", "url=%2Fapi%2Fdosya", "url=%2Fresimler%2F..%2Fuyeler%2Fa.png", "url=https%3A%2F%2Fgate.test%2Fuyeler%2Fa.png", "url=%2Fresimler%2Fa.png&url=%2Fuyeler%2Fa.png", "x=1"]) expect(await image(url), url).toBe(401);
    site.current = { ...info, publicPaths: [] };
    expect(await image("url=%2F_next%2Fstatic%2Fmedia%2Fa.png")).toBe(401);
  });

  it("açık sayfaya girişsiz form gönderilemez", async () => {
    site.current = { ...info, publicPaths: ["/*"] };
    expect(destination(await visit("/", { method: "POST", headers: { origin: GATE } }))).toBeNull();
  });

  it("açık sayfada giriş yapmış kişi tanınır, yapmamış kişi boş gider", async () => {
    site.current = { ...info, publicPaths: ["/"] };
    expect(decodeJwt(forwarded(await visit("/", { session: {} }), "x-gate-identity")!).sub).toBe("u1");
    expect(decodeJwt(forwarded(await visit("/"), "x-gate-identity")!).sub).toBeUndefined();
  });

  it("kapalı siteye yönetici dahil kimse giremez, sağlık ucu çalışır", async () => {
    site.current = { ...info, open: false, publicPaths: ["/*"] };
    const page = await visit("/", { session: { role: "admin" } });
    expect([page.status, destination(page)]).toEqual([503, `${GATE}/gate/closed`]);
    const api = await visit("/api/orders", { session: {} });
    expect([api.status, destination(api)]).toEqual([503, null]);
    expect((await visit("/gate/health")).status).toBe(200);
  });
});

describe("site bilgisinin auth'tan alınması", () => {
  async function fresh(reply: () => Promise<Response>) {
    vi.resetModules();
    const fetchMock = vi.fn(reply);
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { getSite } = await vi.importActual<typeof import("@/lib/site")>("@/lib/site");
    return { getSite, fetchMock };
  }
  const reply = { name: "Ayşe Diyet", color: "#7a1f5c", logo: "/api/sites/1/logo?v=1", background: "/api/sites/1/background?v=ab12", open: true, publicPaths: ["/"] };

  it("aynı anda ve art arda gelen isteklerde bir kez sorar", async () => {
    const { getSite, fetchMock } = await fresh(async () => Response.json(reply));
    const answers = await Promise.all(Array.from({ length: 10 }, () => getSite()));
    expect(await getSite()).toEqual({ ...reply, logo: "https://auth.test/api/sites/1/logo?v=1", background: "https://auth.test/api/sites/1/background?v=ab12" });
    expect(answers[9]).toEqual(answers[0]);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("https://auth.test/api/site-info?client_id=test-client", expect.anything());
  });

  it("beklenmeyen arka plan adresini sayfaya yazmaz", async () => {
    const { getSite } = await fresh(async () => Response.json({ ...reply, background: '/api/sites/1/background?v=1") , url("https://kotu.test' }));
    expect((await getSite())?.background).toBeNull();
  });

  it("auth'a ulaşılamazsa son bilineni kullanır, hiç bilinmiyorsa eski kurallar geçer", async () => {
    let up = false;
    const { getSite } = await fresh(async () => { if (!up) throw new Error("ağ yok"); return Response.json({ ...reply, open: false }); });
    expect(await getSite()).toBeNull();
    vi.useFakeTimers();
    try {
      up = true; vi.setSystemTime(Date.now() + 31_000);
      expect((await getSite())?.open).toBe(false);
      up = false; vi.setSystemTime(Date.now() + 31_000);
      expect((await getSite())?.open).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it("siteye eklenmemiş uygulamada ve bozuk yanıtta eski kurallar geçer", async () => {
    expect(await (await fresh(async () => new Response("{}", { status: 404 }))).getSite()).toBeNull();
    expect(await (await fresh(async () => Response.json({ open: "evet" }))).getSite()).toBeNull();
  });
});
