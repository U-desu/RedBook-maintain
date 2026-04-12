# RedBook-maintain

用于维护自己的小红书内容。

## LangChain OpenAI Agent（本地脚手架）

基于 **手写 ReAct 主循环**（`messages` 反复「模型 → 若有 tool_calls 则执行工具 → 再调模型」直到无工具调用）：使用 OpenAI 兼容 API（`ChatOpenAI`）与工具层（写文件、Shell、打开浏览器）。

### 准备

1. 复制环境变量模板并填写密钥：
  ```bash
   cp .env.example .env
  ```
2. 编辑 `.env`，至少设置 `OPENAI_API_KEY`。若使用 OpenAI 兼容网关，可设置 `OPENAI_BASE_URL`，并可用 `OPENAI_MODEL`、`OPENAI_TEMPERATURE`、`OPENAI_MAX_RETRIES`、`OPENAI_MAX_TOKENS` 等覆盖默认值。
3. 默认模型与温度见 [`config/agent.defaults.json`](config/agent.defaults.json)，可用环境变量覆盖（见 `.env.example`）。**请勿将 `.env` 提交到 Git**（已在 `.gitignore` 中忽略）。

### 运行

```bash
npm install
npm start
```

- **无参数**：若 stdin 为终端，进入**交互模式**（每行一条输入）；否则将管道中的整块内容作为一条用户消息。
- **有参数**：一次性问答，例如：

```bash
node src/index.js 用一句话自我介绍
```

日志写入 `log/YYYY-MM-DD.log` 并输出到控制台，**请勿在日志中打印密钥**。

### 短期记忆（SQLite checkpoint）

短期记忆落库位置：`local/memory/checkpoints.sqlite`（已在 `.gitignore` 中忽略）。

隔离维度是 `(thread_id, checkpoint_ns)`：

- **`thread_id`**：会话上下文（例如同一个终端会话）
- **`checkpoint_ns`**：会话命名空间（本项目在 UI 模式下默认“每次启动 UI 进程 = 一次新任务”，该进程内所有输入复用同一 `checkpoint_ns`）

默认行为：

- UI **不关闭**：持续对话，可接上历史
- 重新启动 UI（`npm run ui`）：默认新任务（新的 `checkpoint_ns`）

可用环境变量控制：

- `MEMORY_THREAD_ID`: 固定会话 thread
- `MEMORY_TASK_RUN_ID`: 手动指定会话 runId（`checkpoint_ns`）；不填则每次启动 UI 自动生成。若在多次启动中设置相同值，可跨进程恢复同一会话。

### Ink UI：`/lelouch` 命令（不走 LLM）

在 `npm run ui` 交互界面中：

- **`lelouch agent-list`**（行首可写 `/lelouch`，`/` 可省略）：只读列出库中 `checkpoint_ns`；终端内分行展示 id、thread、对话概要，并含 `date-…-对话概要-id-…` 片段。
- **`lelouch recovery <checkpoint_ns> [thread_id]`**：绑定本会话要加载/写入的命名空间；之后普通对话才创建 Agent 并续写该 ns。
- 首词与 `lelouch` 差一个字母且第二词为 `help` / `agent-list` / `recovery` 时，仍按 Lelouch 解析，避免误进 ReAct。
- 在**首次普通对话**之前不会创建交互式 Agent，因此不会自动生成新的会话 checkpoint。
- 等待模型回复时，输入行前缀会显示 **Braille 循环动画**（Lelouch 只读命令期间不显示）。

**手动验证建议**：先只输入 `lelouch agent-list` 或 `/lelouch agent-list` 确认有列表且不报错；再 `recovery` 某 ns 后发一条普通消息，检查 `local/memory/checkpoints.sqlite` 仅在该 ns 下增长。

### 目录说明

| 路径 | 说明 |
|------|------|
| `config/agent.defaults.json` | 非敏感默认配置 |
| `src/config/loadConfig.js` | 合并 `.env` 与默认配置 |
| `src/logger.js` | 中文结构化打点 + 按日文件 |
| `src/llm.js` | `ChatOpenAI` 构造 |
| `src/tools/` | 工具定义（Zod + 异步实现） |
| `src/reactAgentLayer.js` | Agent 层：内层 ReAct 循环 |
| `src/agent.js` | `runAgent` / `createInteractiveAgent` |
| `src/memory/sqliteShortTermMemory.js` | 短期记忆：SQLite checkpoint（thread_id + checkpoint_ns） |
| `src/index.js` | CLI 入口 |
