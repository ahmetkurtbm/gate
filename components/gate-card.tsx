import type { ReactNode } from "react";
import { Brand } from "@/components/brand";

/** Gate'in tek kutulu sayfaları: demo girişi, hata, yetki yok, çıkış. */
export function GateCard({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Brand />
        <header>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        {children}
      </section>
    </main>
  );
}
