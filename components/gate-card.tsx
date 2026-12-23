import type { CSSProperties, ReactNode } from "react";
import { connection } from "next/server";
import { Brand } from "@/components/brand";
import { getSite, type SiteInfo } from "@/lib/site";

/** Sitenin rengi yeşilin yerine geçer. Arka plan resmi yoksa sayfa sitenin açık renginde kalır. */
function siteStyle({ color, background }: SiteInfo) {
  return {
    ...(color && { "--green": color, "--green-dark": `color-mix(in srgb, ${color} 80%, black)`, "--green-soft": `color-mix(in srgb, ${color} 12%, white)` }),
    ...(background && { "--site-image": `url("${background}")` }),
  } as CSSProperties;
}

/** Gate'in tek kutulu sayfaları: demo girişi, hata, yetki yok, çıkış, site kapalı. Ziyaretçi sitenin adını, logosunu, rengini ve arka plan resmini görür. */
export async function GateCard({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  // Derleme sırasında hazırlanmasın; site bilgisi her istekte güncel olmalı.
  await connection();
  const site = await getSite();
  return (
    <main className={site ? "auth-page auth-site" : "auth-page"} style={site ? siteStyle(site) : undefined}>
      <section className="auth-card">
        <Brand site={site ?? undefined} />
        <header>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        {children}
      </section>
    </main>
  );
}
