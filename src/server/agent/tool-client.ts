import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildMcpServer } from "../mcp/server.js";
import { MAX_SUMMARY_CHARS } from "../../constants.js";
import { StructuredContentSchema } from "../../schemas.js";
import type { ToolClient, ToolDependencies } from "../../types.js";

export async function connectToolClient(
  dependencies: ToolDependencies,
): Promise<ToolClient> {
  const server = buildMcpServer(dependencies);
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "agrolens-agent", version: "0.1.0" });
  await client.connect(clientTransport);

  const { tools } = await client.listTools();
  const definitions = tools.map((tool) => ({
    name: tool.name,
    description: tool.description ?? "",
    inputSchema: tool.inputSchema as Record<string, unknown>,
  }));

  return {
    definitions,
    async call(name, args) {
      try {
        const result = await client.callTool({
          name,
          arguments: (args ?? {}) as Record<string, unknown>,
        });
        const text = (Array.isArray(result.content) ? result.content : [])
          .filter(
            (block): block is { type: "text"; text: string } =>
              block?.type === "text" && typeof block.text === "string",
          )
          .map((block) => block.text)
          .join("\n")
          .slice(0, MAX_SUMMARY_CHARS);
        const structured = StructuredContentSchema.safeParse(
          result.structuredContent ?? {},
        );
        return {
          summary: text || "(no output)",
          charts: structured.success ? structured.data.charts : [],
          isError: result.isError === true,
        };
      } catch {
        return {
          summary: `${name} failed: invalid arguments or internal error.`,
          charts: [],
          isError: true,
        };
      }
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}
