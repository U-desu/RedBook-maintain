## Context

Ink CLI 在 `App.handleSubmit` 中先调用 `handleLelouchLine`；仅当返回 `handled: false` 时才创建交互式 Agent 并调用 LLM。`lelouchCommands.js` 目前用 `startsWith("/lelouch")` 做唯一门禁。`sessionCatalog.formatAgentListLine` 将日期、`checkpoint_ns`、thread 与摘要压成单行；`Message` 用单色 `Text` 渲染助手内容。

## Goals / Non-Goals

**Goals:**

- 在**不调用 LLM**、**agent-list 仍只读 SQLite** 的前提下，减少「少 `/`、轻微拼写错误」导致的误走 ReAct。
- `agent-list` 在终端中按会话分块展示，**id**、**摘要**、**thread（及日期等元数据）** 使用 Ink 可区分的颜色，便于扫描。
- 规则可测试、可写进 delta spec（避免「魔法字符串」散落且无文档）。

**Non-Goals:**

- 不实现自然语言路由（例如从任意句子中猜测 Lelouch）；不扩展子命令集。
- 不改变 recovery 绑定语义与 checkpoint 存储结构。
- 不要求在非 Ink 环境（无 TTY）下保持相同着色（若未来拆分可降级为纯文本）。

## Decisions

### D1：首 token 归一化 + 有限拼写容错

- **做法**：将用户输入 trim 后按空白拆分为 tokens。设 `raw = tokens[0]`（若为空则非 Lelouch）。定义 `core = raw.startsWith("/") ? raw.slice(1) : raw`，对 `core` 做小写比较。若 `core === "lelouch"`，视为 Lelouch。若 `core` 与 `"lelouch"` 的 **Levenshtein 距离为 1** 且 **第二个 token 存在且为已知子命令**（`help`、`agent-list`、`recovery` 之一），则视为 Lelouch，并**按规范子命令名**解析后续 tokens（避免因拼写修复错绑参数）。
- **理由**：单独「编辑距离 1」不设子命令约束时，易与偶然英文单词冲突；加上「第二 token ∈ 已知子命令」可显著提高信噪比。漏写 `/` 时 `core === "lelouch"`，无需模糊匹配即可命中。
- **备选**：始终提示「你是否想输入 /lelouch」——交互步骤多，本设计优先自动纠正。

### D2：`agent-list` 使用结构化助手消息而非超长 ANSI 字符串

- **做法**：为列表项引入结构化载荷（例如 `msg.meta` 或 `msg.blocks` 约定），在 `Message`（或专用小组件）中用多个 `ink` 的 `Text` 渲染：**checkpoint_ns**（一种颜色）、**摘要正文**（一种颜色）、**thread_id / date**（dim 或第三种颜色）；会话之间用 `Box` 间距或分隔线区分。
- **理由**：Ink 原生颜色可控、可测；避免依赖终端对嵌入 ANSI 的一致解析。
- **备选**：`chalk` 拼进单字符串——实现快，但与现有 `Message` 单色体冲突且难维护。

### D3：摘要仍来自现有 `firstHumanSummary` 逻辑

- **做法**：数据层继续从 checkpoint JSON 取「首条 human」摘要字符串；展示层将其作为「概要/内容」主体。若单行过长，可在 UI 折行（不截断到 80 字除非 spec 要求保留——当前实现有 80 字截断，本变更可将「完整摘要」作为非目标或作为可选后续；proposal 已说明「标题与内容分行」，优先把 **未截断或合理折行** 写入 tasks，由实现阶段与产品确认）。
- **备注**：设计阶段默认：**保留** `sessionCatalog` 的摘要提取，**展示** 时分行；若需取消 80 字截断，在 `tasks.md` 中单列一项。

## Risks / Trade-offs

- **[Risk]** 模糊匹配仍可能误判极短输入 → **缓解**：仅当第二 token 为白名单子命令时才启用距离 1；否则要求精确 `lelouch`（含可选 `/`）。
- **[Risk]** 规范子命令小写而用户混用大小写 → **缓解**：子命令比较时对第二 token 使用 `toLowerCase()`（recovery 后的 `checkpoint_ns` 保持用户输入原样）。
- **[Trade-off]** 多色块略增加 `Message` 复杂度 → **缓解**：仅当 `msg` 带结构化标记时走分支，普通字符串路径不变。

## Migration Plan

- 无数据迁移。发布后即可用手动流程验证：`lelouch agent-list`、`/lelouch agent-list`、故意错拼 `/lelouchh agent-list`（若实现按 D1）等。
- 回滚：还原 `lelouchCommands` 与 `Message` 相关改动即可。

## Open Questions

- `agent-list` 是否**取消** `firstHumanSummary` 的 80 字符截断以便「内容」完整可读（可能影响性能/刷屏）；若需要，在实现任务中明确。
