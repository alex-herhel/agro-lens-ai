import type { FastifyInstance } from "fastify";
import { measureField } from "../../shared/geo-math.js";
import { runAgent } from "../agent/loop.js";
import { createAnthropicProvider, Secret } from "../llm/anthropic.js";
import { isSameOrigin } from "./security.js";
import {
  ANALYSIS_ORDER,
  ANALYZE_BODY_LIMIT,
  ANTHROPIC_KEY_PATTERN,
  CHAT_BODY_LIMIT,
} from "../../constants.js";
import {
  AnalyzeRequestBodySchema,
  ChatRequestBodySchema,
} from "../../schemas.js";
import type { LLMProvider, ServerEvent, ToolClient } from "../../types.js";

export function apiRoutes(
  tools: ToolClient,
  createProvider: (key: Secret) => LLMProvider = createAnthropicProvider,
) {
  return async (app: FastifyInstance) => {
    app.post(
      "/chat",
      {
        bodyLimit: CHAT_BODY_LIMIT,
      },
      async (request, reply) => {
        if (!isSameOrigin(request)) {
          return reply.code(403).send({ error: "forbidden" });
        }

        const body = ChatRequestBodySchema.safeParse(request.body);

        if (!body.success) {
          return reply.code(400).send({ error: "bad_request" });
        }

        const rawKey = request.headers["x-llm-key"];
        let key: Secret | null = null;

        if (rawKey !== undefined) {
          if (
            typeof rawKey !== "string" ||
            !ANTHROPIC_KEY_PATTERN.test(rawKey)
          ) {
            return reply.code(400).send({ error: "invalid_key_format" });
          }
          key = new Secret(rawKey);
        }

        reply.hijack();
        const response = reply.raw;

        response.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "x-accel-buffering": "no",
          connection: "keep-alive",
        });

        const emit = (event: ServerEvent) => {
          if (!response.writableEnded) {
            response.write(`data: ${JSON.stringify(event)}\n\n`);
          }
        };

        if (!key) {
          emit({
            type: "error",
            code: "key_required",
            message:
              'Questions need your own Anthropic API key. Without a key, use "Analyze without AI".',
          });
          response.end();
          return;
        }

        const controller = new AbortController();

        response.on("close", () => {
          if (!response.writableFinished) {
            controller.abort();
          }
        });

        const started = Date.now();

        try {
          const statistics = await runAgent({
            provider: createProvider(key),
            tools,
            message: body.data.message,
            history: body.data.history,
            selection: body.data.selection,
            emit,
            signal: controller.signal,
          });

          request.log.info(
            {
              chat: {
                provider: "byok",
                ...statistics,
                ms: Date.now() - started,
              },
            },
            "chat finished",
          );
        } catch (error) {
          request.log.error(
            { errorName: (error as Error)?.name },
            "chat failed",
          );
          emit({
            type: "error",
            code: "internal",
            message: "Something went wrong.",
          });
        } finally {
          key = null;
          response.end();
        }
      },
    );

    app.post(
      "/analyze",
      {
        bodyLimit: ANALYZE_BODY_LIMIT,
      },
      async (request, reply) => {
        if (!isSameOrigin(request)) {
          return reply.code(403).send({ error: "forbidden" });
        }
        const body = AnalyzeRequestBodySchema.safeParse(request.body);

        if (!body.success) {
          return reply.code(400).send({ error: "bad_request" });
        }

        const { latitude, longitude } = measureField(body.data.selection);

        const results = await Promise.all(
          ANALYSIS_ORDER.map(async (name) => ({
            name,
            ...(await tools.call(name, { latitude, longitude })),
          })),
        );

        return reply.send({ results });
      },
    );
  };
}
