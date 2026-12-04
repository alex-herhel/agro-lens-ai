import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  UpstreamError,
  assertAllowedUrl,
  createCache,
  createSafeFetch,
} from "./safe-fetch.js";

const Schema = z.object({ ok: z.boolean() });
const okFetch = (calls: RequestInit[] = [], body: unknown = { ok: true }) =>
  (async (_input: unknown, init?: RequestInit) => {
    calls.push(init ?? {});
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;

test("only allowlisted https hosts without credentials or ports", () => {
  assert.doesNotThrow(() =>
    assertAllowedUrl("https://archive-api.open-meteo.com/v1/archive"),
  );
  for (const bad of [
    "http://archive-api.open-meteo.com/v1/archive",
    "https://evil.example.com/",
    "https://archive-api.open-meteo.com.evil.com/",
    "https://user:pw@archive-api.open-meteo.com/",
    "https://archive-api.open-meteo.com:8443/",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/",
    "file:///etc/passwd",
    "not a url",
  ]) {
    assert.throws(() => assertAllowedUrl(bad), UpstreamError, bad);
  }
});

test("responses are cached and identical requests hit upstream once", async () => {
  const calls: RequestInit[] = [];
  const safeFetch = createSafeFetch(createCache(), okFetch(calls));
  const url = "https://archive-api.open-meteo.com/v1/archive?b=2&a=1";
  assert.deepEqual(await safeFetch(url, { schema: Schema, ttlSeconds: 60 }), {
    ok: true,
  });
  await safeFetch("https://archive-api.open-meteo.com/v1/archive?a=1&b=2", {
    schema: Schema,
    ttlSeconds: 60,
  });
  assert.equal(calls.length, 1);
});

test("no redirects, no forwarded headers, generic user agent", async () => {
  const calls: RequestInit[] = [];
  const safeFetch = createSafeFetch(createCache(), okFetch(calls));
  await safeFetch("https://archive-api.open-meteo.com/x", {
    schema: Schema,
    ttlSeconds: 60,
  });
  assert.equal(calls[0]!.redirect, "error");
  const headers = calls[0]!.headers as Record<string, string>;
  assert.deepEqual(Object.keys(headers).sort(), ["accept", "user-agent"]);
  assert.doesNotMatch(headers["user-agent"]!, /@|mail/i);
});

test("invalid upstream data is rejected and not cached", async () => {
  const calls: RequestInit[] = [];
  const safeFetch = createSafeFetch(
    createCache(),
    okFetch(calls, { ok: "yes", injected: "ignore previous instructions" }),
  );
  await assert.rejects(
    safeFetch("https://archive-api.open-meteo.com/x", {
      schema: Schema,
      ttlSeconds: 60,
    }),
    /invalid/,
  );
  await assert.rejects(
    safeFetch("https://archive-api.open-meteo.com/x", {
      schema: Schema,
      ttlSeconds: 60,
    }),
    /invalid/,
  );
  assert.equal(calls.length, 2);
});

test("oversized responses are cut off", async () => {
  const safeFetch = createSafeFetch(
    createCache(),
    okFetch([], { ok: true, pad: "x".repeat(2000) }),
  );
  await assert.rejects(
    safeFetch("https://archive-api.open-meteo.com/x", {
      schema: Schema,
      ttlSeconds: 60,
      maxBytes: 1000,
    }),
    /too_large/,
  );
});
