import React from "react";
import { Box, Text } from "ink";

const h = React.createElement;

const TYPE_STYLE = {
  user: { label: "你", color: "green", borderColor: "green" },
  assistant: { label: "Agent", color: "cyan", borderColor: "cyan" },
  system: { label: "系统", color: "gray", borderColor: "gray" },
  error: { label: "错误", color: "red", borderColor: "red" },
};

export function Message({ msg }) {
  const style = TYPE_STYLE[msg.type] ?? TYPE_STYLE.assistant;
  const text = String(msg.text ?? "");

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
      msg.meta
        ? h(Text, { dimColor: true }, `(${msg.meta})`)
        : null
    ),
    h(Text, {}, text)
  );
}

