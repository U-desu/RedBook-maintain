import { HumanMessage, SystemMessage } from "@langchain/core/messages";

import { loadConfig } from "./config/loadConfig.js";
import { createChatModel } from "./llm.js";
import { LogEvent, logger } from "./logger.js";
import { buildToolsByName, runReactInnerLoop } from "./reactAgentLayer.js";
import { SqliteShortTermMemory } from "./memory/sqliteShortTermMemory.js";
import { defaultTools, ensureToolSpecsLogged } from "./tools/index.js";

const config = loadConfig();

if (!config.openai.apiKey) {
  logger.warn(LogEvent.CONFIG_WARN_MISSING_KEY, {
    原因: "未设置 OPENAI_API_KEY",
  });
} else {
  logger.info(LogEvent.CONFIG_LOADED, {
    模型: config.openai.model,
    温度: config.openai.temperature,
    使用自定义BaseURL: Boolean(config.openai.baseURL),
  });
}

/**
 * 系统提示：说明当前工程里真实存在的工具名，供模型发起 function calling。
 */
const SYSTEM_PROMPT =
  "你是一个有帮助的编程助手。可在项目根目录内写 UTF-8 文件（write_file_utf8）、在项目目录下执行 shell 命令（run_shell_command，有风险须谨慎）、用系统默认浏览器打开 http(s) 链接（open_browser）。优先用工具完成用户明确要求的文件、命令或打开网页操作；说明风险并避免破坏性命令。";

/** 懒加载：绑定了 defaultTools 的模型（每个进程一份） */
let modelWithToolsCached = null;
let toolsByNameCached = null;

function getBoundModelAndTools() {
  if (!modelWithToolsCached) {
    const model = createChatModel(config);
    modelWithToolsCached = model.bindTools(defaultTools);
    toolsByNameCached = buildToolsByName(defaultTools);
  }
  return { modelWithTools: modelWithToolsCached, toolsByName: toolsByNameCached };
}

function assertApiKey() {
  if (!config.openai.apiKey) {
    const err = new Error(
      "未设置 OPENAI_API_KEY，请复制 .env.example 为 .env 并填写密钥。"
    );
    logger.error(LogEvent.ERROR, { message: err.message });
    throw err;
  }
}

/**
 * 单次问答：一轮用户输入 + 内层 ReAct 直到无 tool_calls。
 * 与参考代码中「push user → while 调模型」一致，只是 user 与 system 由本函数组装进数组。
 *
 * @param {string} userText
 * @returns {Promise<{ messages: import("@langchain/core/messages").BaseMessage[], finalText: string }>}
 */
export async function runAgent(userText) {
  ensureToolSpecsLogged();
  assertApiKey();

  const { modelWithTools, toolsByName } = getBoundModelAndTools();
  const messages = [
    new SystemMessage(SYSTEM_PROMPT),
    new HumanMessage(userText),
  ];

  const t0 = Date.now();
  logger.info(LogEvent.AGENT_INVOKE_START, {
    用户输入长度: userText.length,
    内层最大轮次: config.agent.maxRecursionLimit,
  });

  try {
    const { assistantMessage, innerTurns } = await runReactInnerLoop({
      modelWithTools,
      toolsByName,
      messages,
      modelLabel: config.openai.model,
      maxInnerTurns: config.agent.maxRecursionLimit,
      invokeOptions: {},
    });

    const totalMs = Date.now() - t0;
    const content = normalizeContent(assistantMessage.content);

    logger.info(LogEvent.AGENT_INVOKE_END, {
      totalDurationMs: totalMs,
      内层实际轮次: innerTurns,
      消息条数: messages.length,
    });

    logger.info(LogEvent.FINAL_REPLY, {
      回复长度: content.length,
      预览:
        content.length > 200 ? `${content.slice(0, 200)}…` : content,
    });

    return { messages, finalText: content };
  } catch (e) {
    logger.error(LogEvent.ERROR, {
      message: e?.message ?? String(e),
      stack: process.env.NODE_ENV === "development" ? e?.stack : undefined,
    });
    throw e;
  }
}

/**
 * 交互式会话：跨多轮用户输入共享同一条 message 历史（参考里 messages 数组在 stdin 循环外常驻）。
 * 首轮会先打入 SystemMessage，之后每轮只追加 HumanMessage + 内层产生的 AI/Tool。
 *
 * @param {{ threadId?: string, taskRunId?: string }} [options]
 *        taskRunId 即 checkpoint_ns；不传则读环境变量或自动生成 `ui-…`。
 */
export function createInteractiveAgent(options = {}) {
  ensureToolSpecsLogged();
  assertApiKey();

  const { modelWithTools, toolsByName } = getBoundModelAndTools();
  const threadId =
    typeof options.threadId === "string" && options.threadId.trim()
      ? options.threadId.trim()
      : process.env.MEMORY_THREAD_ID?.trim() || "default";
  // 记忆层：在同一 thread_id 内，用 checkpoint_ns 隔离“每个 UI 会话（进程）”。
  const sessionRunId =
    typeof options.taskRunId === "string" && options.taskRunId.trim()
      ? options.taskRunId.trim()
      : process.env.MEMORY_TASK_RUN_ID?.trim() ||
        `ui-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const memory = new SqliteShortTermMemory(threadId, sessionRunId);
  const messages = [];
  const initPromise = (async () => {
    const loaded = await memory.loadMessages();
    if (loaded?.length) {
      messages.push(...loaded);
    } else {
      messages.push(new SystemMessage(SYSTEM_PROMPT));
    }
  })();

  return {
    /**
     * 处理一行/一块用户输入，返回模型最终文本回复。
     * @param {string} userText
     */
    async ask(userText) {
      await initPromise;

      const t0 = Date.now();
      logger.info(LogEvent.AGENT_INVOKE_START, {
        用户输入长度: userText.length,
        模式: "interactive",
        内层最大轮次: config.agent.maxRecursionLimit,
        threadId,
        checkpointNs: sessionRunId,
      });

      messages.push(new HumanMessage(userText));

      const { assistantMessage, innerTurns } = await runReactInnerLoop({
        modelWithTools,
        toolsByName,
        messages,
        modelLabel: config.openai.model,
        maxInnerTurns: config.agent.maxRecursionLimit,
        invokeOptions: {},
      });

      const totalMs = Date.now() - t0;
      const content = normalizeContent(assistantMessage.content);

      // 每轮 ask 后落库：短期记忆即“最近一次会话的完整消息历史”。
      await memory.saveMessages(messages);

      logger.info(LogEvent.AGENT_INVOKE_END, {
        totalDurationMs: totalMs,
        内层实际轮次: innerTurns,
        消息条数: messages.length,
      });

      logger.info(LogEvent.FINAL_REPLY, {
        回复长度: content.length,
        预览:
          content.length > 200 ? `${content.slice(0, 200)}…` : content,
      });

      return content;
    },

    /** @returns {import("@langchain/core/messages").BaseMessage[]} */
    getMessages() {
      return messages;
    },
  };
}

function normalizeContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => (typeof c === "string" ? c : c?.text ?? ""))
      .join("");
  }
  if (content && typeof content === "object" && "text" in content) {
    return String(content.text);
  }
  return content == null ? "" : JSON.stringify(content);
}
