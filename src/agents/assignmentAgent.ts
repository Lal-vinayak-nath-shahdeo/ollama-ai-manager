import { askOllama } from "../api/ollama.js";
import { WorkPackage, WorkPackageSchema, WorkPackageJsonSchema } from "../schemas/workPackage.schema.js";

interface Developer {
  name: string;
  openProjectUserId: number;
  weeklyHours: number;
  skills: string[];
  leavedays: string[];
}

interface AssignmentInput {
  workPackage: Omit<WorkPackage, "assigneeUserId">;
  developers: Developer[];
  currentAssignmentHours: Record<number, number>; // userId → hours already assigned
  sprintCapacityHours: number;
}

/**
 * assignmentAgent — reassigns a single work package to the best available developer.
 * Uses qwen2.5-coder:1.5b (/no_think) for fast skill-match decisions.
 * Called when the human edits the dry-run JSON and triggers re-review,
 * or when planningAgent leaves assigneeUserId as 0 (unresolved).
 */
export async function resolveAssignment(
  input: AssignmentInput,
  ollamaHost: string,
  model: string,
  temperature: number
): Promise<WorkPackage> {
  const devSummary = input.developers
    .map((d) => {
      const assigned = input.currentAssignmentHours[d.openProjectUserId] ?? 0;
      const remaining = d.weeklyHours - assigned;
      return `- ID ${d.openProjectUserId} | ${d.name} | skills: ${d.skills.join(", ")} | remaining capacity: ${remaining}h | leave: ${d.leavedays.length > 0 ? d.leavedays.join(", ") : "none"}`;
    })
    .join("\n");

  const wp = input.workPackage;

  const prompt = `Assign this work package to the best developer.

WORK PACKAGE:
  Title: ${wp.title}
  Type: ${wp.type}
  Priority: ${wp.priority}
  Estimated Hours: ${wp.estimatedHours}
  Risk Flag: ${wp.riskFlag}
  Labels/Folder hint: ${wp.description}

AVAILABLE DEVELOPERS:
${devSummary}

RULES:
- If riskFlag is true, assign ONLY to the developer with security-related skills (crypto, auth, JWT)
- Never assign if developer has less remaining capacity than estimatedHours
- Never assign >50% of total sprint capacity (${input.sprintCapacityHours}h) to one developer
- Choose best skill match otherwise

Return the full work package JSON with assigneeUserId filled in. Strict JSON only.`;

  const result = await askOllama<WorkPackage>(
    ollamaHost,
    prompt,
    WorkPackageJsonSchema,
    model,
    temperature,
    "no_think"
  );

  return WorkPackageSchema.parse(result);
}
