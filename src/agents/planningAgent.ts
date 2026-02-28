import { askOllama } from "../api/ollama.js";
import {
  SprintPlan,
  SprintPlanSchema,
  SprintPlanJsonSchema,
} from "../schemas/workPackage.schema.js";

interface Developer {
  name: string;
  openProjectUserId: number;
  weeklyHours: number;
  skills: string[];
  leavedays: string[];
}

interface SprintConfig {
  name: string;
  startDate: string;
  endDate: string;
  totalCapacityHours: number;
  currentPhase: number;
}

interface ClassifiedTask {
  title: string;
  description: string;
  type: string;
  priority: string;
  labels: string;
  classification: {
    folder: string;
    phase: number;
    isSecurityCritical: boolean;
    suggestedType: string;
    suggestedPriority: string;
    blockedBy: string[];
  };
}

export async function runPlanningAgent(
  tasks: ClassifiedTask[],
  developers: Developer[],
  sprint: SprintConfig,
  ollamaHost: string,
  model: string,
  temperature: number
): Promise<SprintPlan> {
  const devSummary = developers
    .map(
      (d) =>
        `- ${d.name} (ID: ${d.openProjectUserId}): ${d.weeklyHours}h/week, skills: ${d.skills.join(", ")}, leave days: ${d.leavedays.length > 0 ? d.leavedays.join(", ") : "none"}`
    )
    .join("\n");

  const taskSummary = tasks
    .map(
      (t, i) =>
        `${i + 1}. [${t.classification.suggestedType}] ${t.title}
   Description: ${t.description}
   Folder: ${t.classification.folder}
   Phase: ${t.classification.phase}
   Security Critical: ${t.classification.isSecurityCritical}
   Suggested Priority: ${t.classification.suggestedPriority}
   Blocked by: ${t.classification.blockedBy.length > 0 ? t.classification.blockedBy.join(", ") : "none"}`
    )
    .join("\n\n");

  const prompt = `Plan Sprint "${sprint.name}" for the AuthChain project.

SPRINT DETAILS:
- Dates: ${sprint.startDate} to ${sprint.endDate}
- Total capacity: ${sprint.totalCapacityHours} hours
- Current phase: ${sprint.currentPhase}

DEVELOPMENT TEAM:
${devSummary}

TASKS TO PLAN:
${taskSummary}

RULES:
1. Only include Phase ${sprint.currentPhase} tasks in this sprint — backlog all others
2. Security tasks (crypto/, session/, JWT) → assign to most senior/experienced dev
3. Estimate security code at 2-3× normal time
4. Never assign >50% of total capacity to one developer
5. Set riskFlag:true for any task involving: crypto, session, JWT, password, tokens
6. Set storyPoints based on complexity (1=trivial, 3=small, 5=medium, 8=large, 13=xlarge)
7. Write clear acceptance criteria for each work package
8. Items that don't fit capacity go to backloggedItems

Return strict JSON matching the SprintPlan schema. No markdown, no explanation.`;

  const plan = await askOllama<SprintPlan>(
    ollamaHost,
    prompt,
    SprintPlanJsonSchema,
    model,
    temperature,
    "think"
  );

  return SprintPlanSchema.parse(plan);
}
