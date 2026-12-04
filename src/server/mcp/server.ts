import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { UpstreamError } from "../data/safe-fetch.js";
import { TOOLS } from "./tools.js";
import { MCP_INSTRUCTIONS } from "../../constants.js";
import type { ToolDependencies } from "../../types.js";

export function buildMcpServer(dependencies: ToolDependencies): McpServer {
  const server = new McpServer(
    { name: "agrolens", version: "0.1.0" },
    { instructions: MCP_INSTRUCTIONS },
  );

  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputShape,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      async (args: unknown) => {
        try {
          const result = await tool.run(args as never, dependencies);
          return {
            content: [{ type: "text" as const, text: result.summary }],
            structuredContent: { charts: result.charts },
          };
        } catch (error) {
          const reason =
            error instanceof UpstreamError
              ? error.code === "rate_limited"
                ? "the public data service is busy (request limit); try again in a minute"
                : "the public data service is temporarily unavailable or overloaded; try again later"
              : "internal error";
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: `${tool.title}: no data, ${reason}.`,
              },
            ],
          };
        }
      },
    );
  }
  return server;
}
