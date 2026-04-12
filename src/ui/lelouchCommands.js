import {
  formatAgentListLine,
  listAllCheckpointSessions,
} from "../memory/sessionCatalog.js";

const HELP = `Lelouch（不走 LLM、不写 checkpoint）：
  /lelouch help
  /lelouch agent-list
  /lelouch recovery <checkpoint_ns> [thread_id]

recovery：绑定本会话 checkpoint_ns（对应 MEMORY_TASK_RUN_ID），可选 thread_id；首次普通对话起加载该历史并只写入该 ns。`;

/**
 * @param {string} line
 * @param {{ applyRecovery: (p: { taskRunId: string, threadId?: string | null }) => void }} ctx
 * @returns {Promise<{ handled: boolean, replyLines?: string[] }>}
 */
export async function handleLelouchLine(line, ctx) {
  const t = String(line ?? "").trim();
  if (!t.startsWith("/lelouch")) {
    return { handled: false };
  }

  const parts = t.split(/\s+/).filter(Boolean);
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
    return {
      handled: true,
      replyLines: [rows.map((r) => formatAgentListLine(r)).join("\n")],
    };
  }

  if (sub === "recovery") {
    const ns = parts[2]?.trim();
    const threadPart = parts[3]?.trim();
    if (!ns) {
      return {
        handled: true,
        replyLines: ["用法：/lelouch recovery <checkpoint_ns> [thread_id]"],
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
    replyLines: [`未知子命令「${parts[1] ?? ""}」。输入 /lelouch help`],
  };
}
