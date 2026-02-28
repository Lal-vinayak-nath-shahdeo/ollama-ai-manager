import { logger } from "../utils/logger.js";

export async function waitForOllama(host: string): Promise<void> {
  while (true) {
    try {
      const res = await fetch(`${host}/api/tags`);
      if (res.ok) {
        logger.success("Ollama is online");
        return;
      }
    } catch {
      // connection refused or network error — fall through to retry
    }
    logger.warn("Ollama unavailable. Retrying in 60s...");
    await new Promise((res) => setTimeout(res, 60_000));
  }
}
