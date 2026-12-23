import { GateCard } from "@/components/gate-card";

export const metadata = { title: "Site şu an kapalı" };

export default function ClosedPage() {
  return <GateCard title="Site şu an kapalı" description="Site geçici olarak kapalı. Daha sonra yeniden dene." />;
}
