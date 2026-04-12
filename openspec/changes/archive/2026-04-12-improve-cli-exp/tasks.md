## 1. Lelouch 输入归一化与解析

- [x] 1.1 在 `lelouchCommands.js`（或提取的纯函数模块）实现首 token 的 `core` / `coreLower` 规则：可选去掉单个前导 `/`，精确匹配 `lelouch` 即视为 Lelouch 命令。
- [x] 1.2 实现「编辑距离为 1 且第二 token ∈ {help, agent-list, recovery}」分支；子命令路由使用规范小写名，参数解析与现有逻辑一致。
- [x] 1.3 更新 `help` 文案，说明可省略 `/` 及有限拼写容错条件，避免用户困惑。
- [x] 1.4 手动验证：`lelouch agent-list`、`/lelouch agent-list`、符合 D1 的模糊输入均不走 LLM；无关英文句不误判为 Lelouch。

## 2. agent-list 结构化展示与着色

- [x] 2.1 定义助手消息结构（例如 `meta` 字段或约定 `type`），使 `agent-list` 返回结构化条目列表（含 `checkpoint_ns`、`thread_id`、摘要、`date` 字符串），而非单一大字符串。
- [x] 2.2 更新 `Message.js`（或抽出 `AgentListMessage`）用多个 `Text` 渲染：id、`thread`/日期、摘要三色（或 id / 摘要 / 元数据三分法），会话间留白或分隔。
- [x] 2.3 调整 `App.js` 中 `addMessage` 调用，使 `agent-list` 路径传入结构化载荷；普通 `assistant` 字符串路径不变。
- [x] 2.4 确认输出仍包含 `-对话概要-id-` 与 `date-` 前缀（或 spec 允许的等价标签展示），与 delta spec 一致。
- [x] 2.5 （可选，若采纳 design Open Question）评估是否取消或放宽 `firstHumanSummary` 的 80 字截断并更新 `sessionCatalog.js`。

## 3. 收尾

- [x] 3.1 自检 README / `WelcomePanel` 中与 CLI 体验相关的提示是否需同步一句。
- [x] 3.2 运行现有相关手动验证流程（仅 Lelouch 启动不写 checkpoint；recovery 后对话绑定 ns）。
