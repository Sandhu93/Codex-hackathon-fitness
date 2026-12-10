import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client.ts";
import { databasePath, databaseUrl } from "./config.ts";

export function openDatabase(url = databaseUrl()) {
  if (url === databaseUrl() && !process.env.DATABASE_URL) {
    mkdirSync(dirname(databasePath()), { recursive: true });
  }
  const adapter = new PrismaBetterSqlite3({ url });
  return new PrismaClient({ adapter });
}

export type Database = ReturnType<typeof openDatabase>;
