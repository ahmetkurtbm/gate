import { missingSettings } from "@/lib/config";

export const dynamic = "force-dynamic";

/** monitor projesi buradan bakar. */
export function GET() {
  const ready = missingSettings().length === 0;
  return Response.json({ status: ready ? "ok" : "not-configured" }, { status: ready ? 200 : 503, headers: { "cache-control": "no-store" } });
}
