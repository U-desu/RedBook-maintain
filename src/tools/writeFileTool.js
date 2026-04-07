import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

import { LogEvent, logger } from "../logger.js";
import { projectRoot } from "../paths.js";
import { toOpenAIFunctionSpec } from "./toolSpec.js";

export const writeFileInputSchema = z.object({
  directoryPath: z
    .string()
    .describe(
      "相对于项目根目录的目标文件夹路径，例如 docs 或 sub/pkg；不存在时将递归创建"
    ),
  fileName: z
    .string()
    .min(1)
    .describe("仅文件名，不得包含 / 或 \\，例如 notes.txt"),
  content: z.string().describe("要写入的文本内容，按 UTF-8 保存"),
});

export const writeFileToolSpec = toOpenAIFunctionSpec(
  "write_file_utf8",
  "在项目根目录下的指定子目录中创建或覆盖一个文本文件；目录不存在则自动创建。仅允许写入项目内的路径。",
  writeFileInputSchema
);

function resolveSafeTarget(directoryPath, fileName) {
  const baseName = path.basename(fileName);
  if (baseName !== fileName) {
    throw new Error("fileName 不能包含路径分隔符");
  }
  const dirAbs = path.resolve(projectRoot, directoryPath);
  const relDir = path.relative(projectRoot, dirAbs);
  if (relDir.startsWith("..") || path.isAbsolute(relDir)) {
    throw new Error("directoryPath 不能解析到项目根目录之外");
  }
  const fullPath = path.join(dirAbs, baseName);
  const relFile = path.relative(projectRoot, fullPath);
  if (relFile.startsWith("..") || path.isAbsolute(relFile)) {
    throw new Error("目标文件路径非法");
  }
  return fullPath;
}

export const writeFileTool = tool(
  async (input) => {
    const parsed = writeFileInputSchema.parse(input);
    const { directoryPath, fileName, content } = parsed;
    const uiMode = process.env.INK_UI === "1";

    logger.info(LogEvent.TOOL_WRITE_FILE_START, {
      directoryPath,
      fileName,
      内容字节数: Buffer.byteLength(content, "utf8"),
    });
    if (!uiMode) {
      console.log(
        `[write_file_utf8] 开始: 目录=${directoryPath} 文件=${fileName} 内容长度=${content.length}`
      );
    }

    let fullPath;
    try {
      fullPath = resolveSafeTarget(directoryPath, fileName);
    } catch (e) {
      const msg = e?.message ?? String(e);
      logger.warn(LogEvent.TOOL_WRITE_FILE_END, { 成功: false, 原因: msg });
      if (!uiMode) console.log(`[write_file_utf8] 失败: ${msg}`);
      return `错误：${msg}`;
    }

    const dirAbs = path.dirname(fullPath);
    await mkdir(dirAbs, { recursive: true });
    await writeFile(fullPath, content, { encoding: "utf8" });

    const summary = `已写入 UTF-8 文件: ${fullPath}（${content.length} 字符）`;
    logger.info(LogEvent.TOOL_WRITE_FILE_END, {
      成功: true,
      absolutePath: fullPath,
      字符数: content.length,
    });
    if (!uiMode) console.log(`[write_file_utf8] 结果: ${summary}`);
    return summary;
  },
  {
    name: writeFileToolSpec.function.name,
    description: writeFileToolSpec.function.description,
    schema: writeFileInputSchema,
  }
);
