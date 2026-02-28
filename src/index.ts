import { program } from "commander";
import chalk from "chalk";
import { createRequire } from "module";
import { readFileSync } from "fs";
import path from "path";
import { waitForOllama } from "./core/healthCheck.js";
import { parseCSV } from "./core/csvParser.js";
import { classifyAllTasks } from "./agents/taskClassifierAgent.js";
import { runPlanningAgent } from "./agents/planningAgent.js";
import { reviewAndApprove } from "./core/humanLoop.js";
import { createVersion, createWorkPackage } from "./api/openproject.js";
import { logger } from "./utils/logger.js";

// Load config
const configPath = path.resolve("config/config.json");
const config = JSON.parse(readFileSync(configPath, "utf-8"));

// CLI flags
program
  .option("--dry-run", "Plan and preview sprint without pushing to OpenProject")
  .parse(process.argv);

const options = program.opts<{ dryRun: boolean }>();

// Priority href map for OpenProject API
const PRIORITY_HREFS: Record<string, string> = {
  Low: "/api/v3/priorities/1",
  Normal: "/api/v3/priorities/2",
  High: "/api/v3/priorities/3",
  Urgent: "/api/v3/priorities/4",
};

const TYPE_HREFS: Record<string, string> = {
  Bug: "/api/v3/types/1",
  Feature: "/api/v3/types/2",
  Task: "/api/v3/types/3",
  Milestone: "/api/v3/types/4",
};

async function main(): Promise<void> {
  logger.header("\n🤖 OpenProject AI Manager");
  logger.header("═══════════════════════════════════════\n");

  if (options.dryRun) {
    logger.warn("DRY RUN MODE — no changes will be pushed to OpenProject");
  }

  // 1. Health check
  await waitForOllama(config.ollama.host);

  // 2. Parse CSV
  logger.info("Parsing tasks from input/tasks.csv...");
  const rawTasks = parseCSV("input/tasks.csv");
  logger.success(`Loaded ${rawTasks.length} tasks`);

  // 3. Classify all tasks in parallel
  logger.info("Classifying tasks with LLM...");
  const classifiedTasks = await classifyAllTasks(
    rawTasks as any,
    config.ollama.host,
    config.ollama.classificationModel,
    config.ollama.temperature
  );

  // 4. Filter to current phase
  const phase1Tasks = classifiedTasks.filter(
    (t) => t.classification.phase === config.sprint.currentPhase
  );
  const deferredCount = classifiedTasks.length - phase1Tasks.length;

  logger.success(`Phase ${config.sprint.currentPhase} tasks: ${phase1Tasks.length}`);
  if (deferredCount > 0) {
    logger.info(`${deferredCount} tasks deferred to future phases`);
  }

  // 5. Run planning agent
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

  // 6. Human-in-the-loop approval
  const approvedPlan = await reviewAndApprove(plan);

  // 7. Dry run exit
  if (options.dryRun) {
    logger.success("Dry-run complete. Plan saved to output/dry-run-preview.json");
    process.exit(0);
  }

  // 8. Create sprint version in OpenProject
  logger.info("Creating sprint version in OpenProject...");
  const opConfig = {
    baseUrl: config.openproject.baseUrl,
    apiKey: config.openproject.apiKey,
    projectId: config.openproject.projectId,
  };

  const version = await createVersion(
    opConfig,
    config.sprint.name,
    config.sprint.startDate,
    config.sprint.endDate
  );

  // 9. Push work packages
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

    try {
      const created = await createWorkPackage(opConfig, {
        subject: wp.title,
        description: { format: "markdown", raw: descriptionMd },
        estimatedTime: `PT${wp.estimatedHours}H`,
        storyPoints: wp.storyPoints,
        _links: {
          type: { href: TYPE_HREFS[wp.type] ?? TYPE_HREFS["Task"] },
          assignee: { href: `/api/v3/users/${wp.assigneeUserId}` },
          version: { href: `/api/v3/versions/${version.id}` },
          priority: { href: PRIORITY_HREFS[wp.priority] ?? PRIORITY_HREFS["Normal"] },
        },
      });

      if (wp.riskFlag) {
        logger.risk(`Created WP #${created.id}: ${wp.title}`);
      } else {
        logger.success(`Created WP #${created.id}: ${wp.title}`);
      }
    } catch (err) {
      logger.error(`Failed to create: ${wp.title} — ${(err as Error).message}`);
    }
  }

  logger.header(`\n✅ Sprint "${approvedPlan.sprintGoal}" pushed to OpenProject!`);
}

main().catch((err) => {
  logger.error(`Fatal: ${(err as Error).message}`);
  process.exit(1);
});
