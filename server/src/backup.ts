import { mkdir, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { databasePath, databaseUrl } from "./config.ts";

const url = databaseUrl();
if (process.env.DATABASE_URL && (!url.startsWith("file:") || url.includes("?"))) {
  throw new Error("Backups require a local file: database URL without query parameters.");
}
const source = process.env.DATABASE_URL ? resolve(url.slice(5)) : databasePath();
const destinationArg = process.argv[2];
if (!destinationArg) throw new Error("Provide a destination file: npm run backup -- path/to/backup.db");
const destination = resolve(destinationArg);
await stat(source);
await mkdir(dirname(destination), { recursive: true });
try {
  await stat(destination);
  throw new Error("Backup destination already exists.");
} catch (error) {
  if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "ENOENT") throw error;
}
const db = new DatabaseSync(source, { readOnly: true });
try {
  await backup(db, destination);
  console.log(`SQLite backup created: ${destination}`);
} finally {
  db.close();
}
