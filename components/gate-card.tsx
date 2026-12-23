import type { CSSProperties, ReactNode } from "react";
import { connection } from "next/server";
import { Brand } from "@/components/brand";
import { getSite } from "@/lib/site";

/** Gate'in tek kutulu sayfaları: demo girişi, hata, yetki yok, çıkış, site kapalı. Ziyaretçi sitenin adını, logosunu ve rengini görür. */
export async function GateCard({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  // Derleme sırasında hazırlanmasın; site bilgisi her istekte güncel olmalı.
  await connection();
  const site = await getSite();
  const colors = site?.color ? { "--green": site.color, "--green-dark": `color-mix(in srgb, ${site.color} 80%, black)` } as CSSProperties : undefined;
  return (
    <main className="auth-page" style={colors}>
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
