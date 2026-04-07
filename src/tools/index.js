import { LogEvent, logger } from "../logger.js";

import { openBrowserTool, openBrowserToolSpec } from "./openBrowserTool.js";
import { runShellCommandTool, runShellToolSpec } from "./runShellTool.js";
import { writeFileTool, writeFileToolSpec } from "./writeFileTool.js";

const specEntries = [
  writeFileToolSpec,
  runShellToolSpec,
  openBrowserToolSpec,
];

let specsLogged = false;

/** 将三个工具的 FunctionCall 风格 description + JSON Schema 写入日志（仅一次） */
export function ensureToolSpecsLogged() {
  if (specsLogged) return;
  specsLogged = true;
  for (const spec of specEntries) {
    logger.info(LogEvent.TOOL_FUNCTION_SPEC, { openaiFunction: spec });
    // Ink UI 模式下避免刷屏破坏界面
    if (process.env.INK_UI !== "1") {
      console.log(
        `[工具定义] ${spec.function.name}\ndescription: ${spec.function.description}\nparameters JSON Schema:`,
        JSON.stringify(spec.function.parameters, null, 2)
      );
    }
  }
}

/** Agent 绑定的工具列表 */
export const defaultTools = [
  writeFileTool,
  runShellCommandTool,
  openBrowserTool,
];
