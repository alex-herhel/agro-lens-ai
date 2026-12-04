import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApp, loggerOptions } from "./app.js";
import { loadConfig } from "./config.js";
import { BODY_LIMIT_BYTES } from "../constants.js";

const testConfig = () =>
  loadConfig({ NODE_ENV: "test", LOG_LEVEL: "silent" }).config;

test("security headers are set", async () => {
  const app = await buildApp(testConfig());
  const response = await app.inject({ method: "GET", url: "/api/nope" });
  const contentSecurityPolicy = String(
    response.headers["content-security-policy"],
  );
  assert.match(contentSecurityPolicy, /default-src 'self'/);
  assert.match(contentSecurityPolicy, /script-src 'self'/);
  assert.match(contentSecurityPolicy, /frame-ancestors 'none'/);
  assert.doesNotMatch(contentSecurityPolicy, /unsafe-inline|unsafe-eval/);
  assert.equal(response.headers["referrer-policy"], "no-referrer");
  assert.equal(response.headers["x-content-type-options"], "nosniff");
  assert.ok(response.headers["permissions-policy"]);
  assert.equal(response.headers["x-powered-by"], undefined);
  await app.close();
});

test("unknown API route is a JSON 404 without details", async () => {
  const app = await buildApp(testConfig());
  const response = await app.inject({ method: "GET", url: "/api/nope" });
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json(), { error: "not_found" });
  await app.close();
});

test("body limit is 64 KiB", async () => {
  const app = await buildApp(testConfig());
  assert.equal(app.initialConfig.bodyLimit, BODY_LIMIT_BYTES);
  await app.close();
});

test("rate limit kicks in", async () => {
  const config = loadConfig({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    RATE_LIMIT_PER_MIN: "2",
  }).config;
  const app = await buildApp(config);
  const codes = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    codes.push(
      (await app.inject({ method: "POST", url: "/api/analyze", payload: {} }))
        .statusCode,
    );
  }
  assert.deepEqual(codes, [400, 400, 429]);
  await app.close();
});

test("public mode removes owner keys from env and never returns them", () => {
  const env: NodeJS.ProcessEnv = { ANTHROPIC_API_KEY: "sk-ant-test-not-real" };
  const { config, warnings } = loadConfig(env);
  assert.equal(config.PUBLIC_MODE, true);
  assert.equal("ANTHROPIC_API_KEY" in env, false);
  assert.equal(warnings.length, 1);
  assert.doesNotMatch(JSON.stringify({ config, warnings }), /sk-ant/);
});

test("invalid config reports field names, not values", () => {
  assert.throws(
    () => loadConfig({ PORT: "secret-looking-value" }),
    (error: Error) => {
      assert.match(error.message, /PORT/);
      assert.doesNotMatch(error.message, /secret-looking-value/);
      return true;
    },
  );
});

test("logs carry no hostname or pid", () => {
  const options = loggerOptions("info") as { base: unknown };
  assert.equal(options.base, null);
});

test("request log serializer drops IP, headers and query", () => {
  const options = loggerOptions("info") as {
    serializers: { req: (request: object) => object };
  };
  const serialized = options.serializers.req({
    id: "1",
    method: "GET",
    url: "/api/x?key=abc",
    ip: "1.2.3.4",
    headers: { "x-llm-key": "k" },
  } as object);
  assert.deepEqual(serialized, { id: "1", method: "GET", url: "/api/x" });
});
