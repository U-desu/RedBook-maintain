import React, { useMemo, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import TextInput from "ink-text-input";

import { createInteractiveAgent } from "../agent.js";
import { WelcomePanel } from "./components/WelcomePanel.js";
import { Message } from "./components/Message.js";

const h = React.createElement;

export function App() {
  const { exit } = useApp();

  const agent = useMemo(() => createInteractiveAgent(), []);

  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  useInput((_, key) => {
    if (key.ctrl && key.name === "c") exit();
  });

  const addMessage = (type, text, meta) => {
    setMessages((prev) => [...prev, { type, text, meta }]);
  };

  const handleSubmit = async (text) => {
    const trimmed = String(text ?? "").trim();
    if (!trimmed || loading) return;

    setInput("");
    addMessage("user", trimmed);

    setLoading(true);
    try {
      const reply = await agent.ask(trimmed);
      addMessage("assistant", reply);
    } catch (e) {
      addMessage("error", e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  const children = [];
  if (messages.length === 0) children.push(h(WelcomePanel, { key: "welcome" }));
  for (let i = 0; i < messages.length; i += 1) {
    children.push(h(Message, { key: `msg-${i}`, msg: messages[i] }));
  }
  children.push(
    h(
      Box,
      {
        key: "input",
        borderStyle: "round",
        borderColor: loading ? "gray" : "green",
        paddingX: 1,
      },
      h(Text, { color: "green" }, loading ? "⏳ " : "› "),
      h(TextInput, {
        value: input,
        onChange: setInput,
        onSubmit: handleSubmit,
        placeholder: loading ? "Agent 思考中..." : "输入需求，Enter 发送，Ctrl+C 退出",
      })
    )
  );

  return h(Box, { flexDirection: "column", padding: 1 }, ...children);
}

