import { askOllama } from "../api/ollama.js";
import {
  SprintPlan,
  SprintPlanSchema,
  SprintPlanJsonSchema,
} from "../schemas/workPackage.schema.js";
import { logger } from "../utils/logger.js";

interface ReviewFeedback {
  approved: boolean;
  issues: string[];
  revisedPlan?: SprintPlan;
}

/**
 * reviewAgent — performs an automated pre-push sanity check on the sprint plan.
 * Runs AFTER human approval but BEFORE OpenProject writes.
 * Uses qwen3:8b (/think) to reason through capacity, risk, and phase compliance.
 * If issues are found, it returns a revised plan for human re-review.
 */
export async function reviewSprintPlan(
  plan: SprintPlan,
  totalCapacityHours: number,
  currentPhase: number,
  ollamaHost: string,
  model: string,
  temperature: number
): Promise<ReviewFeedback> {
  const prompt = `Review this sprint plan for the AuthChain project and identify any issues.

SPRINT PLAN:
${JSON.stringify(plan, null, 2)}

CONSTRAINTS TO CHECK:
1. Total estimated hours must not exceed sprint capacity of ${totalCapacityHours}h
2. No single developer should have >50% of total capacity (>${totalCapacityHours / 2}h)
3. All work packages must be Phase ${currentPhase} tasks only
4. Tasks with riskFlag:true must have security-aware acceptance criteria
5. No work package should have estimatedHours < 1 or > 100
6. sprintGoal must be specific and measurable, not vague

Return strict JSON:
{
  "approved": true/false,
  "issues": ["list of issues found, empty array if none"],
  "revisedPlan": <full SprintPlan with fixes applied, or null if approved>
}`;

  const raw = await askOllama<{
    approved: boolean;
    issues: string[];
    revisedPlan: SprintPlan | null;
  }>(
    ollamaHost,
    prompt,
    {
      type: "object",
      properties: {
        approved: { type: "boolean" },
        issues: { type: "array", items: { type: "string" } },
        revisedPlan: SprintPlanJsonSchema,
      },
      required: ["approved", "issues"],
    },
    model,
    temperature,
    "think"
  );

  if (!raw.approved && raw.issues.length > 0) {
    logger.warn("Review agent found issues:");
    raw.issues.forEach((issue) => logger.warn(`  • ${issue}`));
  }

  return {
    approved: raw.approved,
    issues: raw.issues,
    revisedPlan: raw.revisedPlan ? SprintPlanSchema.parse(raw.revisedPlan) : undefined,
  };
}
