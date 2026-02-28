import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

// OpenProject work package types — extended to match authchain CSV
export const WorkPackageSchema = z.object({
  title: z.string(),
  description: z.string(),
  type: z.enum(["Bug", "Feature", "Task", "Milestone", "Epic", "User Story"]),
  priority: z.enum(["Low", "Normal", "High", "Urgent"]),
  estimatedHours: z.number().int().min(1).max(100),
  assigneeUserId: z.number().int(),
  sprintVersion: z.string(),
  storyPoints: z.number().int().min(1),
  acceptanceCriteria: z.string(),
  riskFlag: z.boolean(),
});

export const SprintPlanSchema = z.object({
  sprintGoal: z.string(),
  totalEstimatedHours: z.number(),
  workPackages: z.array(WorkPackageSchema),
  backloggedItems: z.array(z.string()),
});

export const TaskClassificationSchema = z.object({
  folder: z.string(),
  phase: z.number().int().min(1).max(6),
  isSecurityCritical: z.boolean(),
  suggestedType: z.enum(["Bug", "Feature", "Task", "Milestone", "Epic", "User Story"]),
  suggestedPriority: z.enum(["Low", "Normal", "High", "Urgent"]),
  blockedBy: z.array(z.string()),
});

export type WorkPackage = z.infer<typeof WorkPackageSchema>;
export type SprintPlan = z.infer<typeof SprintPlanSchema>;
export type TaskClassification = z.infer<typeof TaskClassificationSchema>;

export const WorkPackageJsonSchema = zodToJsonSchema(WorkPackageSchema, "WorkPackage");
export const SprintPlanJsonSchema = zodToJsonSchema(SprintPlanSchema, "SprintPlan");
export const TaskClassificationJsonSchema = zodToJsonSchema(TaskClassificationSchema, "TaskClassification");
