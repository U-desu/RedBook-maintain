## Why

用户在 Ink CLI 中输入 Lelouch 相关命令时，容易漏写行首 `/` 或对 `lelouch` 拼写错误，当前实现仅识别严格前缀 `/lelouch`，导致误走 ReAct/LLM。此外，`/lelouch agent-list` 的会话信息挤在单行纯文本中，难以快速区分 **id**、**摘要** 与元数据，可读性与扫描效率不足。

## What Changes

- **Lelouch 意图规范化**：在脚本层将「明显是 Lelouch 命令」的输入归一为同一解析路径（例如允许行首可选 `/`、对首 token 做有限拼写容错），避免误触发交互式 Agent。
- **agent-list 展示**：每个会话条目分行展示「概要标题/摘要」与标识信息；在终端中使用 **Ink** 为 **id（checkpoint_ns）**、**标题/摘要**、**thread 等元数据** 使用可区分的颜色（具体色板在 design 中约定）。
- **规格同步**：更新 `ink-cli-lelouch` 能力的需求描述，使「何种输入算作 Lelouch 命令」与「agent-list 输出形态」与实现一致。

## Capabilities

### New Capabilities

- （无独立新能力目录；行为增量落在既有 `ink-cli-lelouch` 上。）

### Modified Capabilities

- `ink-cli-lelouch`：扩展「何种输入应视为 Lelouch 命令」的规则；更新 `agent-list` 输出格式与可访问性（分行与颜色），在不改变只读与「不走 LLM」的前提下改善 CLI 体验。

## Impact

- **代码**：`src/ui/lelouchCommands.js`（解析与归一化）、`src/ui/App.js`（若需在提交前预处理）、`src/ui/components/Message.js` 或等价渲染路径（结构化/着色输出）、`src/memory/sessionCatalog.js` 与列表格式化（若需为多行/结构化提供数据）。
- **依赖**：现有 `ink` / `ink-text-input`；不新增硬依赖除非设计阶段明确需要。
- **数据**：`checkpoints.sqlite` 仍仅由 `agent-list` 只读打开；不改变 recovery 绑定语义。
