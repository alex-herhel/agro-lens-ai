import type Anthropic from "@anthropic-ai/sdk";
import type { FastifyServerOptions } from "fastify";
import type { LngLatBounds } from "maplibre-gl";
import type { z } from "zod";
import type { MONTHS, REGIONS, SOIL_PROPERTIES } from "./constants.js";
import type * as schemas from "./schemas.js";
import type { createSafeFetch } from "./server/data/safe-fetch.js";
import type { Secret } from "./server/llm/anthropic.js";

export type Coordinate = readonly [number, number];

export type Geometry = z.infer<typeof schemas.GeometrySchema>;

export type ChartSpec = z.infer<typeof schemas.ChartSpecSchema>;
export type ToolName = z.infer<typeof schemas.ToolNameSchema>;

export type TextTurn = z.infer<typeof schemas.TextTurnSchema>;
export interface ToolResult {
  summary: string;
  charts: ChartSpec[];
}

export type LLMErrorCode =
  | "auth"
  | "rate_limit"
  | "overloaded"
  | "refusal"
  | "upstream"
  | "aborted";

export type StopReason = "end" | "tool_use" | "max_tokens" | "refusal";

export type LLMEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_call"; id: string; name: string; args: unknown }
  | {
      type: "done";
      stopReason: StopReason;
      usage?: { in: number; out: number };
    }
  | { type: "error"; code: LLMErrorCode };

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ToolResultForModel {
  callId: string;
  content: string;
  isError?: boolean;
}

export interface LLMSession {
  turn(signal: AbortSignal): AsyncIterable<LLMEvent>;
  addToolResults(results: ToolResultForModel[]): void;
}

export interface SessionStart {
  system: string;
  history: TextTurn[];
  userMessage: string;
  tools: ToolDefinition[];
}

export interface LLMProvider {
  start(sessionStart: SessionStart): LLMSession;
}

export type AnalyzeResult = z.infer<typeof schemas.AnalyzeResultSchema>;
export type ServerEvent = z.infer<typeof schemas.ServerEventSchema>;

export type RegionId = (typeof REGIONS)[number]["id"];

export type Config = Readonly<z.infer<typeof schemas.EnvSchema>>;

export interface BuildOptions {
  fetchImpl?: typeof fetch;
  createProvider?: (key: Secret) => LLMProvider;
  logStream?: { write(message: string): void };
}

export type LoggerOptions = Exclude<
  FastifyServerOptions["logger"],
  boolean | undefined
>;

export interface AgentRun {
  provider: LLMProvider;
  tools: ToolClient;
  message: string;
  history: TextTurn[];
  selection: Geometry | null;
  emit: (event: ServerEvent) => void;
  signal: AbortSignal;
}

export interface AgentStatistics {
  outcome: "done" | "error" | "aborted" | "limit";
  modelTurns: number;
  toolCalls: number;
  usage: { in: number; out: number };
}

export interface ToolCallOutcome {
  summary: string;
  charts: ChartSpec[];
  isError: boolean;
}

export interface ToolClient {
  definitions: ToolDefinition[];
  call(name: ToolName, args: unknown): Promise<ToolCallOutcome>;
  close(): Promise<void>;
}

export interface TtlCache {
  get<T>(key: string): T | undefined;
  set(key: string, value: unknown, ttlSeconds: number): void;
}

export type ArchiveResponse = z.infer<typeof schemas.ArchiveResponseSchema>;

export type UpstreamErrorCode =
  | "blocked"
  | "timeout"
  | "http"
  | "too_large"
  | "invalid"
  | "network"
  | "rate_limited";

export interface SafeFetchOptions<T> {
  schema: z.ZodType<T>;
  ttlSeconds: number;
  timeoutMs?: number;
  maxBytes?: number;
}

export type SafeFetch = ReturnType<typeof createSafeFetch>;

export type SoilProperty = (typeof SOIL_PROPERTIES)[number];

export type Topsoil = Record<SoilProperty, number | null>;

export interface MonthlyClimate {
  month: (typeof MONTHS)[number];
  precip: number;
  et0: number;
  tmean: number;
}

export interface AgroClimate {
  years: number;
  southern: boolean;
  meanTemperature: number;
  precip: number;
  et0: number;
  waterBalance: number;
  gdd0: number;
  gdd5: number;
  gdd10: number;
  hotDays: number;
  severeFrostDays: number;
  frostFreeDays: number | null;
  lastSpringFrostDayOfYear: number | null;
  firstAutumnFrostDayOfYear: number | null;
  monthly: MonthlyClimate[];
}

export type TrapezoidRange = readonly [number, number, number, number];

export interface CropProfile {
  id: string;
  name: string;
  gdd: { base: 0 | 5 | 10; range: TrapezoidRange };
  frostFreeDays?: TrapezoidRange;
  severeFrostDays?: TrapezoidRange;
  hotDays: TrapezoidRange;
  water: { months: readonly number[]; range: TrapezoidRange };
  ph: TrapezoidRange;
  clay: TrapezoidRange;
  sand: TrapezoidRange;
  soc: TrapezoidRange;
}

export interface SuitabilityInputs {
  climate: AgroClimate | null;
  soil: Topsoil | null;
}

export interface FactorResult {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  score: number | null;
}

export interface CropResult {
  crop: CropProfile;
  score: number | null;
  suitabilityClass:
    | "S1 highly suitable"
    | "S2 moderately suitable"
    | "S3 marginally suitable"
    | "N not suitable"
    | "unknown";
  factors: FactorResult[];
  limiting: FactorResult[];
  scoredFactorCount: number;
}

export type MessageParam = Anthropic.Beta.BetaMessageParam;

export interface ToolDependencies {
  safeFetch: SafeFetch;
  now?: () => Date;
}

export interface AgroTool<S extends z.ZodRawShape = z.ZodRawShape> {
  name: ToolName;
  title: string;
  description: string;
  inputShape: S;
  run(
    input: z.infer<z.ZodObject<S>>,
    dependencies: ToolDependencies,
  ): Promise<ToolResult>;
}

export interface ChatParams {
  message: string;
  history: TextTurn[];
  selection: Geometry | null;
  apiKey: string | null;
  signal: AbortSignal;
  onEvent: (event: ServerEvent) => void;
}

export type ToolStatus = "running" | "done" | "error";

export type ChatPart =
  | { kind: "text"; text: string }
  | {
      kind: "tool";
      callId: string;
      name: string;
      status: ToolStatus;
      summary?: string;
      charts: ChartSpec[];
    };

export type ChatItem =
  | { id: number; role: "user"; text: string }
  | {
      id: number;
      role: "assistant";
      source: "ai" | "analysis";
      parts: ChatPart[];
      pending: boolean;
      error?: string;
    };

export interface ChatPanelProps {
  selection: Geometry | null;
}

export interface KeyPanelProps {
  hasKey: boolean;
  onSetKey: (key: string) => void;
  onForget: () => void;
}

export interface SafeTextProps {
  text: string;
}

export interface ChartViewProps {
  spec: ChartSpec;
}

export type Basemap = "map" | "satellite";

export interface MapViewProps {
  regionId: RegionId;
  basemap: Basemap;
  isDrawing: boolean;
  clearSignal: number;
  onGeometry: (geometry: Geometry | null) => void;
}

export type Ring = GeoJSON.Position[];

export interface RegionShape {
  polygons: Ring[][];
  bounds: LngLatBounds;
}

export interface RegionSelectProps {
  value: RegionId;
  onChange: (id: RegionId) => void;
}
