import React from "react";
import { Box, Text } from "ink";

const h = React.createElement;

export function WelcomePanel() {
  return h(
    Box,
    {
      flexDirection: "column",
      paddingBottom: 1,
    },
    h(Text, { bold: true }, "RedBook Agent"),
    h(
      Text,
      { dimColor: true },
      "输入需求，Enter 发送，Ctrl+C 退出。"
    ),
    h(
      Text,
      { dimColor: true },
      "短期记忆：首次真正对话才连库；lelouch agent-list 只读（行首 / 可省略）；recovery <ns> 绑定后再聊。"
    )
  );
}

