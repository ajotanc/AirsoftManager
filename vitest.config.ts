import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

// Config separada do vite.config.ts para não carregar PWA/Tailwind nos testes unitários.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "jsdom", include: ["src/**/*.test.ts", "functions/**/*.test.js", "netlify/**/*.test.ts", "scripts/**/*.test.mjs"], setupFiles: ["./vitest.setup.ts"] },
});
