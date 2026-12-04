import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  retries: 1, // o Appwrite de desenvolvimento limita requisições por minuto (429): uma nova tentativa evita falha por oscilação
  timeout: 60000, // os fluxos de CRUD falam com o Appwrite cloud e podem demorar
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: { baseURL: "http://localhost:5199" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /permissions.*\.spec\.ts/ },
    // permissões: chamam a função muitas vezes e o Appwrite limita as requisições por minuto (429); rodam depois dos demais, para não competir
    { name: "permissions", use: { ...devices["Desktop Chrome"] }, testMatch: /permissions.*\.spec\.ts/, dependencies: ["chromium"], workers: 1 },
  ],
  webServer: {
    command: "pnpm dev --port 5199 --strictPort",
    url: "http://localhost:5199",
    reuseExistingServer: false,
  },
});
