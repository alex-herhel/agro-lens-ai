import { createHash } from "node:crypto";
import type { z } from "zod";
import {
  ALLOWED_HOSTS,
  DEFAULT_MAX_BYTES,
  DEFAULT_TIMEOUT_MS,
  MAX_CACHE_ENTRIES,
  USER_AGENT,
} from "../../constants.js";
import type {
  TtlCache,
  SafeFetchOptions,
  UpstreamErrorCode,
} from "../../types.js";

function cacheKey(parts: string): string {
  return createHash("sha256").update(parts).digest("hex");
}

export function createCache(): TtlCache {
  const entries = new Map<string, { value: unknown; expiresAt: number }>();

  return {
    get<T>(key: string) {
      const entry = entries.get(key);
      if (!entry) {
        return undefined;
      }
      if (entry.expiresAt <= Date.now()) {
        entries.delete(key);
        return undefined;
      }
      return entry.value as T;
    },
    set(key, value, ttlSeconds) {
      entries.delete(key);
      entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
      if (entries.size > MAX_CACHE_ENTRIES) {
        entries.delete(entries.keys().next().value!);
      }
    },
  };
}

export class UpstreamError extends Error {
  constructor(
    readonly code: UpstreamErrorCode,
    readonly host: string,
  ) {
    super(`upstream ${code} (${host})`);
  }
}

export function assertAllowedUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UpstreamError("blocked", "invalid-url");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !ALLOWED_HOSTS.has(url.hostname)
  ) {
    throw new UpstreamError("blocked", url.hostname || "unknown");
  }
  return url;
}

async function readCapped(
  response: Response,
  maxBytes: number,
  host: string,
): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > maxBytes) {
    throw new UpstreamError("too_large", host);
  }
  const reader = response.body?.getReader();
  if (!reader) {
    return "";
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  let result = await reader.read();
  while (!result.done) {
    total += result.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new UpstreamError("too_large", host);
    }
    chunks.push(result.value);
    result = await reader.read();
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function createSafeFetch(
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
) {
  const inflight = new Map<string, Promise<unknown>>();

  function cached<T>(key: string, schema: z.ZodType<T>): T | undefined {
    const hit = cache.get<unknown>(key);
    if (hit === undefined) {
      return undefined;
    }
    const parsed = schema.safeParse(hit);
    return parsed.success ? parsed.data : undefined;
  }

  async function safeFetchJson<T>(
    rawUrl: string,
    options: SafeFetchOptions<T>,
  ): Promise<T> {
    const url = assertAllowedUrl(rawUrl);
    url.searchParams.sort();
    const key = cacheKey(url.toString());

    const hit = cached(key, options.schema);
    if (hit !== undefined) {
      return hit;
    }

    const existing = inflight.get(key);
    if (existing) {
      return existing as Promise<T>;
    }

    const host = url.hostname;
    const task = (async () => {
      let response: Response;
      try {
        response = await fetchImpl(url, {
          method: "GET",
          redirect: "error",
          headers: { "user-agent": USER_AGENT, accept: "application/json" },
          signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
        });
      } catch (error) {
        const name = (error as Error)?.name;
        throw new UpstreamError(
          name === "TimeoutError" || name === "AbortError"
            ? "timeout"
            : "network",
          host,
        );
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new UpstreamError(
          response.status === 429 ? "rate_limited" : "http",
          host,
        );
      }
      const text = await readCapped(
        response,
        options.maxBytes ?? DEFAULT_MAX_BYTES,
        host,
      );
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        throw new UpstreamError("invalid", host);
      }
      const parsed = options.schema.safeParse(json);
      if (!parsed.success) {
        throw new UpstreamError("invalid", host);
      }
      cache.set(key, parsed.data, options.ttlSeconds);
      return parsed.data;
    })();

    inflight.set(key, task);
    try {
      return await task;
    } finally {
      inflight.delete(key);
    }
  }

  return safeFetchJson;
}
