import { EnvSchema } from "../schemas.js";
import { OWNER_KEYS } from "../constants.js";
import type { Config } from "../types.js";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): {
  config: Config;
  warnings: string[];
} {
  const picked = Object.fromEntries(
    Object.keys(EnvSchema.shape).map((key) => [key, env[key]]),
  );
  const parsed = EnvSchema.safeParse(picked);
  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");
    throw new Error(`Invalid configuration: ${fields}`);
  }

  const warnings: string[] = [];
  if (parsed.data.PUBLIC_MODE) {
    for (const key of OWNER_KEYS) {
      if (key in env) {
        delete env[key];
        warnings.push(
          `${key} was set; removed from the environment (public mode never uses owner keys)`,
        );
      }
    }
  }
  return { config: Object.freeze(parsed.data), warnings };
}
