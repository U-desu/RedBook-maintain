## 1. Agent 与记忆绑定

- [x] 1.1 `createInteractiveAgent` 支持 `{ threadId?, taskRunId? }`，默认仍为 `MEMORY_THREAD_ID` / `MEMORY_TASK_RUN_ID` / 自动生成 `ui-…`
- [x] 1.2 Ink `App` 延迟创建 agent：仅非 `/lelouch` 的首条普通对话才 `createInteractiveAgent`

## 2. `/lelouch` 与只读目录

- [x] 2.1 实现 `handleLelouchLine`：`help`、`agent-list`、`recovery`，不调用 LLM
- [x] 2.2 实现只读 `sessionCatalog`：枚举 `(thread_id, checkpoint_ns)`，列表行格式含 `date-…-对话概要-id-{checkpoint_ns}` 与当前时间
- [x] 2.3 `recovery` 更新进程内绑定并丢弃旧 agent 实例，使后续对话仅读写该 `checkpoint_ns`

## 3. 文档与验证

- [x] 3.1 `WelcomePanel` 或 README 提示 `/lelouch` 与延迟连库行为
- [x] 3.2 手动验证：`agent-list` 只读；仅 `/lelouch` 启动不产生新 checkpoint；`recovery` 后续对话续写同一 ns
