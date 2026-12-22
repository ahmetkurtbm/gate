import { LogOut } from "lucide-react";
import { Button } from "@/components/ui";

export function SignOutButton({ full = false }: { full?: boolean }) {
  return <form action="/gate/logout" method="post"><Button type="submit" full={full}><LogOut size={16} />Çıkış yap</Button></form>;
}
