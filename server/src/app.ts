import Fastify from "fastify";
import openApi from "@fastify/swagger";
import type { Database } from "./db.ts";
import type { DomainCrypto } from "./crypto.ts";
import { PublicHttpError } from "./errors.ts";
import { registerCoreRoutes } from "./routes/core.ts";
import { registerPlanRoutes } from "./plans.ts";
import { registerReportRoutes } from "./reports.ts";
import { registerReviewRoutes } from "./routes/review.ts";

interface AppOptions {
  db: Database;
  crypto: DomainCrypto;
  secureCookies?: boolean;
  webOrigin?: string;
  logger?: boolean;
}

export async function buildApp(options: AppOptions) {
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 64 * 1024,
    ajv: {
      customOptions: { coerceTypes: false, removeAdditional: false, useDefaults: false },
    },
  });
  const secureCookies = options.secureCookies ?? false;
  const localViteOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
  const trustedOrigins = new Set(options.webOrigin ? [options.webOrigin] : secureCookies ? [] : localViteOrigins);

  app.addHook("onRequest", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
    const ownOrigin = `${secureCookies ? "https" : "http"}://${request.headers.host ?? ""}`;
    const origin = request.headers.origin;
    if (request.headers["sec-fetch-site"] === "cross-site"
      || (origin && origin !== ownOrigin && !trustedOrigins.has(origin))) {
      return reply.code(403).send({ error: "This request origin is not allowed." });
    }
  });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof PublicHttpError) {
      return reply.code(error.statusCode).send({ error: error.message });
    }
    const failure = error as { validation?: unknown; statusCode?: unknown; code?: unknown };
    if (failure.validation) {
      return reply.code(400).send({ error: "The request did not match the expected format." });
    }
    const statusCode = typeof failure.statusCode === "number" && failure.statusCode >= 400 && failure.statusCode < 500
      ? failure.statusCode
      : 500;
    if (statusCode === 500) request.log.error({ code: failure.code }, "Request failed");
    const message = statusCode === 413 ? "The request is too large."
      : statusCode === 500 ? "The request failed. Try again."
      : "The request could not be accepted.";
    return reply.code(statusCode).send({ error: message });
  });

  await app.register(openApi, {
    openapi: {
      info: { title: "ACL Rehab Software API", version: "0.1.0" },
      components: {
        securitySchemes: {
          clinicSession: { type: "apiKey", in: "cookie", name: "acl_session" },
        },
      },
      security: [{ clinicSession: [] }],
    },
  });
  app.get("/api/v1/health", { schema: { security: [] } }, async () => ({ status: "ok" }));
  app.get("/api/v1/openapi.json", { schema: { hide: true } }, async () => app.swagger());
  await registerCoreRoutes(app, options.db, { secureCookies });
  await registerPlanRoutes(app, options.db, options.crypto);
  await registerReportRoutes(app, options.db, options.crypto);
  await registerReviewRoutes(app, options.db);
  return app;
}
