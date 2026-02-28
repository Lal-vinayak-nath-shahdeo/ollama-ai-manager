import chalk from "chalk";

export const logger = {
  info: (msg: string) => console.log(chalk.blue("ℹ"), msg),
  success: (msg: string) => console.log(chalk.green("✓"), msg),
  warn: (msg: string) => console.log(chalk.yellow("⚠"), msg),
  error: (msg: string) => console.log(chalk.red("✗"), msg),
  header: (msg: string) => console.log(chalk.bold.cyan(msg)),
  risk: (msg: string) => console.log(chalk.bgRed.white("⚠ RISK"), chalk.red(msg)),
};
