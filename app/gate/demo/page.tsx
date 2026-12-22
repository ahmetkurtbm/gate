import { notFound } from "next/navigation";
import { GateCard } from "@/components/gate-card";
import { Button } from "@/components/ui";
import { isDemoMode } from "@/lib/config";
import { safeNext } from "@/lib/oidc";

export const metadata = { title: "Demo girişi" };
export const dynamic = "force-dynamic";

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  if (!isDemoMode()) notFound();
  const { next } = await searchParams;

  return (
    <GateCard title="Demo girişi" description="Auth bağlı değil. Kapının iki rolde nasıl davrandığını buradan deneyebilirsin.">
      <form action="/gate/demo/start" method="post" className="form">
        <input type="hidden" name="next" value={safeNext(typeof next === "string" ? next : null)} />
        <Button variant="primary" full type="submit" name="role" value="user">Kullanıcı olarak gir</Button>
        <Button full type="submit" name="role" value="admin">Yönetici olarak gir</Button>
      </form>
    </GateCard>
  );
}
