import { zodToJsonSchema } from "zod-to-json-schema";

/**
 * OpenAI Function Calling 风格的工具描述（供日志与文档）。
 * @param {string} name
 * @param {string} description
 * @param {import("zod").ZodTypeAny} zodSchema
 */
export function toOpenAIFunctionSpec(name, description, zodSchema) {
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: zodToJsonSchema(zodSchema, { $refStrategy: "none" }),
    },
  };
}
