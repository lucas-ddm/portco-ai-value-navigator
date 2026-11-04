// Tests de bout en bout : `npm run test:e2e` (build + serveur lancés automatiquement).
// Deux serveurs : mode démo (3200) et mode connexion (3201), chacun sur sa propre
// base de travail jetable. Première fois en local : `npx playwright install chromium`.
import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const tmp = (name: string) => path.join(os.tmpdir(), `navigator-e2e-${name}-${Date.now()}.db`);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: {
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "demo", testMatch: /demo\.spec\.ts/, use: { baseURL: "http://localhost:3200" } },
    { name: "connexion", testMatch: /auth\.spec\.ts/, use: { baseURL: "http://localhost:3201" } },
  ],
  webServer: [
    {
      command: "npx next start -p 3200",
      port: 3200,
      env: { NAVIGATOR_DB_PATH: tmp("demo") },
      reuseExistingServer: false,
    },
    {
      command: "npx next start -p 3201",
      port: 3201,
      env: {
        NAVIGATOR_DB_PATH: tmp("auth"),
        NAVIGATOR_PASSWORD: "commun-e2e",
        NAVIGATOR_PASSWORDS: JSON.stringify({ "Sophie Laurent": "daf-lum-e2e" }),
      },
      reuseExistingServer: false,
    },
  ],
});
