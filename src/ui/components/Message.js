import React from "react";
import { Box, Text } from "ink";

import { formatAgentListDateStamp } from "../../memory/sessionCatalog.js";

const h = React.createElement;

const TYPE_STYLE = {
  user: { label: "你", color: "green", borderColor: "green" },
  assistant: { label: "Agent", color: "cyan", borderColor: "cyan" },
  system: { label: "系统", color: "gray", borderColor: "gray" },
  error: { label: "错误", color: "red", borderColor: "red" },
};

/**
 * @param {{ generatedAt: Date, rows: Array<{ checkpoint_ns: string, thread_id: string, summary: string }> }} props
 */
function AgentListMessage({ generatedAt, rows }) {
  const stamp = formatAgentListDateStamp(generatedAt);
  const blocks = [];
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    blocks.push(
      h(
        Box,
        {
          key: `al-${i}`,
          flexDirection: "column",
          marginBottom: i < rows.length - 1 ? 1 : 0,
        },
        h(
          Box,
          {},
          h(Text, { dimColor: true }, `date-${stamp}-`),
          h(Text, {}, "对话概要-id-"),
          h(Text, { color: "magenta" }, r.checkpoint_ns)
        ),
        h(
          Text,
          { dimColor: true, color: "gray" },
          `thread=${r.thread_id}`
        ),
        h(Text, { dimColor: true }, "对话概要"),
        h(Text, { color: "white" }, r.summary ?? "")
      )
    );
  }
  return h(Box, { flexDirection: "column" }, ...blocks);
}

export function Message({ msg }) {
  const style = TYPE_STYLE[msg.type] ?? TYPE_STYLE.assistant;
  const text = String(msg.text ?? "");
  const meta = msg.meta;
  const isAgentList =
    meta &&
    typeof meta === "object" &&
    meta.kind === "agent-list" &&
    meta.generatedAt &&
    Array.isArray(meta.rows);

  const metaHint =
    meta != null &&
    typeof meta !== "object" &&
    String(meta).length > 0
      ? String(meta)
      : null;

  return h(
    Box,
    {
      flexDirection: "column",
      borderStyle: "round",
      borderColor: style.borderColor,
      paddingX: 1,
      paddingY: 0,
      marginBottom: 1,
    },
    h(
      Box,
      { marginBottom: 0 },
      h(Text, { color: style.color, bold: true }, `${style.label} `),
      metaHint
        ? h(Text, { dimColor: true }, `(${metaHint})`)
        : null
    ),
    isAgentList
      ? h(AgentListMessage, {
          generatedAt: meta.generatedAt,
          rows: meta.rows,
        })
      : h(Text, {}, text)
  );
}
