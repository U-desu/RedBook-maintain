import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

import {
  mapChatMessagesToStoredMessages,
  mapStoredMessagesToChatMessages,
} from "@langchain/core/messages";
import Database from "better-sqlite3";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";

import { memoryDir } from "../paths.js";
import { LogEvent, logger } from "../logger.js";

const dbPath = join(memoryDir, "checkpoints.sqlite");

function ensureMemoryDir() {
  if (!existsSync(memoryDir)) {
    mkdirSync(memoryDir, { recursive: true });
  }
}

/** 单进程内复用同一个 SQLite 连接，避免并发打开导致 SQLITE_BUSY */
let saverSingleton = null;

/**
 * 短期记忆（Short-term memory）
 *
 * - 使用 `@langchain/langgraph-checkpoint-sqlite` 将「整段 messages 历史」作为一个 checkpoint 落库。
 * - 交互式会话用固定 threadId，启动时取最新 checkpoint 恢复历史；每轮 ask 后覆盖写入新 checkpoint。
 *
 * 注意：这是“短期记忆”（最近一次会话的完整历史），不做摘要/检索/长期记忆分层。
 */
export class SqliteShortTermMemory {
  /** @type {SqliteSaver | null} */
  saver = null;

  /**
   * 不同 checkpoint_ns 的 parent 链各自独立，因此 lastConfig 也需要按 ns 分开维护。
   * @type {Map<string, import("@langchain/core/runnables").RunnableConfig>}
   */
  lastConfigByNs = new Map();

  /** @type {string} */
  threadId;

  /** @type {string} */
  checkpointNs;

  constructor(threadId, checkpointNs) {
    this.threadId = threadId;
    this.checkpointNs = checkpointNs;
  }

  /**
   * 切换当前任务的命名空间（同一 thread_id 内隔离不同任务）。
   * @param {string} nextNs
   */
  setCheckpointNs(nextNs) {
    this.checkpointNs = String(nextNs ?? "").trim();
  }

  getSaver() {
    if (!saverSingleton) {
      ensureMemoryDir();
      const db = new Database(dbPath, { timeout: 10_000 });
      saverSingleton = new SqliteSaver(db);
    }
    this.saver = saverSingleton;
    return saverSingleton;
  }

  /**
   * 读取当前 threadId 的最新 messages（若不存在则返回 null）。
   * @returns {Promise<import("@langchain/core/messages").BaseMessage[] | null>}
   */
  async loadMessages() {
    const saver = this.getSaver();
    const ns = this.checkpointNs || "";
    const baseConfig = {
      configurable: {
        thread_id: this.threadId,
        checkpoint_ns: ns,
      },
    };
    const tuple = await saver.getTuple(baseConfig);
    if (!tuple?.checkpoint) {
      logger.info(LogEvent.MEMORY_LOAD, {
        threadId: this.threadId,
        checkpointNs: ns,
        命中: false,
      });
      this.lastConfigByNs.set(ns, baseConfig);
      return null;
    }

    const stored = tuple.checkpoint.channel_values?.messages;
    const messages = Array.isArray(stored)
      ? mapStoredMessagesToChatMessages(stored)
      : null;

    this.lastConfigByNs.set(ns, tuple.config ?? baseConfig);

    logger.info(LogEvent.MEMORY_LOAD, {
      threadId: this.threadId,
      checkpointNs: ns,
      命中: true,
      messageCount: messages?.length ?? 0,
      checkpointId: tuple.checkpoint.id,
    });

    return messages;
  }

  /**
   * 将 messages 历史落库到 SQLite（覆盖式：每次保存都生成新 checkpoint，并自动串联 parent_checkpoint_id）。
   * @param {import("@langchain/core/messages").BaseMessage[]} messages
   */
  async saveMessages(messages) {
    const saver = this.getSaver();
    ensureMemoryDir();
    const ns = this.checkpointNs || "";

    const storedMessages = mapChatMessagesToStoredMessages(messages);
    const checkpoint = {
      v: 4,
      id: randomUUID(),
      ts: new Date().toISOString(),
      channel_values: {
        messages: storedMessages,
      },
      channel_versions: {
        messages: 1,
      },
      versions_seen: {},
    };

    const metadata = {
      source: "update",
      step: 0,
      parents: {},
    };

    const baseConfig =
      this.lastConfigByNs.get(ns) ??
      ({
        configurable: {
          thread_id: this.threadId,
          checkpoint_ns: ns,
        },
      });

    const nextConfig = await saver.put(baseConfig, checkpoint, metadata);
    this.lastConfigByNs.set(ns, nextConfig);

    logger.info(LogEvent.MEMORY_SAVE, {
      threadId: this.threadId,
      checkpointNs: ns,
      messageCount: messages.length,
      checkpointId: checkpoint.id,
      dbPath,
    });
  }
}

