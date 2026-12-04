import { z } from "zod";
import {
  CROP_IDS,
  MAX_ANALYSIS_AREA_KM2,
  MAX_HISTORY_TURNS,
  MAX_POLYGON_VERTICES,
  MAX_USER_MESSAGE_CHARS,
  TOOL_NAMES,
} from "./constants.js";
import { polygonAreaKm2 } from "./shared/geo-math.js";

const LongitudeSchema = z.number().gte(-180).lte(180);
const LatitudeSchema = z.number().gte(-90).lte(90);
const PositionSchema = z.tuple([LongitudeSchema, LatitudeSchema]);

const LinearRingSchema = z
  .array(PositionSchema)
  .min(4)
  .max(MAX_POLYGON_VERTICES + 1)
  .refine((ring) => {
    const first = ring[0];
    const last = ring[ring.length - 1];
    return !!first && !!last && first[0] === last[0] && first[1] === last[1];
  }, "Ring must be closed");

export const GeometrySchema = z
  .object({
    type: z.literal("Polygon"),
    coordinates: z.tuple([LinearRingSchema]),
  })
  .strict();

export const AnalysisGeometrySchema = GeometrySchema.refine(
  (geometry) =>
    polygonAreaKm2(geometry.coordinates[0]) <= MAX_ANALYSIS_AREA_KM2,
  `Polygon area must be at most ${MAX_ANALYSIS_AREA_KM2} km²`,
);

const ChartIdSchema = z.string().regex(/^[a-z0-9_-]{1,64}$/);

const ChartKeySchema = z.string().regex(/^[A-Za-z0-9_]{1,32}$/);
const LabelSchema = z.string().max(80);

const ChartSeriesSchema = z
  .object({
    key: ChartKeySchema,
    label: LabelSchema,
    unit: z.string().max(16).optional(),
    mark: z.enum(["bar", "line", "area"]).default("line"),
  })
  .strict();

export const ChartSpecSchema = z
  .object({
    id: ChartIdSchema,
    title: z.string().max(120),
    x: z.object({ key: ChartKeySchema, label: LabelSchema }).strict(),
    yUnit: z.string().max(16),
    series: z.array(ChartSeriesSchema).min(1).max(6),
    data: z
      .array(
        z.record(
          ChartKeySchema,
          z.union([z.number(), z.string().max(40), z.null()]),
        ),
      )
      .max(2000),
    source: z.string().max(160).optional(),
  })
  .strict();

export const ToolNameSchema = z.enum(TOOL_NAMES);

export const TextTurnSchema = z
  .object({ role: z.enum(["user", "assistant"]), text: z.string().max(8000) })
  .strict();

export const ChatRequestBodySchema = z
  .object({
    message: z.string().trim().min(1).max(MAX_USER_MESSAGE_CHARS),
    history: z.array(TextTurnSchema).max(MAX_HISTORY_TURNS).default([]),
    selection: AnalysisGeometrySchema.nullable().default(null),
  })
  .strict();

export const AnalyzeRequestBodySchema = z
  .object({ selection: AnalysisGeometrySchema })
  .strict();

export const AnalyzeResultSchema = z.object({
  name: ToolNameSchema,
  summary: z.string().max(4000),
  charts: z.array(ChartSpecSchema).max(4),
  isError: z.boolean(),
});

export const ErrorBodySchema = z.object({ error: z.string() });

export const AnalyzeResponseSchema = z.object({
  results: z.array(AnalyzeResultSchema).max(10),
});

export const ServerEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text_delta"), text: z.string() }).strict(),
  z
    .object({
      type: z.literal("tool_start"),
      callId: z.string(),
      name: ToolNameSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("tool_result"),
      callId: z.string(),
      name: ToolNameSchema,
      summary: z.string(),
      charts: z.array(ChartSpecSchema).max(4).optional(),
      isError: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("done"),
      usage: z.object({ in: z.number(), out: z.number() }).strict().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("error"),
      code: z.enum([
        "llm_auth",
        "llm_rate_limited",
        "llm_refusal",
        "llm_error",
        "limit_reached",
        "key_required",
        "internal",
      ]),
      message: z.string().max(200),
    })
    .strict(),
]);

export const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  PUBLIC_MODE: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).max(10_000).default(60),
});

export const StructuredContentSchema = z.object({
  charts: z.array(ChartSpecSchema).max(4).default([]),
});

const NullableNumberSchema = z.number().finite().nullable();

export const ArchiveResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  elevation: z.number().nullable().optional(),
  daily: z.object({
    time: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(5000),
    temperature_2m_max: z.array(NullableNumberSchema),
    temperature_2m_min: z.array(NullableNumberSchema),
    temperature_2m_mean: z.array(NullableNumberSchema),
    precipitation_sum: z.array(NullableNumberSchema),
    et0_fao_evapotranspiration: z.array(NullableNumberSchema),
  }),
});

export const SoilResponseSchema = z.object({
  type: z.literal("Feature"),
  properties: z.object({
    layers: z
      .array(
        z.object({
          name: z.string(),
          unit_measure: z.object({
            d_factor: z.number().positive(),
            target_units: z.string().max(20),
          }),
          depths: z
            .array(
              z.object({
                label: z.string(),
                values: z.object({ mean: z.number().nullable() }),
              }),
            )
            .max(10),
        }),
      )
      .max(20),
  }),
});

export const LocationInputShape = {
  latitude: z
    .number()
    .min(-90)
    .max(90)
    .describe("Latitude in decimal degrees (WGS84)"),
  longitude: z
    .number()
    .min(-180)
    .max(180)
    .describe("Longitude in decimal degrees (WGS84)"),
};

export const SuitabilityInputShape = {
  ...LocationInputShape,
  crop: z
    .enum(CROP_IDS)
    .optional()
    .describe("Crop to evaluate. Omit to rank all supported crops."),
};
