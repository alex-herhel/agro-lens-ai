import { inspect } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { ANTHROPIC_MODEL, MAX_TOKENS } from "../../constants.js";
import type {
  LLMErrorCode,
  LLMEvent,
  LLMProvider,
  LLMSession,
  MessageParam,
  SessionStart,
  StopReason,
  ToolResultForModel,
} from "../../types.js";

function mapError(error: unknown, signal: AbortSignal): LLMErrorCode {
  if (signal.aborted || error instanceof Anthropic.APIUserAbortError) {
    return "aborted";
  }
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return "auth";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "rate_limit";
  }
  if (error instanceof Anthropic.APIError && error.status === 529) {
    return "overloaded";
  }
  return "upstream";
}

function mapStop(reason: string | null | undefined): StopReason {
  if (reason === "tool_use") {
    return "tool_use";
  }
  if (reason === "max_tokens") {
    return "max_tokens";
  }
  if (reason === "refusal") {
    return "refusal";
  }
  return "end";
}

export function createAnthropicProvider(key: Secret): LLMProvider {
  const client = new Anthropic({
    apiKey: key.reveal(),
    authToken: null,
    baseURL: "https://api.anthropic.com",
    maxRetries: 1,
    timeout: 120_000,
    logLevel: "off",
  });

  return {
    start(sessionStart: SessionStart): LLMSession {
      const history = [...sessionStart.history];
      while (history[0]?.role === "assistant") {
        history.shift();
      }
      const messages: MessageParam[] = [
        ...history.map(
          (turn): MessageParam => ({ role: turn.role, content: turn.text }),
        ),
        { role: "user", content: sessionStart.userMessage },
      ];
      const tools: Anthropic.Beta.BetaTool[] = sessionStart.tools.map(
        (tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.inputSchema as Anthropic.Beta.BetaTool.InputSchema,
          eager_input_streaming: true,
        }),
      );
      let pending: Anthropic.Beta.BetaToolResultBlockParam[] | null = null;

      return {
        async *turn(signal): AsyncIterable<LLMEvent> {
          if (pending) {
            messages.push({ role: "user", content: pending });
            pending = null;
          }
          try {
            const stream = client.beta.messages.stream(
              {
                model: ANTHROPIC_MODEL,
                max_tokens: MAX_TOKENS,
                system: sessionStart.system,
                tools,
                messages,
                output_config: { effort: "medium" },
                cache_control: { type: "ephemeral" },
                betas: ["server-side-fallback-2026-07-01"],
                fallbacks: "default",
              },
              { signal },
            );
            for await (const event of stream) {
              if (
                event.type === "content_block_delta" &&
                event.delta.type === "text_delta"
              ) {
                yield { type: "text_delta", text: event.delta.text };
              }
            }
            const message = await stream.finalMessage();
            messages.push({ role: "assistant", content: message.content });
            const stopReason = mapStop(message.stop_reason);
            if (stopReason === "tool_use") {
              for (const block of message.content) {
                if (block.type === "tool_use") {
                  yield {
                    type: "tool_call",
                    id: block.id,
                    name: block.name,
                    args: block.input,
                  };
                }
              }
            }
            yield {
              type: "done",
              stopReason,
              usage: {
                in:
                  message.usage.input_tokens +
                  (message.usage.cache_read_input_tokens ?? 0),
                out: message.usage.output_tokens,
              },
            };
          } catch (error) {
            yield { type: "error", code: mapError(error, signal) };
          }
        },
        addToolResults(results: ToolResultForModel[]) {
          pending = results.map((result) => ({
            type: "tool_result",
            tool_use_id: result.callId,
            content: result.content,
            ...(result.isError ? { is_error: true } : {}),
          }));
        },
      };
    },
  };
}

export class Secret {
  readonly #value: string;
  constructor(value: string) {
    this.#value = value;
  }
  reveal(): string {
    return this.#value;
  }
  toString() {
    return "[redacted]";
  }
  toJSON() {
    return "[redacted]";
  }
  [inspect.custom]() {
    return "Secret([redacted])";
  }
}
