import { readFileSync } from "node:fs";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.toml" },
      miniflare: {
        bindings: {
          ENVIRONMENT: "test",
          TURNSTILE_BYPASS: "true",
          TOKEN_SECRET: "test-token-secret",
          IP_SALT: "test-ip-salt",
          MIGRATIONS: await readD1Migrations("./migrations"),
          SEED_SQL: readFileSync("./scripts/seed.sql", "utf8"),
        },
      },
    })),
  ],
});
