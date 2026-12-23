# gate

Bir web sitesinin giriş kapısı. Ziyaretçi yalnızca bu adresi görür; gate her isteğe bakar, girişi olmayanı
[auth](https://github.com/ahmetkurtbm/gatehub)'a yollar, yetkisi olmayanı durdurur, geri kalanını `web` ya da `api` projesine iletir.

```
ziyaretçi → gate ─┬─ /api/*  → api
              │   └─ diğer   → web
              └─ giriş → auth
```

Her site kendi gate'ini kullanır, auth ortaktır.

## Nerede ne var

| Dosya | İş |
|---|---|
| `proxy.ts` | Her isteğin geçtiği yer: adres → hız sınırı → kaynak → oturum → yetki → iletme |
| `lib/rules.ts` | Hangi adrese kim girebilir, istek hangi projeye gider |
| `lib/site.ts` | Sitenin auth'taki ayarları: ad, logo, renk, açık mı, girişsiz sayfalar |
| `lib/session.ts` | Oturum ve auth'a "hâlâ geçerli mi?" sorusu |
| `lib/oidc.ts` | auth ile giriş (OpenID Connect, PKCE) |
| `lib/identity-token.ts` | web ve api'ye giden imzalı kimlik |
| `lib/config.ts` | Ortam ayarları ve demo modu |
| `app/gate/*` | Giriş, dönüş, çıkış, hata sayfaları ve yönetici paneli (`/gate`) |

`/gate` ve `/gate-static` ile başlayan adresler gate'indir; web projesi bunları kullanamaz.

## Kurulum

```bash
npm install
npm run dev   # http://localhost:3000, ayar yoksa demo modu
```

Gerçek girişle çalıştırmak için `.env.example` dosyasını `.env.local` olarak kopyala ve doldur. Client ID ile secret,
auth'taki **Uygulamalar → Yeni uygulama** ekranından alınır; dönüş adresi `<GATE_URL>/gate/callback` olmalı.

Demo modu canlıda (Vercel production) açılmaz: ayar eksikse kapı kapalı kalır ve 503 döner.

## İçerideki proje isteği nasıl doğrular

gate her isteğe `x-gate-identity` başlığını ekler: `SIGNING_SECRET` ile imzalı, 60 saniye geçerli bir JWT (HS256).
web ve api imzayı, `iss: "gate"` ve `aud: "web"` / `"api"` değerlerini doğrulamalı, başlık yoksa isteği reddetmelidir.
Yoksa kendi `vercel.app` adreslerinden kapı atlanabilir. Yönetici sayfaları `role` değerini ayrıca kontrol etmelidir. `sub` yoksa ziyaretçi giriş yapmamıştır.

Çıkış için web, `/gate/logout` adresine POST formu gönderir.

## Bilinmesi gerekenler

- `OTEL_EXPORTER_OTLP_ENDPOINT` ve `OTEL_EXPORTER_OTLP_HEADERS` (auth ile aynı değerler) yazılırsa istek ölçümleri Grafana'ya gider, `monitor` oradan okur. İsteğe bağlıdır.
- Uygulama auth'taki Siteler sayfasında bir siteye bağlıysa ad, logo, renk, kapatma ve girişsiz sayfalar oradan gelir (30 saniye bellekte tutulur). Bağlı değilse her sayfa giriş ister.
- Girişsiz sayfalar yalnızca okunur. `/admin`, `/api` ve `/gate` hiçbir ayarla açılmaz.
- Oturum 8 saat sürer. Engellenen ya da rolü değişen kişi, sonraki isteğinde en geç 2-3 dakikada fark edilir.
- auth'a ulaşılamazsa açık oturumlar 15 dakika daha çalışır, sonra kapanır. Yeni giriş yapılamaz.
- `.rsc` ile biten adresler reddedilir (Next.js sayfa verisi); web bu adla dosya yayınlayamaz.
- Çıkış yalnızca bu siteden çıkarır; auth'taki oturum açık kalır.
- Hız sınırı (IP başına dakikada 300 istek, 20 giriş) sunucu belleğindedir. Vercel birden çok kopya çalıştırırsa her kopya ayrı sayar.
