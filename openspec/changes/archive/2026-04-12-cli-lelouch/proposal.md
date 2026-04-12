## Why

交互式 Ink CLI 需要一种**不经过 LLM、不污染短期记忆库**的方式，枚举历史会话并显式恢复某条 `checkpoint_ns`；否则用户必须在环境变量与 SQLite 之间手动对齐，且启动 UI 即生成新的会话键，无法在「真正发话前」完成会话选择。

## What Changes

- 在 Ink 前端增加 **`/lelouch` 命令前缀**：子命令由应用脚本解析，**不调用** `ChatOpenAI` / ReAct 内层循环。
- **`/lelouch` 全流程不写 checkpoint**：仅只读查询或更新**进程内**会话绑定；在**首次被判定为普通对话**之前，**不**创建 `SqliteShortTermMemory`、**不**生成新的 `checkpoint_ns` / `checkpoint_id` 等与落库相关的状态（除只读打开 SQLite 文件做列表查询外）。
- **`/lelouch agent-list`**：从 `local/memory/checkpoints.sqlite` 枚举所有 **`checkpoint_ns`**（及关联 `thread_id` 若需区分），列表每一行采用约定格式：  
  `date-{yyyy-MM-dd HH:mm:ss}-对话概要-id-{checkpoint_ns}`（时间为列表生成时的当前系统时间；「对话概要」为固定字面段；可附加摘要/线程信息便于人工辨认，但不改变上述核心前缀与 `checkpoint_ns` 段）。
- **`/lelouch recovery <checkpoint_ns> [thread_id]`**：在首次加载记忆层之前，绑定本会话使用的 **`MEMORY_TASK_RUN_ID`（即 checkpoint_ns）** 与可选 **`MEMORY_THREAD_ID`**；之后普通对话在该 `(thread_id, checkpoint_ns)` 上**加载并续写**历史，**不**写入其他命名空间。

## Capabilities

### New Capabilities

- `ink-cli-lelouch`：Ink CLI 下的 `/lelouch` 命令集（agent-list、recovery、help）、与交互式 Agent 延迟初始化及会话绑定策略。

### Modified Capabilities

- （无）`openspec/specs/` 下当前无既有能力文档；本变更为首次纳入该行为规格。

## Impact

- **代码**：`src/ui/App.js`（延迟创建 `createInteractiveAgent`）、新增 `src/ui/lelouchCommands.js`、`src/memory/sessionCatalog.js`（只读枚举）；`src/agent.js` 支持 `createInteractiveAgent({ threadId, taskRunId })`。
- **数据**：`/lelouch` 不写库；普通对话仍写入既有 SQLite checkpoint 路径与格式。
- **依赖**：沿用既有 `better-sqlite3`（经 `@langchain/langgraph-checkpoint-sqlite` 传递）；无新 npm 依赖要求。
- **配置**：默认 **`thread_id` 仍为 `default`**（与未设置 `MEMORY_THREAD_ID` 时一致）；recovery 可选覆盖。
