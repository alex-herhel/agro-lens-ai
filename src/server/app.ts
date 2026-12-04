import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { registerSecurity } from "./http/security.js";
import { apiRoutes } from "./http/api.js";
import { createCache, createSafeFetch } from "./data/safe-fetch.js";
import { connectToolClient } from "./agent/tool-client.js";
import { BODY_LIMIT_BYTES } from "../constants.js";
import type { BuildOptions, Config, LoggerOptions } from "../types.js";

const WEB_DIST = fileURLToPath(new URL("../../dist/web", import.meta.url));

const stripQuery = (url: string | undefined) => (url ?? "").split("?")[0];

export function loggerOptions(level: string): LoggerOptions {
  return {
    level,
    base: null,
    redact: {
      paths: [
        "req.headers",
        "headers",
        "*.apiKey",
        "*.api_key",
        "*.authorization",
        '*["x-llm-key"]',
        "apiKey",
      ],
      censor: "[redacted]",
    },
    serializers: {
      req: (request: { id?: string; method?: string; url?: string }) => ({
        id: request.id,
        method: request.method,
        url: stripQuery(request.url),
      }),
      res: (response: { statusCode?: number }) => ({
        statusCode: response.statusCode,
      }),
    },
  };
}

export async function buildApp(config: Config, options: BuildOptions = {}) {
  const app = Fastify({
    logger: {
      ...loggerOptions(config.LOG_LEVEL),
      ...(options.logStream ? { stream: options.logStream } : {}),
    },
    bodyLimit: BODY_LIMIT_BYTES,
    trustProxy: false,
    requestIdHeader: false,
    genReqId: () => randomUUID(),
  });

  await registerSecurity(app, config);
  const tools = await connectToolClient({
    safeFetch: createSafeFetch(createCache(), options.fetchImpl),
  });
  app.addHook("onClose", async () => {
    await tools.close();
  });

  await app.register(apiRoutes(tools, options.createProvider), {
    prefix: "/api",
  });

  const serveWeb = config.NODE_ENV === "production" && existsSync(WEB_DIST);
  if (serveWeb) {
    await app.register(fastifyStatic, {
      root: WEB_DIST,
      index: "index.html",
      wildcard: false,
      dotfiles: "deny",
    });
  }

  app.setNotFoundHandler((request, reply) => {
    const path = request.url.split("?")[0] ?? "";
    if (
      serveWeb &&
      request.method === "GET" &&
      !path.startsWith("/api/") &&
      !/\.[a-z0-9]+$/i.test(path)
    ) {
      return reply.sendFile("index.html");
    }
    return reply.code(404).send({ error: "not_found" });
  });

  app.setErrorHandler(
    (error: { statusCode?: number; code?: string }, request, reply) => {
      const status =
        error.statusCode && error.statusCode >= 400 && error.statusCode < 600
          ? error.statusCode
          : 500;
      if (status >= 500) {
        request.log.error({ err: error }, "request failed");
      }
      const code =
        status === 429
          ? "rate_limited"
          : status === 413
            ? "payload_too_large"
            : status < 500
              ? "bad_request"
              : "internal";
      return reply.code(status).send({ error: code });
    },
  );

  return app;
}
