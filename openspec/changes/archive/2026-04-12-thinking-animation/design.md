## Context

`App.js` 在 `handleSubmit` 开头对整段提交设置 `loading`，先 `await handleLelouchLine`，再 `await agent.ask`。因此在执行只读 Lelouch 命令时也会出现 `loading`，当前用 `⏳` 占位，若直接加动画会在瞬时命令上产生无意义闪烁。

## Goals / Non-Goals

**Goals:**

- 在用户等待 **交互式 Agent / LLM 响应** 期间，展示**循环更新的视觉帧**（思考动画），刷新间隔在约 **80–120ms** 量级，避免肉眼不适。
- 动画实现**零新增依赖**，与 Ink 的 `useApp`/`stdout` 重绘协作良好。
- **仅**在即将或正在执行 `agent.ask`（及底层 ReAct 循环）时启用；**不**在等待 Lelouch 解析与只读 `agent-list` 等路径上长期播放。

**Non-Goals:**

- 不引入全屏 TUI 库、不实现多行「打字机」历史区动画。
- 不保证所有终端对 Unicode Braille 块字符的完全一致渲染；可选用 ASCII 回退（设计可选，任务中实现一种主方案即可）。

## Decisions

### D1：将 `loading` 与「等待 LLM」对齐

- **做法**：在 `handleSubmit` 中**先** `await handleLelouchLine`（此阶段不设 `loading`，或显式保持 `loading === false`）；仅当返回 `handled: false` 时，再 `setLoading(true)` 并调用 `agent.ask`，在 `finally` 中 `setLoading(false)`。
- **理由**：满足「非 LLM 路径不播动画」的产品要求，且避免 Lelouch 子命令期间误显示思考态。
- **备选**：增加独立状态 `isThinking` 仅由 `agent.ask` 控制——与 D1 等价但多一状态；合并为 D1 更简单。

### D2：动画帧序列与实现机制

- **做法**：使用 React `useState` + `useEffect`，在 `loading === true` 时注册 `setInterval`（例如 **100ms**）递增帧索引，对预定义数组 `["⠋","⠙","⠹","⠸","⠼","⠴","⠦","⠧","⠇","⠏"]`（或 `["|","/","-","\\"]`）取模；卸载或 `loading` 变假时清除 interval。
- **理由**：Ink 6 基于 React，定时器驱动重绘是惯用模式；Braille 在多数现代终端较清晰。
- **备选**：`ink-spinner` 等包——违背零依赖目标，不采用。

### D3：展示位置

- **做法**：替换或紧贴现有输入框前缀的 `⏳`，改为「动画帧 + 空格」；占位符仍可保留「Agent 思考中...」。
- **理由**：改动面最小，用户视线仍在输入区。

## Risks / Trade-offs

- **[Risk]** 部分终端字体缺字 → **缓解**：任务阶段可验收常见 iTerm/Terminal；必要时增加 ASCII 四帧回退常量。
- **[Risk]** 与 `TextInput` 同时重绘导致轻微 CPU → **缓解**：100ms 间隔足够低负载。
- **[Trade-off]** Lelouch 路径不再显示全局 loading 边框变色——该段通常极短，可接受；若需「处理中」提示可在后续为 Lelouch 单独加 dim 边框（非本变更范围）。

## Migration Plan

- 纯前端行为；无数据迁移。回滚即恢复 `handleSubmit` 顺序与静态前缀。

## Open Questions

- 是否在 README 中增加一句「思考时有终端动画」——可选，由 tasks 收尾决定。
