## Context

RedBook 使用 Ink 提供 TUI，交互式 Agent 通过 `createInteractiveAgent()` 与 `SqliteShortTermMemory` 将消息历史写入 `local/memory/checkpoints.sqlite`。默认每次启动会生成新的 `checkpoint_ns`（`ui-时间戳-随机`），用户难以在 UI 内枚举与恢复历史会话。

## Goals / Non-Goals

**Goals:**

- `/lelouch` 子命令在**同一进程**内由纯脚本处理，不触发 LLM。
- 在**首次普通用户输入**（非 `/lelouch` 命令）之前，不实例化会执行 `put`/保存 checkpoint 的交互式 Agent；`/lelouch agent-list` 仅**只读**打开 SQLite。
- `recovery` 通过**进程内状态**（等价于绑定 `MEMORY_TASK_RUN_ID` / 可选 `MEMORY_THREAD_ID`）指定后续对话的 `(thread_id, checkpoint_ns)`，后续 `saveMessages` 只作用于该命名空间。

**Non-Goals:**

- 不修改 LangGraph `SqliteSaver` 的 UUID 排序语义；不强制实现「按时间戳选最新 checkpoint」的读取修复（可作为后续变更）。
- 不在 `/lelouch` 内提供删除会话、合并线程等管理能力。

## Decisions

1. **延迟创建 Agent**  
   - **选择**：`App` 使用 `useRef` 保存 agent 实例，仅在首次非 `/lelouch` 提交时调用 `createInteractiveAgent({ threadId, taskRunId })`。  
   - **理由**：满足「真正对话前不写库、不生成新会话键」；与 `useMemo(() => createInteractiveAgent())` 启动即连库对比，避免空跑。

2. **会话绑定存储在 React state + ref**  
   - **选择**：`sessionPrefs`（`threadId` / `taskRunId`）与 `generatedRunIdRef`（首次对话时生成的 `ui-…`）；`recovery` 时清空 agent ref 以便下轮用新绑定重建。  
   - **理由**：不修改用户磁盘上的 `.env`；与「仅本会话生效」一致。  
   - **备选**：写回 `.env` — 拒绝，避免副作用与多实例冲突。

3. **agent-list 数据来源**  
   - **选择**：`better-sqlite3` 只读连接，`SELECT DISTINCT thread_id, checkpoint_ns`，对每个 `(thread_id, checkpoint_ns)` 解析 checkpoint JSON 取 `ts` 最大的一条提取首条 human 摘要。  
   - **理由**：不依赖 `getTuple` 的字典序「最新」问题；列表与恢复语义分离。

4. **列表行格式**  
   - **选择**：`date-{yyyy-MM-dd HH:mm:ss}-对话概要-id-{checkpoint_ns}` 为核心模板；附录 `thread=` 与摘要文本便于区分。  
   - **理由**：满足产品字符串；固定字面「对话概要」作为段分隔。

## Risks / Trade-offs

- **[Risk] `agent-list` 在大库上逐 ns 解析 JSON 可能变慢** → **缓解**：会话量预期本地较小；后续可加缓存或 SQL 优化。  
- **[Risk] 用户误以为 recovery 会修改其他进程的会话** → **缓解**：回复文案标明「仅本会话」。  
- **[Risk] 与 `MEMORY_*` 环境变量同时存在时理解成本** → **缓解**：文档与 proposal 说明优先级（state 覆盖未设置项）。

## Migration Plan

- 无数据迁移；新行为对旧库向后兼容。  
- 回滚：移除 `/lelouch` 分支并恢复启动时 `createInteractiveAgent()` 即可。

## Open Questions

- 是否在后续变更中统一「加载最新 checkpoint」的读取策略（按 `ts` / 链尾）以修复 UUID 排序边界情况。
