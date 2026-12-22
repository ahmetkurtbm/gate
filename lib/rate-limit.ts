/*
 * Dakikalık istek sınırı. Sayaç sunucunun belleğindedir: Vercel birden çok kopya
 * çalıştırırsa her kopya ayrı sayar. Aşırı yüklenen tek bir kaynağı yavaşlatmak için
 * yeterlidir; büyük saldırıları Vercel'in kendi koruması karşılar.
 */
const WINDOW_MS = 60_000;
const MAX_ENTRIES = 10_000;
const counters = new Map<string, { count: number; resetAt: number }>();

/** Sınır aşıldıysa kaç saniye beklenmesi gerektiğini, aşılmadıysa 0 döndürür. */
export function secondsToWait(key: string, limit: number, now = Date.now()) {
  let counter = counters.get(key);
  if (!counter || counter.resetAt <= now) {
    if (counters.size >= MAX_ENTRIES) makeRoom(now);
    counter = { count: 0, resetAt: now + WINDOW_MS };
    counters.set(key, counter);
  }
  counter.count += 1;
  return counter.count > limit ? Math.ceil((counter.resetAt - now) / 1000) : 0;
}

function makeRoom(now: number) {
  for (const [key, counter] of counters) if (counter.resetAt <= now) counters.delete(key);
  // Hepsi hâlâ geçerliyse en eskiler gider (Map ekleme sırasını korur).
  for (const key of counters.keys()) {
    if (counters.size < MAX_ENTRIES) break;
    counters.delete(key);
  }
}
