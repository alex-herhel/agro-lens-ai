import {
  AnalyzeResponseSchema,
  ErrorBodySchema,
  ServerEventSchema,
} from "../../schemas.js";
import {
  AREA_LIMIT_ERROR_TEXT,
  FIELD_TOO_LARGE_ERROR_TEXT,
  INVALID_KEY_FORMAT_ERROR_TEXT,
  INVALID_SERVER_RESPONSE_ERROR_TEXT,
  SERVER_UNREACHABLE_ERROR_TEXT,
  TOO_MANY_REQUESTS_ERROR_TEXT,
} from "../../constants.js";
import type { AnalyzeResult, ChatParams, Geometry } from "../../types.js";

class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

export async function streamChat({
  message,
  history,
  selection,
  apiKey,
  signal,
  onEvent,
}: ChatParams) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(apiKey ? { "x-llm-key": apiKey } : {}),
    },
    body: JSON.stringify({ message, history, selection }),
    signal,
    credentials: "same-origin",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.body) {
    throw new ApiError(await readErrorCode(response), response.status);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let result = await reader.read();
  while (!result.done) {
    buffer += result.value;
    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex >= 0) {
      const chunk = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      if (chunk.startsWith("data: ")) {
        onEvent(parseServerEvent(chunk.slice(6), response.status));
      }
      separatorIndex = buffer.indexOf("\n\n");
    }
    result = await reader.read();
  }
}

async function readErrorCode(response: Response): Promise<string> {
  const fallbackCode = `http_${response.status}`;
  if (!response.headers.get("content-type")?.includes("application/json")) {
    return fallbackCode;
  }
  const body = ErrorBodySchema.safeParse(await response.json());
  return body.success ? body.data.error : fallbackCode;
}

function parseServerEvent(data: string, status: number) {
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    throw new ApiError("invalid_event", status);
  }
  const parsed = ServerEventSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError("invalid_event", status);
  }
  return parsed.data;
}

export async function analyzeSelection(
  selection: Geometry,
): Promise<AnalyzeResult[]> {
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ selection }),
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new ApiError(`http_${response.status}`, response.status);
  }
  return AnalyzeResponseSchema.parse(await response.json()).results;
}

export function friendlyHttpError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "invalid_event") {
      return INVALID_SERVER_RESPONSE_ERROR_TEXT;
    }
    if (error.code === "invalid_key_format") {
      return INVALID_KEY_FORMAT_ERROR_TEXT;
    }
    if (error.status === 429) {
      return TOO_MANY_REQUESTS_ERROR_TEXT;
    }
    if (error.code === "bad_request") {
      return FIELD_TOO_LARGE_ERROR_TEXT;
    }
    if (error.status === 400) {
      return AREA_LIMIT_ERROR_TEXT;
    }
  }
  return SERVER_UNREACHABLE_ERROR_TEXT;
}
