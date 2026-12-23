import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { GATE_URL, isDemoMode, missingSettings, targets } from "@/lib/config";
import { IDENTITY_HEADER, REQUEST_ID_HEADER, signIdentity } from "@/lib/identity-token";
import { secondsToWait } from "@/lib/rate-limit";
import { accessFor, covers, findRule, isAllowed, normalizePath } from "@/lib/rules";
import { cookieOptions } from "@/lib/sealed";
import { getSite, type SiteInfo } from "@/lib/site";
import { SESSION_COOKIE, readSession, refreshSession, sealSession, type Session } from "@/lib/session";

const REQUESTS_PER_MINUTE = 300;
const LOGINS_PER_MINUTE = 20;
const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

/** Gate'in kendi dosyaları (next.config.ts, assetPrefix) kurallara girmez. */
export const config = { matcher: "/((?!gate-static/).*)" };

/** Her istek buradan geçer. Sıra: adres → hız sınırı → kaynak → site açık mı → oturum → yetki → iletme. */
export async function proxy(request: NextRequest) {
  const requestId = randomUUID();
  const path = normalizePath(request.nextUrl.pathname);
  const visit: Visit = { request, requestId, path: path ?? "?", isApi: path !== null && covers("/api", path) };

  if (path === null) return refuse(visit, 400, "Geçersiz adres.");
  if (path === "/gate/health") return NextResponse.next();

  const missing = missingSettings();
  if (missing.length > 0) {
    console.error(`Eksik ayar: ${missing.join(", ")}`);
    return refuse(visit, 503, "Site şu an hazır değil.");
  }

  const isOwnPage = covers("/gate", path);
  const isLogin = covers("/gate/login", path) || covers("/gate/callback", path);
  const wait = tooManyRequests(request, isLogin);
  if (wait > 0) {
    const response = refuse(visit, 429, `Çok fazla istek geldi. ${wait} saniye sonra yeniden dene.`);
    response.headers.set("retry-after", String(wait));
    return response;
  }

  if (!SAFE_METHODS.includes(request.method) && !isSameSite(request)) {
    return refuse(visit, 403, "Bu istek başka bir siteden geldi.");
  }

  const site = isOwnPage ? null : await getSite();
  if (site && !site.open) return closed(visit);

  const saved = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  const session = saved && await refreshSession(saved);

  const response = isOwnPage ? ownPage(visit, path, session) : await siteRequest(visit, path, session, site);
  response.headers.set(REQUEST_ID_HEADER, requestId);
  if (saved && !session) response.cookies.delete({ name: SESSION_COOKIE, ...cookieOptions(0) });
  else if (session && session !== saved) response.cookies.set(SESSION_COOKIE, await sealSession(session), cookieOptions(session.exp));
  return response;
}

type Visit = { request: NextRequest; requestId: string; path: string; isApi: boolean };

/** "/gate" paneli yalnızca yöneticiye açıktır; giriş, çıkış ve hata sayfaları herkese. */
function ownPage(visit: Visit, path: string, session: Session | null) {
  if (path !== "/gate") return NextResponse.next();
  if (!session) return askLogin(visit);
  return session.user.role === "admin" ? NextResponse.next() : denied(visit);
}

async function siteRequest(visit: Visit, path: string, session: Session | null, site: SiteInfo | null) {
  const { request, requestId, isApi } = visit;
  const rule = findRule(path);
  // Açık sayfalar yalnızca okunur: Next.js o adrese gönderilen formla korumalı bir işlemi de çalıştırabilir.
  const publicPaths = SAFE_METHODS.includes(request.method) ? site?.publicPaths ?? [] : [];
  if (!isAllowed(accessFor(rule, request.nextUrl, path, publicPaths), session?.user.role)) {
    if (session) return denied(visit);
    return isApi || !isPageVisit(request) ? refuse(visit, 401, "Önce giriş yapmalısın.") : askLogin(visit);
  }

  const targetUrl = targets[rule.target];
  if (!targetUrl || isDemoMode()) {
    return isApi ? refuse(visit, 503, `${rule.target} henüz bağlı değil.`) : NextResponse.rewrite(new URL("/gate/not-connected", request.url));
  }

  // Yalnızca yol ve sorgu taşınır; adresin sunucu kısmı her zaman ayardan gelir.
  const url = new URL(targetUrl);
  url.pathname = request.nextUrl.pathname;
  url.search = request.nextUrl.search;
  const headers = forwardedHeaders(request);
  headers.set(REQUEST_ID_HEADER, requestId);
  headers.set(IDENTITY_HEADER, await signIdentity(rule.target, requestId, session?.user));
  return NextResponse.rewrite(url, { request: { headers } });
}

/** Ziyaretçinin uydurduğu kimlik başlıkları ve gate'in çerezleri içeri geçmez. */
function forwardedHeaders(request: NextRequest) {
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) if (name.startsWith("x-gate-")) headers.delete(name);
  const cookies = request.cookies.getAll().filter(({ name }) => !/^(__Host-)?gate-/i.test(name));
  if (cookies.length > 0) headers.set("cookie", cookies.map(({ name, value }) => `${name}=${encodeURIComponent(value)}`).join("; "));
  else headers.delete("cookie");
  return headers;
}

function tooManyRequests(request: NextRequest, isLogin: boolean) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?";
  if (isLogin) return secondsToWait(`login:${ip}`, LOGINS_PER_MINUTE);
  return secondsToWait(`all:${ip}`, REQUESTS_PER_MINUTE);
}

/** Başka bir sitenin, giriş yapmış kullanıcının adına işlem göndermesini engeller. */
function isSameSite(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin) return origin === new URL(GATE_URL).origin;
  return ["same-origin", "none", null].includes(request.headers.get("sec-fetch-site"));
}

/** Sayfanın arka planda istediği resim ya da veri giriş sayfasına yollanmaz; yalnızca sayfa açılışı yollanır. */
function isPageVisit(request: NextRequest) {
  return ["navigate", null].includes(request.headers.get("sec-fetch-mode"));
}

function askLogin({ request }: Visit) {
  const url = new URL("/gate/login", GATE_URL);
  if (SAFE_METHODS.includes(request.method)) url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url, 303);
}

function denied(visit: Visit) {
  if (visit.isApi) return refuse(visit, 403, "Bu işlem için yetkin yok.");
  log(visit, 403);
  return NextResponse.rewrite(new URL("/gate/denied", visit.request.url), { status: 403 });
}

/** Site auth > Siteler sayfasından kapatılmış. */
function closed(visit: Visit) {
  if (visit.isApi || !isPageVisit(visit.request)) return refuse(visit, 503, "Site şu an kapalı.");
  log(visit, 503);
  const headers = { [REQUEST_ID_HEADER]: visit.requestId, "cache-control": "no-store", "retry-after": "3600" };
  return NextResponse.rewrite(new URL("/gate/closed", visit.request.url), { status: 503, headers });
}

function refuse(visit: Visit, status: number, message: string) {
  log(visit, status);
  const headers = { [REQUEST_ID_HEADER]: visit.requestId, "cache-control": "no-store" };
  if (visit.isApi) return NextResponse.json({ error: message, requestId: visit.requestId }, { status, headers });
  return new NextResponse(message, { status, headers: { ...headers, "content-type": "text/plain; charset=utf-8" } });
}

/** Durdurulan istekler kayda geçer; adresin sorgu kısmı gizli bilgi içerebileceği için yazılmaz. */
function log({ request, requestId, path }: Visit, status: number) {
  console.warn(JSON.stringify({ event: "gate.refused", status, method: request.method, path, requestId }));
}
