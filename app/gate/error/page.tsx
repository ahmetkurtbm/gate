import { GateCard } from "@/components/gate-card";

export const metadata = { title: "Giriş tamamlanamadı" };

const reasons: Record<string, string> = {
  auth: "Giriş sunucusuna ulaşılamıyor. Birkaç dakika sonra yeniden dene.",
  cancelled: "Erişim izni vermediğin için giriş yapılmadı.",
  expired: "Giriş çok uzun sürdü ya da çerezler kapalı. Yeniden dene.",
  failed: "Giriş bilgisi doğrulanamadı. Yeniden dene.",
};

export default async function ErrorPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const { reason } = await searchParams;
  const description = (typeof reason === "string" && Object.hasOwn(reasons, reason) && reasons[reason]) || reasons.failed;
  return (
    <GateCard title="Giriş tamamlanamadı" description={description}>
      { }
      <a className="btn btn-primary btn-full" href="/gate/login">Yeniden dene</a>
    </GateCard>
  );
}
