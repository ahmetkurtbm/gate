import { GateCard } from "@/components/gate-card";
import { SignOutButton } from "@/components/sign-out-button";
import { currentUser } from "@/lib/current-user";

export const metadata = { title: "Yetkin yok" };

export default async function DeniedPage() {
  const user = await currentUser();
  return (
    <GateCard
      title="Bu sayfaya yetkin yok"
      description={user ? `${user.email} hesabıyla giriş yaptın. Bu sayfayı yalnızca yöneticiler açabilir.` : "Bu sayfayı yalnızca yöneticiler açabilir."}
    >
      <div className="form">
        {/* Hedef başka bir proje olabilir: tam sayfa geçişi gerekir. */}
        { }
        <a className="btn btn-primary btn-full" href="/">Ana sayfaya dön</a>
        {user && <SignOutButton full />}
      </div>
    </GateCard>
  );
}
