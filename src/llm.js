import { ChatOpenAI } from "@langchain/openai";

/**
 * 根据配置构造 ChatOpenAI（支持 OpenAI 兼容 baseURL）。
 * @param {object} config loadConfig() 的返回值
 */
export function createChatModel(config) {
  const { apiKey, baseURL, model, temperature, maxRetries, maxTokens } =
    config.openai;

  const configuration = {};
  if (baseURL) configuration.baseURL = baseURL;
  if (maxRetries !== undefined) configuration.maxRetries = maxRetries;

  const chat = new ChatOpenAI({
    model,
    temperature,
    maxTokens,
    apiKey: apiKey || undefined,
    ...(Object.keys(configuration).length > 0 ? { configuration } : {}),
  });

  return chat;
}
