import React, { useRef, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import TextInput from "ink-text-input";

import { createInteractiveAgent } from "../agent.js";
import { handleLelouchLine } from "./lelouchCommands.js";
import { WelcomePanel } from "./components/WelcomePanel.js";
import { Message } from "./components/Message.js";
import { ThinkingIndicator } from "./components/ThinkingIndicator.js";

const h = React.createElement;

export function App() {
  const { exit } = useApp();

  const agentRef = useRef(null);
  const generatedRunIdRef = useRef(null);
  const [sessionPrefs, setSessionPrefs] = useState({
    threadId: null,
    taskRunId: null,
  });

  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  useInput((_, key) => {
    if (key.ctrl && key.name === "c") exit();
  });

  const addMessage = (type, text, meta) => {
    setMessages((prev) => [...prev, { type, text, meta }]);
  };

  function applyRecovery({ taskRunId, threadId }) {
    setSessionPrefs({
      taskRunId,
      threadId: threadId ?? null,
    });
    agentRef.current = null;
    generatedRunIdRef.current = null;
  }

  function ensureInteractiveAgent() {
    const threadId =
      sessionPrefs.threadId ??
      (process.env.MEMORY_THREAD_ID?.trim() || "default");

    let taskRunId = sessionPrefs.taskRunId;
    if (taskRunId == null || taskRunId === "") {
      if (!generatedRunIdRef.current) {
        generatedRunIdRef.current = `ui-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      }
      taskRunId = generatedRunIdRef.current;
    }

    if (!agentRef.current) {
      agentRef.current = createInteractiveAgent({ threadId, taskRunId });
    }
    return agentRef.current;
  }

  const handleSubmit = async (text) => {
    const trimmed = String(text ?? "").trim();
    if (!trimmed || loading) return;

    setInput("");
    addMessage("user", trimmed);

    try {
      const le = await handleLelouchLine(trimmed, { applyRecovery });
      if (le.handled) {
        if (le.replyKind === "agent-list" && le.agentList) {
          addMessage("assistant", "", {
            kind: "agent-list",
            generatedAt: le.agentList.generatedAt,
            rows: le.agentList.rows,
          });
        } else {
          addMessage("assistant", (le.replyLines ?? []).join("\n"));
        }
        return;
      }

      setLoading(true);
      try {
        const agent = ensureInteractiveAgent();
        const reply = await agent.ask(trimmed);
        addMessage("assistant", reply);
      } catch (e) {
        addMessage("error", e?.message ?? String(e));
      } finally {
        setLoading(false);
      }
    } catch (e) {
      addMessage("error", e?.message ?? String(e));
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
      loading
        ? h(ThinkingIndicator, { active: true })
        : h(Text, { color: "green" }, "› "),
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
