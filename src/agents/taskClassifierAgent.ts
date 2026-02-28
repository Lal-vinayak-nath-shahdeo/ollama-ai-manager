import { askOllama } from "../api/ollama.js";
import { RawTask } from "../core/csvParser.js";
import {
  TaskClassification,
  TaskClassificationSchema,
  TaskClassificationJsonSchema,
} from "../schemas/workPackage.schema.js";

export interface ClassifiedTask extends RawTask {
  classification: TaskClassification;
}

export async function classifyTask(
  task: RawTask,
  ollamaHost: string,
  model: string,
  temperature: number
): Promise<ClassifiedTask> {
  const prompt = `Classify this task for the AuthChain project:

Title: ${task.title}
Description: ${task.description}
Type hint: ${task.type}
Priority hint: ${task.priority}
Labels/Skill: ${task.labels}
Phase hint from CSV: ${task.phase}
Rule reference: ${task.ruleReference}

Map it to the correct src/ folder, determine its build phase (1-6),
check if it is security critical, and identify any blockers.

Respond with strict JSON only.`;

  const classification = await askOllama<TaskClassification>(
    ollamaHost,
    prompt,
    TaskClassificationJsonSchema,
    model,
    temperature,
    "no_think"
  );

  const parsed = TaskClassificationSchema.parse(classification);
  return { ...task, classification: parsed };
}

export async function classifyAllTasks(
  tasks: RawTask[],
  ollamaHost: string,
  model: string,
  temperature: number
): Promise<ClassifiedTask[]> {
  return Promise.all(
    tasks.map((task) => classifyTask(task, ollamaHost, model, temperature))
  );
}
