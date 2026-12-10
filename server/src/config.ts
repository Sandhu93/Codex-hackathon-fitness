import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const serverDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function databasePath(): string {
  return resolve(serverDirectory, "data", "acl-rehab.db");
}

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? `file:${databasePath().replaceAll("\\", "/")}`;
}

export function mustUseSecureCookies(): boolean {
  return process.env.NODE_ENV === "production";
}
