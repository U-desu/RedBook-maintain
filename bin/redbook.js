#!/usr/bin/env node

// 全局命令入口：
// - 有参数：走非 UI 模式（复用 src/index.js 的一次性/管道能力）
// - 无参数：优先走 Ink UI（更像桌面命令行体验）

if (process.argv.slice(2).length > 0) {
  await import("../src/index.js");
} else {
  await import("../src/ui/index.js");
}

