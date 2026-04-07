import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { logDir } from "./paths.js";

const PREFIX = "[RedBook-Agent]";

function ts() {
  return new Date().toISOString();
}

function dateFileName() {
  return `${new Date().toISOString().slice(0, 10)}.log`;
}

function ensureLogDir() {
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }
}

function writeLine(line) {
  try {
    ensureLogDir();
    const filePath = join(logDir, dateFileName());
    appendFileSync(filePath, `${line}\n`, "utf8");
  } catch (e) {
    console.error(`${PREFIX} [错误] 写入日志文件失败`, e?.message ?? e);
  }
}

function formatPayload(payload) {
  if (payload === undefined) return "";
  try {
    return ` ${JSON.stringify(payload)}`;
  } catch {
    return " [无法序列化附加字段]";
  }
}

export const LogEvent = {
  CONFIG_LOADED: "配置已加载",
  CONFIG_WARN_MISSING_KEY: "配置警告",
  AGENT_INVOKE_START: "开始执行 Agent",
  AGENT_INVOKE_END: "Agent 执行结束",
  LLM_CALL_START: "开始调用大模型",
  /** 内层某一跳 assistant 消息的 JSON 快照（过长会截断），便于对照 API */
  LLM_TURN_SNAPSHOT: "模型回合快照",
  LLM_RESPONSE: "收到模型响应",
  TOOL_CALL_START: "开始执行工具",
  TOOL_CALL_END: "工具执行完成",
  TOOL_FUNCTION_SPEC: "工具FunctionCall定义",
  MEMORY_LOAD: "记忆层-加载",
  MEMORY_SAVE: "记忆层-保存",
  TOOL_WRITE_FILE_START: "写文件工具-开始",
  TOOL_WRITE_FILE_END: "写文件工具-结束",
  TOOL_RUN_SHELL_START: "Shell命令工具-开始",
  TOOL_RUN_SHELL_END: "Shell命令工具-结束",
  TOOL_OPEN_BROWSER_START: "打开浏览器工具-开始",
  TOOL_OPEN_BROWSER_END: "打开浏览器工具-结束",
  FINAL_REPLY: "最终回复",
  ERROR: "错误",
};

function levelLabel(level) {
  if (level === "info") return "信息";
  if (level === "warn") return "警告";
  return "错误";
}

function emit(level, event, payload) {
  const line = `${ts()} ${PREFIX} [${levelLabel(level)}] ${event}${formatPayload(payload)}`;
  writeLine(line);
  // Ink UI 模式下避免刷屏破坏 TUI；仍然会写入 log/YYYY-MM-DD.log
  if (process.env.INK_UI === "1") return;
  if (level === "info") console.log(line);
  else if (level === "warn") console.warn(line);
  else console.error(line);
}

/**
 * 中文结构化打点：控制台 + 按日期的 `log/YYYY-MM-DD.log`（勿传入密钥）。
 */
export const logger = {
  info(event, payload) {
    emit("info", event, payload);
  },
  warn(event, payload) {
    emit("warn", event, payload);
  },
  error(event, payload) {
    emit("error", event, payload);
  },
};
