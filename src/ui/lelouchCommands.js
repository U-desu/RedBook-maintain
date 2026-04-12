import { listAllCheckpointSessions } from "../memory/sessionCatalog.js";

const HELP = `Lelouch（不走 LLM、不写 checkpoint）：
  lelouch help          （行首可写 /lelouch，/ 可省略）
  lelouch agent-list
  lelouch recovery <checkpoint_ns> [thread_id]

拼写容错：仅当首词与 lelouch 差 1 个字符且第二词为 help / agent-list / recovery 时，仍视为 Lelouch 命令。

recovery：绑定本会话 checkpoint_ns（对应 MEMORY_TASK_RUN_ID），可选 thread_id；首次普通对话起加载该历史并只写入该 ns。`;

const LEL_TARGET = "lelouch";
const KNOWN_SUBCOMMANDS = new Set(["help", "agent-list", "recovery"]);

/**
 * @param {string} a
 * @param {string} b
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

/**
 * @param {string} line
 * @returns {string[] | null} 拆分段落；若非 Lelouch 命令则 null
 */
export function parseLelouchTokens(line) {
  const t = String(line ?? "").trim();
  if (!t) return null;
  const parts = t.split(/\s+/).filter(Boolean);
  const raw = parts[0];
  const core = raw.startsWith("/") ? raw.slice(1) : raw;
  const coreLower = core.toLowerCase();

  if (coreLower === LEL_TARGET) {
    return parts;
  }

  if (parts.length >= 2) {
    const subLower = parts[1].toLowerCase();
    if (
      KNOWN_SUBCOMMANDS.has(subLower) &&
      levenshtein(coreLower, LEL_TARGET) === 1
    ) {
      return parts;
    }
  }

  return null;
}

/**
 * @param {string} line
 * @param {{ applyRecovery: (p: { taskRunId: string, threadId?: string | null }) => void }} ctx
 * @returns {Promise<{
 *   handled: boolean,
 *   replyLines?: string[],
 *   replyKind?: "agent-list",
 *   agentList?: { generatedAt: Date, rows: Array<{ checkpoint_ns: string, thread_id: string, summary: string }> },
 * }>}
 */
export async function handleLelouchLine(line, ctx) {
  const parts = parseLelouchTokens(line);
  if (!parts) {
    return { handled: false };
  }

  const sub = (parts[1] ?? "").toLowerCase();

  if (parts.length === 1 || sub === "help") {
    return { handled: true, replyLines: [HELP] };
  }

  if (sub === "agent-list") {
    const rows = await listAllCheckpointSessions();
    if (!rows.length) {
      return {
        handled: true,
        replyLines: [
          "（暂无记录：尚无 checkpoints.sqlite，或库中无 checkpoint_ns）",
        ],
      };
    }
    const generatedAt = new Date();
    return {
      handled: true,
      replyKind: "agent-list",
      agentList: {
        generatedAt,
        rows: rows.map((r) => ({
          checkpoint_ns: r.checkpoint_ns,
          thread_id: r.thread_id,
          summary: String(r.summary ?? "（无摘要）"),
        })),
      },
    };
  }

  if (sub === "recovery") {
    const ns = parts[2]?.trim();
    const threadPart = parts[3]?.trim();
    if (!ns) {
      return {
        handled: true,
        replyLines: ["用法：lelouch recovery <checkpoint_ns> [thread_id]（行首可加 /）"],
      };
    }
    ctx.applyRecovery({
      taskRunId: ns,
      threadId: threadPart ? threadPart : null,
    });
    const tidShow =
      threadPart ||
      process.env.MEMORY_THREAD_ID?.trim() ||
      "default";
    return {
      handled: true,
      replyLines: [
        `已绑定：checkpoint_ns=${ns}，thread_id=${tidShow}（仅本会话；下次普通对话起生效）`,
      ],
    };
  }

  return {
    handled: true,
    replyLines: [`未知子命令「${parts[1] ?? ""}」。输入 lelouch help`],
  };
}
