import type { SpanProcessor } from "@opentelemetry/sdk-trace-base";
import { registerOTel } from "@vercel/otel";

/** Her isteğin ölçümünü Grafana'ya gönderir; monitor oradan okur. OTEL_ ayarları yoksa hiçbir şey gitmez. */
export function register() {
  registerOTel({ serviceName: "gate", spanProcessors: [withoutQuery, "auto"] });
}

/** Adresin "?" sonrasında giriş kodu gibi gizli bilgi olabilir; gönderilmeden önce silinir. */
const withoutQuery: SpanProcessor = {
  onStart() {},
  onEnd(span) {
    const clean = (text: string) => text.replace(/\?\S*/g, "");
    Object.assign(span, { name: clean(span.name) });
    for (const [key, value] of Object.entries(span.attributes)) if (typeof value === "string") span.attributes[key] = clean(value);
  },
  async forceFlush() {},
  async shutdown() {},
};
