import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Tests run server code directly; use the package's own no-op build (its react-server export).
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    setupFiles: ["dotenv/config", "./tests/local-db-guard.ts"],
    // Integration tests share one real database; run files one at a time.
    fileParallelism: false,
  },
});
