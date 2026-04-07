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
      "短期记忆：thread_id 固定；每次发送默认生成新的 checkpoint_ns（任务隔离）。"
    )
  );
}

