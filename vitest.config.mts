import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    setupFiles: ["dotenv/config"],
    // Integration tests share one real database; run files one at a time.
    fileParallelism: false,
  },
});
