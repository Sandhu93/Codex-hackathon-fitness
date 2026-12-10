import { buildApp } from "./app.ts";
import { mustUseSecureCookies } from "./config.ts";
import { createDomainCrypto } from "./crypto.ts";
import { openDatabase } from "./db.ts";

const port = Number(process.env.PORT ?? 4317);
if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("PORT must be a valid TCP port.");

const crypto = await createDomainCrypto();
const db = openDatabase();
const app = await buildApp({
  db,
  crypto,
  secureCookies: mustUseSecureCookies(),
  webOrigin: process.env.WEB_ORIGIN,
  logger: true,
});
app.addHook("onClose", async () => { await db.$disconnect(); });
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    void app.close().catch(() => { process.exitCode = 1; });
  });
}

try {
  await db.$connect();
  await app.listen({ host: "127.0.0.1", port });
} catch (error) {
  await app.close();
  throw error;
}
