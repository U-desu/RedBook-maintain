import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** 项目根目录（与运行 cwd 无关，锚定到本包位置） */
export const projectRoot = join(__dirname, "..");

export const logDir = join(projectRoot, "log");

export const memoryDir = join(projectRoot, "local", "memory");
