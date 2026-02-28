import { writeFileSync, readFileSync } from "fs";
import { mkdirSync } from "fs";
import path from "path";
import inquirer from "inquirer";
import chalk from "chalk";
import { SprintPlan, SprintPlanSchema } from "../schemas/workPackage.schema.js";
import { logger } from "../utils/logger.js";

const PREVIEW_PATH = path.resolve("output/dry-run-preview.json");

export async function reviewAndApprove(plan: SprintPlan): Promise<SprintPlan> {
  mkdirSync("output", { recursive: true });
  writeFileSync(PREVIEW_PATH, JSON.stringify(plan, null, 2), "utf-8");

  // Print summary
  logger.header("\n══════════════════════════════════════");
  logger.header("         SPRINT PLAN REVIEW");
  logger.header("══════════════════════════════════════");
  console.log(chalk.bold("Sprint Goal:"), chalk.cyan(plan.sprintGoal));
  console.log(chalk.bold("Total Hours:"), plan.totalEstimatedHours);
  console.log(chalk.bold("Work Packages:"), plan.workPackages.length);
  console.log(chalk.bold("Backlogged:"), plan.backloggedItems.length);
  console.log();

  plan.workPackages.forEach((wp, i) => {
    const line = `  [${i + 1}] ${wp.title} → ${wp.type} | ${wp.priority} | ${wp.estimatedHours}h | Assignee ID: ${wp.assigneeUserId}`;
    if (wp.riskFlag) {
      console.log(chalk.red(line) + chalk.bgRed.white(" ⚠ RISK"));
    } else {
      console.log(chalk.white(line));
    }
  });

  if (plan.backloggedItems.length > 0) {
    console.log(chalk.gray("\nBacklogged:"));
    plan.backloggedItems.forEach((item) => console.log(chalk.gray(`  - ${item}`)));
  }
  console.log();

  const { action } = await inquirer.prompt([
    {
      type: "list",
      name: "action",
      message: "What would you like to do?",
      choices: [
        { name: "✅ Approve and push to OpenProject", value: "approve" },
        { name: "✏️  Edit dry-run JSON and re-review", value: "edit" },
        { name: "❌ Cancel", value: "cancel" },
      ],
    },
  ]);

  if (action === "cancel") {
    logger.info("Cancelled by user.");
    process.exit(0);
  }

  if (action === "edit") {
    console.log(chalk.yellow(`\nEdit the file at: ${PREVIEW_PATH}`));
    await inquirer.prompt([
      {
        type: "input",
        name: "confirm",
        message: "Press Enter when done editing...",
      },
    ]);
    const edited = JSON.parse(readFileSync(PREVIEW_PATH, "utf-8"));
    return SprintPlanSchema.parse(edited);
  }

  return plan;
}
