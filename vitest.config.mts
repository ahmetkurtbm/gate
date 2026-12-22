import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    env: {
      GATE_URL: "https://gate.test",
      AUTH_URL: "https://auth.test",
      AUTH_CLIENT_ID: "test-client",
      AUTH_CLIENT_SECRET: "test-client-secret",
      SESSION_SECRET: "test-only-session-secret-not-used-anywhere",
      SIGNING_SECRET: "test-only-signing-secret-not-used-anywhere",
      WEB_URL: "https://web.test",
      API_URL: "https://api.test",
    },
  },
});
