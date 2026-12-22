import Link from "next/link";
import { GateCard } from "@/components/gate-card";
import { SignOutButton } from "@/components/sign-out-button";
import { currentUser } from "@/lib/current-user";

export const metadata = { title: "Kapı açık" };

/** WEB_URL boşken gösterilir. */
export default async function NotConnectedPage() {
  const user = await currentUser();
  return (
    <GateCard title="Kapı açık" description="Buraya henüz bir site bağlanmadı. web projesi bağlanınca bu adreste o açılacak.">
      {user && (
        <div className="form">
          <p className="notice notice-green">{user.name} olarak giriş yaptın ({user.email}).</p>
          {user.role === "admin" && <Link className="btn btn-primary btn-full" href="/gate">Kapı kurallarını gör</Link>}
          <SignOutButton full />
        </div>
      )}
    </GateCard>
  );
}
