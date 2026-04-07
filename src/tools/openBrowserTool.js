import { spawn } from "node:child_process";
import { platform } from "node:os";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

import { LogEvent, logger } from "../logger.js";
import { toOpenAIFunctionSpec } from "./toolSpec.js";

export const openBrowserInputSchema = z.object({
  url: z
    .string()
    .url()
    .describe("必须以 http:// 或 https:// 开头的 URL"),
});

export const openBrowserToolSpec = toOpenAIFunctionSpec(
  "open_browser",
  "在默认浏览器中打开指定网址；根据操作系统选择 open（macOS）、start（Windows）或 xdg-open（Linux）。",
  openBrowserInputSchema
);

function assertHttpUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      throw new Error("仅支持 http/https");
    }
  } catch (e) {
    throw new Error(e?.message ?? "URL 无效");
  }
}

/**
 * 使用子进程打开系统默认浏览器（异步）。
 */
function openBrowserInChildProcess(url) {
  return new Promise((resolve, reject) => {
    const os = platform();
    let cmd;
    let args;
    if (os === "darwin") {
      cmd = "open";
      args = [url];
    } else if (os === "win32") {
      cmd = "cmd.exe";
      args = ["/c", "start", "", url];
    } else {
      cmd = "xdg-open";
      args = [url];
    }

    const child = spawn(cmd, args, {
      stdio: ["pipe", "pipe", "pipe"],
      detached: os !== "win32",
    });

    let stderr = "";
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (c) => {
      stderr += c;
    });

    child.on("error", (err) => {
      reject(err);
    });

    child.on("close", (code) => {
      resolve({ exitCode: code, stderr, os, cmd });
    });

    if (os !== "win32") {
      child.unref();
    }
  });
}

export const openBrowserTool = tool(
  async (input) => {
    const parsed = openBrowserInputSchema.parse(input);
    const { url } = parsed;
    const uiMode = process.env.INK_UI === "1";

    try {
      assertHttpUrl(url);
    } catch (e) {
      const msg = e?.message ?? String(e);
      logger.warn(LogEvent.TOOL_OPEN_BROWSER_END, { 成功: false, 原因: msg });
      if (!uiMode) console.log(`[open_browser] 失败: ${msg}`);
      return `错误：${msg}`;
    }

    const os = platform();
    logger.info(LogEvent.TOOL_OPEN_BROWSER_START, {
      url,
      系统: os,
    });
    if (!uiMode) console.log(`[open_browser] 开始: url=${url} os=${os}`);

    try {
      const { exitCode, stderr, cmd } = await openBrowserInChildProcess(url);
      const ok = exitCode === 0 || exitCode === null;
      logger.info(LogEvent.TOOL_OPEN_BROWSER_END, {
        成功: ok,
        exitCode,
        launcher: cmd,
        stderrPreview: stderr?.slice(0, 500) ?? "",
      });
      const summary = `已请求打开浏览器（${os}，${cmd}），exitCode=${exitCode}`;
      if (!uiMode) console.log(`[open_browser] 结果: ${summary}`);
      return stderr ? `${summary}\nstderr: ${stderr}` : summary;
    } catch (e) {
      const msg = e?.message ?? String(e);
      logger.warn(LogEvent.TOOL_OPEN_BROWSER_END, { 成功: false, 原因: msg });
      if (!uiMode) console.log(`[open_browser] 失败: ${msg}`);
      return `错误：${msg}`;
    }
  },
  {
    name: openBrowserToolSpec.function.name,
    description: openBrowserToolSpec.function.description,
    schema: openBrowserInputSchema,
  }
);
