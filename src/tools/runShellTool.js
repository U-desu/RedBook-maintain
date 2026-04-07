import { spawn } from "node:child_process";
import path from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

import { LogEvent, logger } from "../logger.js";
import { projectRoot } from "../paths.js";
import { toOpenAIFunctionSpec } from "./toolSpec.js";

const SHELL_TIMEOUT_MS = 10_000;

export const runShellInputSchema = z.object({
  command: z
    .string()
    .min(1)
    .describe("在系统 shell 中执行的完整命令字符串（与终端中输入一致）"),
  workingDirectory: z
    .string()
    .optional()
    .describe(
      "可选，工作目录；相对路径相对于项目根目录。未传则使用项目根目录。"
    ),
});

export const runShellToolSpec = toOpenAIFunctionSpec(
  "run_shell_command",
  `在子进程中通过 shell 执行命令；stdio 均为 pipe；单次最长等待 ${SHELL_TIMEOUT_MS}ms，超时将终止进程。请谨慎使用，避免破坏性命令。`,
  runShellInputSchema
);

function resolveWorkingDir(workingDirectory) {
  if (!workingDirectory || !workingDirectory.trim()) {
    return projectRoot;
  }
  const abs = path.resolve(projectRoot, workingDirectory.trim());
  const rel = path.relative(projectRoot, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("workingDirectory 不能解析到项目根目录之外");
  }
  return abs;
}

/**
 * 子进程执行 shell 命令（异步，非 Worker 线程）。
 */
function runShellInChildProcess(command, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      shell: true,
      stdio: ["pipe", "pipe", "pipe"],
      cwd,
      env: { ...process.env },
    });

    let stdout = "";
    let stderr = "";
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
    });

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      try {
        child.kill("SIGKILL");
      } catch {
        /* ignore */
      }
    }, SHELL_TIMEOUT_MS);

    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(payload);
    };

    child.on("error", (err) => {
      finish({
        exitCode: null,
        signal: null,
        stdout,
        stderr,
        timedOut: false,
        spawnError: err?.message ?? String(err),
      });
    });

    child.on("close", (code, signal) => {
      finish({
        exitCode: code,
        signal: signal ?? null,
        stdout: stdout.slice(0, 200_000),
        stderr: stderr.slice(0, 200_000),
        timedOut: code === null && signal === "SIGKILL",
      });
    });
  });
}

export const runShellCommandTool = tool(
  async (input) => {
    const parsed = runShellInputSchema.parse(input);
    const { command, workingDirectory } = parsed;
    const uiMode = process.env.INK_UI === "1";

    let cwd;
    try {
      cwd = resolveWorkingDir(workingDirectory);
    } catch (e) {
      const msg = e?.message ?? String(e);
      logger.warn(LogEvent.TOOL_RUN_SHELL_END, { 成功: false, 原因: msg });
      if (!uiMode) console.log(`[run_shell_command] 失败: ${msg}`);
      return `错误：${msg}`;
    }

    logger.info(LogEvent.TOOL_RUN_SHELL_START, {
      commandPreview: command.slice(0, 200),
      cwd,
      timeoutMs: SHELL_TIMEOUT_MS,
    });
    if (!uiMode) {
      console.log(
        `[run_shell_command] 开始: cwd=${cwd} command=${command.slice(0, 120)}…`
      );
    }

    const result = await runShellInChildProcess(command, cwd);

    const payload = {
      成功: result.spawnError == null && result.exitCode === 0 && !result.timedOut,
      exitCode: result.exitCode,
      signal: result.signal,
      timedOut: result.timedOut,
      stdoutLength: result.stdout.length,
      stderrLength: result.stderr.length,
      spawnError: result.spawnError,
    };
    logger.info(LogEvent.TOOL_RUN_SHELL_END, payload);

    const text = [
      result.spawnError ? `启动失败: ${result.spawnError}` : null,
      result.timedOut ? `超时（>${SHELL_TIMEOUT_MS}ms）已终止` : null,
      `exitCode=${result.exitCode}`,
      result.signal ? `signal=${result.signal}` : null,
      `stdout:\n${result.stdout || "(空)"}`,
      `stderr:\n${result.stderr || "(空)"}`,
    ]
      .filter(Boolean)
      .join("\n");

    if (!uiMode) {
      console.log(
        `[run_shell_command] 结果: exit=${result.exitCode} timedOut=${result.timedOut} stdoutLen=${result.stdout.length}`
      );
    }
    return text;
  },
  {
    name: runShellToolSpec.function.name,
    description: runShellToolSpec.function.description,
    schema: runShellInputSchema,
  }
);
