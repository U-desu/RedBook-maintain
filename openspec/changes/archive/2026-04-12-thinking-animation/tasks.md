## 1. 提交路径与 loading 语义

- [x] 1.1 调整 `App.js` 的 `handleSubmit`：先 `await handleLelouchLine`（此阶段不进入「等待 LLM」的 loading）；仅在需调用 `agent.ask` 时 `setLoading(true)`，并在 `finally` 中 `setLoading(false)`。
- [x] 1.2 确认 Lelouch 全部分支（含 `agent-list`、空库提示、recovery、help、未知子命令）在整条处理结束前不会出现可感知的思考动画。

## 2. 思考动画组件

- [x] 2.1 新增小组件（例如 `ThinkingIndicator.js`）或内联逻辑：`loading === true` 时用 `setInterval`（建议 100ms，落在 80–150ms）循环 Braille 帧数组；`loading` 为假或卸载时清除定时器。
- [x] 2.2 在输入区前缀用动画帧替换静态 `⏳`，保留占位符「Agent 思考中...」；边框 `loading` 变色行为与现有一致或按设计微调。

## 3. 文档与自检

- [x] 3.1 （可选）在 README Ink UI 小节增加一句：等待模型回复时输入行前缀显示循环动画。
- [x] 3.2 手动验证：普通对话时出现动画；`/lelouch agent-list` 无动画；回复到达后动画停止。
