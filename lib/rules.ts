import type { Target } from "@/lib/config";

export type Access = "public" | "user" | "admin";
export type Rule = { path: string; access: Access; target: Target };

/**
 * Kapının kuralları. Bir adrese en uzun eşleşen kural uygulanır;
 * "/admin" kuralı "/admin" ve altındaki her adresi kapsar.
 */
export const RULES: Rule[] = [
  { path: "/", access: "user", target: "web" },
  { path: "/admin", access: "admin", target: "web" },
  { path: "/_next/static", access: "public", target: "web" },
  { path: "/favicon.ico", access: "public", target: "web" },
  { path: "/robots.txt", access: "public", target: "web" },
  { path: "/api", access: "user", target: "api" },
  { path: "/api/public", access: "public", target: "api" },
  { path: "/api/admin", access: "admin", target: "api" },
];

/**
 * Adresi kurala bakmadan önce sadeleştirir. "/%61dmin" gibi gizlenmiş adresler kuralı
 * atlatmasın diye çözülür; ".." ya da "//" gibi belirsiz adresler reddedilir (null).
 * Next.js'in sayfa verisi adresleri ("/admin.rsc", "/_next/data/...") de reddedilir:
 * tarayıcı bunları kendisi istemez, "/admin" sayfasını başka adla açmaya yararlar.
 */
export function normalizePath(pathname: string) {
  if (/%2f|%5c/i.test(pathname)) return null;
  let path: string;
  try { path = decodeURIComponent(pathname); } catch { return null; }
  if (/%[0-9a-f]{2}/i.test(path) || /[\\\u0000-\u001f\u007f]/.test(path) || path.includes("//")) return null;
  if (path.split("/").some((part) => part === "." || part === "..")) return null;
  path = path.toLowerCase();
  if (path.split("/").some((part) => part.endsWith(".rsc") || part.endsWith(".segments")) || covers("/_next/data", path)) return null;
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

export function covers(prefix: string, path: string) {
  return prefix === "/" || path === prefix || path.startsWith(`${prefix}/`);
}

export function findRule(path: string): Rule {
  return RULES.filter((rule) => covers(rule.path, path)).sort((a, b) => b.path.length - a.path.length)[0];
}

export function isAllowed(access: Access, role: string | undefined) {
  if (access === "public") return true;
  if (access === "user") return role !== undefined;
  return role === "admin";
}
