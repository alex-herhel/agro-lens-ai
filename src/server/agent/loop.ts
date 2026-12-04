import { isAllowedTool } from "../mcp/tools.js";
import { buildUserMessage, wrapToolOutput } from "./prompt.js";
import {
  AGENT_LIMITS,
  ERROR_MESSAGES,
  SYSTEM_PROMPT,
} from "../../constants.js";
import type { AgentRun, AgentStatistics, ToolName } from "../../types.js";

export async function runAgent(run: AgentRun): Promise<AgentStatistics> {
  const { provider, tools, emit } = run;
  const statistics: AgentStatistics = {
    outcome: "done",
    modelTurns: 0,
    toolCalls: 0,
    usage: { in: 0, out: 0 },
  };
  const signal = AbortSignal.any([
    run.signal,
    AbortSignal.timeout(AGENT_LIMITS.timeoutMs),
  ]);

  const session = provider.start({
    system: SYSTEM_PROMPT,
    history: run.history,
    userMessage: buildUserMessage(run.message, run.selection),
    tools: tools.definitions,
  });

  while (statistics.modelTurns < AGENT_LIMITS.maxModelTurns) {
    statistics.modelTurns++;
    const calls: { id: string; name: string; args: unknown }[] = [];
    let stopReason: string | undefined;

    for await (const event of session.turn(signal)) {
      if (event.type === "text_delta") {
        emit({ type: "text_delta", text: event.text });
      } else if (event.type === "tool_call") {
        calls.push(event);
      } else if (event.type === "done") {
        stopReason = event.stopReason;
        if (event.usage) {
          statistics.usage.in += event.usage.in;
          statistics.usage.out += event.usage.out;
        }
      } else if (event.type === "error") {
        if (event.code === "aborted" || signal.aborted) {
          statistics.outcome = "aborted";
          return statistics;
        }
        const [code, message] = ERROR_MESSAGES[event.code];
        emit({ type: "error", code, message });
        statistics.outcome = "error";
        return statistics;
      }
    }

    if (stopReason === "refusal") {
      const [code, message] = ERROR_MESSAGES.refusal;
      emit({ type: "error", code, message });
      statistics.outcome = "error";
      return statistics;
    }
    if (stopReason !== "tool_use" || calls.length === 0) {
      emit({ type: "done", usage: statistics.usage });
      return statistics;
    }
    if (statistics.toolCalls + calls.length > AGENT_LIMITS.maxToolCalls) {
      break;
    }
    statistics.toolCalls += calls.length;

    const results = await Promise.all(
      calls.map(async (call) => {
        if (!isAllowedTool(call.name)) {
          return {
            callId: call.id,
            content: `Tool ${call.name} does not exist.`,
            isError: true,
          };
        }
        const name: ToolName = call.name;
        emit({ type: "tool_start", callId: call.id, name });
        const output = await tools.call(name, call.args);
        emit({
          type: "tool_result",
          callId: call.id,
          name,
          summary: output.summary,
          ...(output.charts.length ? { charts: output.charts } : {}),
          ...(output.isError ? { isError: true } : {}),
        });
        return {
          callId: call.id,
          content: wrapToolOutput(name, output.summary),
          isError: output.isError,
        };
      }),
    );
    if (signal.aborted) {
      statistics.outcome = "aborted";
      return statistics;
    }
    session.addToolResults(results);
  }

  emit({
    type: "error",
    code: "limit_reached",
    message: "The assistant reached its step limit for one question.",
  });
  statistics.outcome = "limit";
  return statistics;
}
