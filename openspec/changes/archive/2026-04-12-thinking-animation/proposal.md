## Why

Ink 交互界面在 Agent 调用 LLM 期间仅用静态 `⏳` 与占位文案提示「思考中」，终端里缺乏**可感知的进行中反馈**，长推理时用户难以区分「仍在处理」与「卡住」。增加轻量、无额外依赖的**思考中动画**可改善等待体验，并与现有 `loading` 状态对齐。

## What Changes

- 在 **`loading === true`** 且原因为等待 **LLM / ReAct** 完成时，在输入区前缀或旁路展示**循环帧动画**（例如 Braille spinner 或 ASCII 旋转符），以固定间隔刷新。
- **不**对 Lelouch 只读命令、`agent-list` 等瞬时路径播放该动画（避免无意义闪烁）；若实现上难以区分，则仅在 `agent.ask` 等待期间启用。
- 不改变 Ctrl+C 退出、不改变消息布局与业务逻辑；动画为纯 UI 层行为。

## Capabilities

### New Capabilities

- `ink-ui-thinking-animation`：规范 Ink UI 在 Agent 思考/工具循环等待期间的可见动画行为、刷新约束及与非 LLM 路径的排除关系。

### Modified Capabilities

- （无。现有 `ink-cli-lelouch` 等规格不要求「思考中」展示形态，本变更不修改其需求。）

## Impact

- **代码**：`src/ui/App.js`（或拆出小组件，如 `ThinkingIndicator.js`）；可能使用 `useEffect` + `setInterval` 与 Ink 重绘。
- **依赖**：不新增 npm 包；仅用 Ink/React 内置能力。
- **可访问性 / 终端**：动画为可选字符序列，需避免过高刷新率导致闪烁不适（设计文档中约定间隔，例如 80–120ms）。
