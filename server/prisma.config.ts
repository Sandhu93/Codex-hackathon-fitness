import { defineConfig } from "prisma/config";
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { databasePath, databaseUrl } from "./src/config.ts";

const envPath = fileURLToPath(new URL(".env", import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);
if (!process.env.DATABASE_URL) mkdirSync(dirname(databasePath()), { recursive: true });

export default defineConfig({
  schema: "prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: databaseUrl() },
});
