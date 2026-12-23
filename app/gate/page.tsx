import { redirect } from "next/navigation";
import { DoorOpen } from "lucide-react";
import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { Badge, Card, PageHead } from "@/components/ui";
import { authConfig, isDemoMode, targets } from "@/lib/config";
import { currentUser } from "@/lib/current-user";
import { getSite } from "@/lib/site";
import { RULES, type Access } from "@/lib/rules";

export const metadata = { title: "Kapı" };

const accessLabels: Record<Access, string> = { public: "Herkese açık", user: "Giriş gerekli", admin: "Yalnızca yönetici" };

export default async function GatePage() {
  const user = await currentUser();
  if (user?.role !== "admin") redirect("/gate/denied");

  const site = await getSite();
  const connections = [
    { name: "auth", purpose: "Giriş yapan kişiyi tanır", url: authConfig.url },
    { name: "web", purpose: "Ziyaretçinin gördüğü site", url: targets.web },
    { name: "api", purpose: "Veri ve işlemler", url: targets.api },
  ];

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <nav className="nav" aria-label="Ana menü">
          <a href="/gate" aria-current="page"><DoorOpen size={18} />Kapı</a>
        </nav>
        <div className="sidebar-user">
          <div><strong>{user.name}</strong><small>{user.email}</small></div>
          <SignOutButton />
        </div>
      </aside>
      <main className="content">
        <PageHead title="Kapı">Siteye gelen her istek önce buradan geçer.</PageHead>
        <div className="stack">
          <Card title="Bağlı projeler" description={isDemoMode() ? "Demo modunda hiçbir projeye istek gitmez." : undefined}>
            <ul className="rows">
              {connections.map(({ name, purpose, url }) => (
                <li className="row" key={name}>
                  <div className="row-main"><strong>{name}</strong><small>{url ?? purpose}</small></div>
                  <Badge tone={url ? "green" : undefined}>{url ? "Tanımlı" : "Henüz yok"}</Badge>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Girişsiz açılan sayfalar" description="auth'taki Siteler sayfasından değiştirilir.">
            <p><code>{site?.publicPaths.join("  ") || "Yok, her sayfa giriş ister."}</code></p>
          </Card>
          <Card title="Kurallar" description="Adrese en uzun eşleşen kural uygulanır. Değiştirmek için lib/rules.ts dosyasını düzenle.">
            <ul className="rows">
              {RULES.map(({ path, access, target }) => (
                <li className="row" key={path}>
                  <div className="row-main"><strong><code>{path}</code></strong><small>{target} projesine gider</small></div>
                  <Badge tone={access === "admin" ? "red" : access === "public" ? "green" : undefined}>{accessLabels[access]}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </main>
    </div>
  );
}
