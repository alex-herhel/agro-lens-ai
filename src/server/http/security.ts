import type { FastifyInstance, FastifyRequest } from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { CSP_DIRECTIVES } from "../../constants.js";
import type { Config } from "../../types.js";

export async function registerSecurity(app: FastifyInstance, config: Config) {
  await app.register(helmet, {
    contentSecurityPolicy: { useDefaults: false, directives: CSP_DIRECTIVES },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "no-referrer" },
    hsts: config.NODE_ENV === "production" && config.HOST !== "127.0.0.1",
  });

  app.addHook("onSend", async (_request, reply) => {
    reply.header(
      "Permissions-Policy",
      "geolocation=(), camera=(), microphone=(), interest-cohort=()",
    );
  });

  await app.register(rateLimit, {
    global: true,
    max: config.RATE_LIMIT_PER_MIN,
    timeWindow: "1 minute",
  });
}

export function isSameOrigin(request: FastifyRequest): boolean {
  const site = request.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") {
    return false;
  }
  const origin = request.headers.origin;
  if (origin) {
    const host = request.headers.host;
    return (
      !!host && (origin === `http://${host}` || origin === `https://${host}`)
    );
  }
  return true;
}
