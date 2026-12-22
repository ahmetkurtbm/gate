import { GateCard } from "@/components/gate-card";
import { authConfig } from "@/lib/config";

export const metadata = { title: "Çıkış yapıldı" };
export const dynamic = "force-dynamic";

export default function SignedOutPage() {
  return (
    <GateCard title="Çıkış yapıldı" description="Bu sitedeki oturumun kapandı.">
      <div className="form">
        { }
        <a className="btn btn-primary btn-full" href="/gate/login">Yeniden giriş yap</a>
        {authConfig.url && <a className="btn btn-neutral btn-full" href={`${authConfig.url}/account`}>Ortak hesabını yönet</a>}
      </div>
    </GateCard>
  );
}
