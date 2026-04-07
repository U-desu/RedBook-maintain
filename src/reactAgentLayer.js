/**
 * Agent 层：ReAct 风格「手写主循环」
 *
 * 与参考代码（OpenAI SDK + messages 数组 + 直到 assistant 不再带 tool_calls）在控制流上一致：
 *
 * - 外层：每一次「用户输入」对应一轮对话（参考里 stdin 每读一块数据即一轮）。
 * - 内层：反复请求已绑定 tools 的聊天模型；若返回 tool_calls，则执行工具并把结果以 tool
 *   角色写回历史，再请求模型；直到某次回复不含 tool_calls，本轮结束。
 *
 * 本项目与参考的差异（刻意保留的既有设计）：
 * - 使用 LangChain `ChatOpenAI`（底层仍是 OpenAI 兼容 Chat Completions），便于与现有
 *   `createChatModel`、`loadConfig` 一致。
 * - 工具来自 `defaultTools`（写文件 / Shell / 浏览器），通过 `StructuredTool.invoke` 执行，
 *   而不是参考里单一的 `execSync(sh)`。
 * - 历史使用 LangChain 的 BaseMessage（与 OpenAI 的 role/content JSON 一一对应，由 SDK 序列化）。
 */

import { ToolMessage } from "@langchain/core/messages";

import { LogEvent, logger } from "./logger.js";

/** @param {import("@langchain/core/tools").StructuredToolInterface[]} tools */
export function buildToolsByName(tools) {
  const map = new Map();
  for (const t of tools) {
    map.set(t.name, t);
  }
  return map;
}

/**
 * 从模型返回的 tool_call 条目中解析参数（兼容 LangChain 与 OpenAI 原始形态）。
 */
function parseToolCallArgs(call) {
  if (call?.args != null && typeof call.args === "object") {
    return call.args;
  }
  const raw = call?.function?.arguments;
  if (raw == null) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(String(raw) || "{}");
  } catch {
    return {};
  }
}

/**
 * 将本轮 assistant 消息打到日志（类似参考里的 printLlmTurn：便于对照 API 返回结构）。
 * 避免刷屏：JSON 过长时截断为字符串写入打点字段。
 */
function logAssistantSnapshot(llmTurn, assistantMessage) {
  const maxLen = 8000;
  let s;
  try {
    const payload =
      typeof assistantMessage.toJSON === "function"
        ? assistantMessage.toJSON()
        : {
            content: assistantMessage.content,
            tool_calls: assistantMessage.tool_calls,
          };
    s = JSON.stringify(payload);
  } catch {
    s = '"[序列化失败]"';
  }
  const truncated = s.length > maxLen ? `${s.slice(0, maxLen)}…(截断)` : s;
  logger.info(LogEvent.LLM_TURN_SNAPSHOT, {
    内层轮次: llmTurn,
    原始长度: s.length,
    assistantMessageJson: truncated,
  });
}

/**
 * 内层循环：从当前 messages 状态出发，直到模型不再请求工具或达到轮次上限。
 *
 * @param {object} p
 * @param {import("@langchain/core/language_models/chat_models").BaseChatModel} p.modelWithTools 已 bindTools
 * @param {Map<string, import("@langchain/core/tools").StructuredToolInterface>} p.toolsByName
 * @param {import("@langchain/core/messages").BaseMessage[]} p.messages 会被原地追加 AI / Tool 消息
 * @param {string} p.modelLabel 用于打点展示
 * @param {number} p.maxInnerTurns 与参考中「无限 while」不同：这里硬上限，防止死循环
 * @param {Record<string, unknown>} [p.invokeOptions] 传给 model.invoke 的额外参数（如 maxTokens）
 */
export async function runReactInnerLoop({
  modelWithTools,
  toolsByName,
  messages,
  modelLabel,
  maxInnerTurns,
  invokeOptions = {},
}) {
  let llmTurn = 0;

  while (llmTurn < maxInnerTurns) {
    llmTurn += 1;
    const last = messages[messages.length - 1];
    logger.info(LogEvent.LLM_CALL_START, {
      模型: modelLabel,
      消息条数: messages.length,
      最后一条类型: last?.getType?.() ?? "unknown",
      内层轮次: llmTurn,
    });

    const t0 = Date.now();
    const assistantMessage = await modelWithTools.invoke(messages, invokeOptions);
    const durationMs = Date.now() - t0;

    logAssistantSnapshot(llmTurn, assistantMessage);

    const usage = extractUsageFromMessage(assistantMessage);
    const toolCalls = assistantMessage.tool_calls ?? [];
    logger.info(LogEvent.LLM_RESPONSE, {
      模型: modelLabel,
      durationMs,
      内层轮次: llmTurn,
      是否有工具调用: toolCalls.length > 0,
      工具名称列表: toolCalls.map((c) => c.name),
      ...usage,
    });

    // 必须把 assistant 整条并入历史（可能同时含文本与 tool_calls）
    messages.push(assistantMessage);

    if (!toolCalls.length) {
      return { assistantMessage, innerTurns: llmTurn };
    }

    logger.info(LogEvent.TOOL_CALL_START, {
      工具: toolCalls.map((c) => ({ name: c.name, id: c.id })),
    });
    const toolT0 = Date.now();

    for (const call of toolCalls) {
      const name = call.name;
      const id = call.id ?? call.tool_call_id ?? "unknown_call";
      const registered = toolsByName.get(name);
      let toolText;

      try {
        const args = parseToolCallArgs(call);
        if (!registered) {
          toolText = `错误：未注册的工具「${name}」`;
        } else {
          const out = await registered.invoke(args);
          toolText = typeof out === "string" ? out : JSON.stringify(out);
        }
      } catch (e) {
        toolText = `工具执行异常（${name}）：${e?.message ?? String(e)}`;
      }

      messages.push(
        new ToolMessage({
          content: toolText,
          tool_call_id: id,
        })
      );
    }

    logger.info(LogEvent.TOOL_CALL_END, {
      durationMs: Date.now() - toolT0,
    });
  }

  throw new Error(
    `ReAct 内层超过最大轮次（${maxInnerTurns}），请检查模型是否在反复调用工具。`
  );
}

function extractUsageFromMessage(msg) {
  const meta = msg.response_metadata ?? {};
  const u = meta.usage ?? meta.token_usage;
  if (u && typeof u === "object") {
    return {
      promptTokens: u.prompt_tokens ?? u.input_tokens,
      completionTokens: u.completion_tokens ?? u.output_tokens,
      totalTokens: u.total_tokens,
    };
  }
  const um = msg.usage_metadata;
  if (um && typeof um === "object") {
    return {
      inputTokens: um.input_tokens,
      outputTokens: um.output_tokens,
      totalTokens: um.total_tokens,
    };
  }
  return {};
}
