import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: join(__dirname, "../../.env") });

function readDefaults() {
  const path = join(__dirname, "../../config/agent.defaults.json");
  const raw = readFileSync(path, "utf8");
  return JSON.parse(raw);
}

function numOr(value, fallback) {
  if (value === undefined || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * 合并默认配置与环境变量，供 LLM / Agent 使用（不包含明文密钥日志）。
 */
export function loadConfig() {
  const defaults = readDefaults();

  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  const baseURL = process.env.OPENAI_BASE_URL?.trim() || undefined;
  const model =
    process.env.OPENAI_MODEL?.trim() || defaults.openai.model;
  const temperature = numOr(
    process.env.OPENAI_TEMPERATURE,
    defaults.openai.temperature
  );
  const maxRetriesRaw = numOr(
    process.env.OPENAI_MAX_RETRIES,
    defaults.openai.maxRetries ?? 2
  );
  const maxRetries = Math.max(0, Math.floor(maxRetriesRaw));
  const maxTokens = Math.max(
    1,
    Math.floor(
      numOr(process.env.OPENAI_MAX_TOKENS, defaults.openai.maxTokens ?? 4000)
    )
  );
  const maxRecursionLimit = Math.max(
    2,
    Math.floor(
      numOr(
        process.env.AGENT_MAX_RECURSION_LIMIT,
        defaults.agent.maxRecursionLimit
      )
    )
  );

  return {
    openai: {
      apiKey,
      baseURL,
      model,
      temperature,
      maxRetries,
      maxTokens,
    },
    agent: {
      maxRecursionLimit,
    },
  };
}
