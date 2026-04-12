import Database from "better-sqlite3";
import { join } from "node:path";

import { memoryDir } from "../paths.js";

const dbPath = join(memoryDir, "checkpoints.sqlite");

/**
 * @param {unknown[]} storedMessages
 * @returns {string}
 */
function firstHumanSummary(storedMessages) {
  if (!Array.isArray(storedMessages)) return "（无摘要）";
  for (const m of storedMessages) {
    if (m && typeof m === "object" && m.type === "human" && m.data && typeof m.data === "object") {
      const c = m.data.content;
      const text =
        typeof c === "string"
          ? c
          : Array.isArray(c)
            ? c.map((x) => (typeof x === "string" ? x : x?.text ?? "")).join("")
            : "";
      const oneLine = String(text).replace(/\s+/g, " ").trim();
      if (oneLine) {
        return oneLine;
      }
    }
  }
  return "（无摘要）";
}

/**
 * 只读：枚举库中 (thread_id, checkpoint_ns)，摘要取该组 checkpoint JSON 中 ts 最大的一条。
 *
 * @returns {Promise<Array<{ thread_id: string, checkpoint_ns: string, summary: string }>>}
 */
export async function listAllCheckpointSessions() {
  let db;
  try {
    db = new Database(dbPath, { readonly: true, fileMustExist: true });
  } catch {
    return [];
  }

  try {
    const pairs = db
      .prepare(
        `SELECT DISTINCT thread_id, checkpoint_ns FROM checkpoints WHERE checkpoint_ns != '' ORDER BY thread_id, checkpoint_ns`
      )
      .all();

    const stmt = db.prepare(
      `SELECT CAST(checkpoint AS TEXT) AS cj FROM checkpoints WHERE thread_id = ? AND checkpoint_ns = ?`
    );

    const out = [];
    for (const { thread_id: tid, checkpoint_ns: ns } of pairs) {
      const rows = stmt.all(tid, ns);
      let best = null;
      let bestTs = "";
      for (const { cj } of rows) {
        try {
          const j = JSON.parse(cj);
          const ts = typeof j.ts === "string" ? j.ts : "";
          if (ts >= bestTs) {
            bestTs = ts;
            best = j;
          }
        } catch {
          /* skip */
        }
      }
      const messages = best?.channel_values?.messages;
      out.push({
        thread_id: tid,
        checkpoint_ns: ns,
        summary: firstHumanSummary(messages),
      });
    }

    return out;
  } finally {
    db.close();
  }
}

/**
 * @param {Date} [now]
 * @returns {string} `yyyy-MM-dd HH:mm:ss`
 */
export function formatAgentListDateStamp(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = now.getFullYear();
  const MM = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const HH = pad(now.getHours());
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  return `${yyyy}-${MM}-${dd} ${HH}:${mm}:${ss}`;
}

/**
 * date-{yyyy-MM-dd HH:mm:ss}-对话概要-id-{checkpoint_ns}
 *
 * @param {{ thread_id: string, checkpoint_ns: string, summary: string }} row
 * @param {Date} [now]
 */
export function formatAgentListLine(row, now = new Date()) {
  const stamp = formatAgentListDateStamp(now);
  const safe = String(row.summary ?? "（无摘要）").replace(/\|/g, " ");
  return `date-${stamp}-对话概要-id-${row.checkpoint_ns} thread=${row.thread_id} ${safe}`;
}
