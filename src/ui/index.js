// Ink 会接管终端渲染。为避免 logger / 工具定义的 console 输出打乱界面，这里标记 UI 模式。
// 注意：ESM 静态 import 会先加载依赖；为保证标记尽早生效，这里使用 dynamic import。
process.env.INK_UI = "1";

import React from "react";
import { render } from "ink";

function rawModeSupported() {
  return Boolean(process.stdin.isTTY && typeof process.stdin.setRawMode === "function");
}

// 在非 TTY / 不支持 raw mode 的环境（如部分 CI/IDE 运行器）无法进入交互模式。
if (!rawModeSupported()) {
  console.error(
    "Ink 交互模式需要 TTY + raw mode 支持。请在真实终端中运行 `npm run ui`。\\n" +
      "如果你是在管道/IDE 非交互环境运行，可改用 `npm start <你的问题>`（非 UI 模式）。"
  );
  process.exit(1);
}

const { App } = await import("./App.js");
render(React.createElement(App), { patchConsole: false });

