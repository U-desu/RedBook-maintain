import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

import { createInteractiveAgent, runAgent } from "./agent.js";

/**
 * CLI：
 * - 传入参数：单次问答（与参考中「只跑一轮外层」等价）。
 * - 无参数且 stdin 是 TTY：交互式，每行一轮用户输入（参考 stdin 循环的常用终端形态）。
 * - 无参数且管道输入：整块 stdin 作为一条用户消息。
 */
const main = async () => {
  const argv = process.argv.slice(2).join(" ").trim();

  if (argv) {
    const { finalText } = await runAgent(argv);
    console.log("\n--- 模型最终输出 ---\n");
    console.log(finalText);
    return;
  }

  if (input.isTTY) {
    const agent = createInteractiveAgent();
    const rl = readline.createInterface({ input, output });
    console.log("交互模式：每行一条输入，Ctrl+D 结束。工具与模型配置来自 .env / config。");
    for (;;) {
      const line = await rl.question("> ");
      if (line == null) break;
      const userInput = String(line);
      if (!userInput.trim()) continue;
      const reply = await agent.ask(userInput);
      console.log(reply);
    }
    rl.close();
    return;
  }

  let buf = "";
  for await (const chunk of input) {
    buf += chunk;
  }
  const userMessage = buf.trim() || "你好";
  const { finalText } = await runAgent(userMessage);
  console.log(finalText);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
