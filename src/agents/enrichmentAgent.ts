import { askOllama } from "../api/ollama.js";
import { WorkPackage, WorkPackageSchema, WorkPackageJsonSchema } from "../schemas/workPackage.schema.js";

interface BacklogItem {
  id: number;
  subject: string;
  description?: string;
  status: string;
  type: string;
}

/**
 * enrichmentAgent — enriches a work package using existing OpenProject backlog context.
 * Prevents duplicate work packages and improves acceptance criteria by referencing
 * what already exists in the project.
 * Uses qwen2.5-coder:1.5b (/no_think) for fast enrichment decisions.
 */
export async function enrichWorkPackage(
  workPackage: WorkPackage,
  backlog: BacklogItem[],
  ollamaHost: string,
  model: string,
  temperature: number
): Promise<{ enriched: WorkPackage; isDuplicate: boolean; duplicateOfId?: number }> {
  const backlogSummary =
    backlog.length === 0
      ? "No existing backlog items."
      : backlog
          .slice(0, 50) // cap at 50 to stay within context
          .map((b) => `- [#${b.id}] (${b.type}/${b.status}) ${b.subject}`)
          .join("\n");

  const prompt = `You are enriching a work package for the AuthChain project.

PROPOSED WORK PACKAGE:
  Title: ${workPackage.title}
  Description: ${workPackage.description}
  Type: ${workPackage.type}
  Priority: ${workPackage.priority}
  Acceptance Criteria: ${workPackage.acceptanceCriteria}

EXISTING BACKLOG (check for duplicates):
${backlogSummary}

TASKS:
1. Check if this work package is a duplicate of any backlog item. If yes, set isDuplicate=true and duplicateOfId to the existing item's ID.
2. If not a duplicate, improve the description and acceptance criteria using project context.
3. Return the full enriched work package JSON.

Return strict JSON: { isDuplicate: boolean, duplicateOfId?: number, enriched: WorkPackage }`;

  const raw = await askOllama<{
    isDuplicate: boolean;
    duplicateOfId?: number;
    enriched: WorkPackage;
  }>(
    ollamaHost,
    prompt,
    {
      type: "object",
      properties: {
        isDuplicate: { type: "boolean" },
        duplicateOfId: { type: "number" },
        enriched: WorkPackageJsonSchema,
      },
      required: ["isDuplicate", "enriched"],
    },
    model,
    temperature,
    "no_think"
  );

  const enriched = WorkPackageSchema.parse(raw.enriched);
  return {
    enriched,
    isDuplicate: raw.isDuplicate,
    duplicateOfId: raw.duplicateOfId,
  };
}
