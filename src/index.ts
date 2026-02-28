import { program } from "commander";
import chalk from "chalk";
import { readFileSync } from "fs";
import path from "path";
import { waitForOllama } from "./core/healthCheck.js";
import { parseCSV } from "./core/csvParser.js";
import { classifyAllTasks } from "./agents/taskClassifierAgent.js";
import { runPlanningAgent } from "./agents/planningAgent.js";
import { reviewAndApprove } from "./core/humanLoop.js";
import {
  createVersion,
  createWorkPackage,
  getTypeMap,
  getPriorityMap,
} from "./api/openproject.js";
import { logger } from "./utils/logger.js";

const configPath = path.resolve("config/config.json");
const config = JSON.parse(readFileSync(configPath, "utf-8"));

program
  .option("--dry-run", "Plan and preview sprint without pushing to OpenProject")
  .parse(process.argv);

const options = program.opts<{ dryRun: boolean }>();

async function main(): Promise<void> {
  logger.header("\n🤖 OpenProject AI Manager");
  logger.header("═══════════════════════════════════════\n");

  if (options.dryRun) {
    logger.warn("DRY RUN MODE — no changes will be pushed to OpenProject");
  }

  const opConfig = {
    baseUrl: config.openproject.baseUrl,
    apiKey: config.openproject.apiKey,
    projectId: config.openproject.projectId,
  };

  // 1. Health check
  await waitForOllama(config.ollama.host);

  // 2. Pre-fetch real type/priority HREFs from OpenProject (avoids hardcoded IDs)
  if (!options.dryRun) {
    logger.info("Fetching work package types and priorities from OpenProject...");
    await getTypeMap(opConfig);
    await getPriorityMap(opConfig);
  }

  // 3. Parse CSV — normalizes column names automatically
  logger.info("Parsing tasks from input/tasks.csv...");
  const rawTasks = parseCSV("input/tasks.csv");
  logger.success(`Loaded ${rawTasks.length} tasks`);

  // 4. Classify all tasks in parallel
  logger.info("Classifying tasks with LLM...");
  const classifiedTasks = await classifyAllTasks(
    rawTasks,
    config.ollama.host,
    config.ollama.classificationModel,
    config.ollama.temperature
  );

  // 5. Filter to current phase
  // Use classification phase (from LLM) OR phase field from CSV if provided
  const currentPhase = config.sprint.currentPhase;
  const phase1Tasks = classifiedTasks.filter((t) => {
    const csvPhase = t.phase ? parseInt(t.phase, 10) : null;
    return (csvPhase ?? t.classification.phase) === currentPhase;
  });
  const deferredCount = classifiedTasks.length - phase1Tasks.length;

  logger.success(`Phase ${currentPhase} tasks: ${phase1Tasks.length}`);
  if (deferredCount > 0) {
    logger.info(`${deferredCount} tasks deferred to future phases`);
  }

  // 6. Run planning agent
  logger.info("Running planning agent (this may take a moment)...");
  const plan = await runPlanningAgent(
    phase1Tasks,
    config.developers,
    config.sprint,
    config.ollama.host,
    config.ollama.planningModel,
    config.ollama.temperature
  );

  logger.success(`Sprint plan generated: ${plan.workPackages.length} work packages`);

  // 7. Human approval
  const approvedPlan = await reviewAndApprove(plan);

  // 8. Dry run exit
  if (options.dryRun) {
    logger.success("Dry-run complete. Plan saved to output/dry-run-preview.json");
    process.exit(0);
  }

  // 9. Create sprint version
  logger.info("Creating sprint version in OpenProject...");
  const version = await createVersion(
    opConfig,
    config.sprint.name,
    config.sprint.startDate,
    config.sprint.endDate
  );

  // 10. Fetch real type/priority maps (already cached from step 2)
  const typeMap = await getTypeMap(opConfig);
  const priorityMap = await getPriorityMap(opConfig);

  // Fallback chains for type/priority lookup
  function resolveTypeHref(type: string): string {
    // Try exact match first, then common aliases
    return (
      typeMap[type] ??
      typeMap["Task"] ??
      Object.values(typeMap)[0] ??
      ""
    );
  }

  function resolvePriorityHref(priority: string): string {
    return (
      priorityMap[priority] ??
      priorityMap["Normal"] ??
      Object.values(priorityMap)[0] ??
      ""
    );
  }

  // 11. Push work packages
  logger.info(`Pushing ${approvedPlan.workPackages.length} work packages...`);

  for (const wp of approvedPlan.workPackages) {
    const descriptionMd = [
      wp.description,
      "",
      "## Acceptance Criteria",
      wp.acceptanceCriteria,
      wp.riskFlag ? "\n> ⚠️ **RISK FLAG**: This task involves security-critical code." : "",
    ]
      .filter(Boolean)
      .join("\n");

    const typeHref = resolveTypeHref(wp.type);
    const priorityHref = resolvePriorityHref(wp.priority);

    if (!typeHref) {
      logger.warn(`No type href found for "${wp.type}" — skipping: ${wp.title}`);
      continue;
    }

    try {
      const created = await createWorkPackage(opConfig, {
        subject: wp.title,
        description: { format: "markdown", raw: descriptionMd },
        estimatedTime: `PT${wp.estimatedHours}H`,
        storyPoints: wp.storyPoints,
        _links: {
          type: { href: typeHref },
          assignee: { href: `/api/v3/users/${wp.assigneeUserId}` },
          version: { href: `/api/v3/versions/${version.id}` },
          priority: { href: priorityHref },
        },
      });

      if (wp.riskFlag) {
        logger.risk(`Created WP #${created.id}: ${wp.title}`);
      } else {
        logger.success(`Created WP #${created.id}: ${wp.title}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to create: ${wp.title} — ${msg}`);
    }
  }

  logger.header(`\n✅ Sprint "${approvedPlan.sprintGoal}" pushed to OpenProject!`);
}

main().catch((err) => {
  logger.error(`Fatal: ${(err as Error).message}`);
  process.exit(1);
});
