import { Ollama } from "ollama";
import { readFileSync } from "fs";
import path from "path";
import { logger } from "../utils/logger.js";

let _client: Ollama | null = null;
let _projectContext: string | null = null;

function getClient(host: string): Ollama {
  if (!_client) {
    _client = new Ollama({ host });
  }
  return _client;
}

function getProjectContext(): string {
  if (!_projectContext) {
    const contextPath = path.resolve("config/authchain-context.md");
    _projectContext = readFileSync(contextPath, "utf-8");
  }
  return _projectContext;
}

export async function askOllama<T>(
  host: string,
  userPrompt: string,
  schema: object,
  model: string,
  temperature: number,
  thinkingMode: "think" | "no_think"
): Promise<T> {
  const client = getClient(host);
  const systemPrompt = getProjectContext();
  const prefixedPrompt = `/${thinkingMode}\n\n${userPrompt}`;

  logger.info(`Calling Ollama model: ${model} [${thinkingMode}]`);

  const response = await client.chat({
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: prefixedPrompt },
    ],
    format: schema,
    options: {
      temperature,
      num_ctx: 8192,
    },
  });

  const content = response.message.content;
  return JSON.parse(content) as T;
}
