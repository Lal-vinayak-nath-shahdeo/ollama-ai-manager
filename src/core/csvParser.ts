import { readFileSync } from "fs";
import { parse } from "csv-parse/sync";

export interface RawTask {
  title: string;
  description: string;
  type: string;
  priority: string;
  labels: string;
  phase: string;
  estimatedHours: string;
  sprintHint: string;
  parentSubject: string;
  ruleReference: string;
}

// Normalize CSV column names to internal field names regardless of input format
function normalizeRow(row: Record<string, string>): RawTask {
  return {
    // Support both "Subject" (authchain CSV) and "title" (example CSV)
    title:          row["Subject"]        ?? row["title"]        ?? "",
    description:    row["Description"]    ?? row["description"]  ?? "",
    type:           row["Type"]           ?? row["type"]         ?? "Task",
    priority:       row["Priority"]       ?? row["priority"]     ?? "Normal",
    labels:         row["SkillTag"]       ?? row["labels"]       ?? "",
    phase:          row["Phase"]          ?? row["phase"]        ?? "",
    estimatedHours: row["EstimatedHours"] ?? row["estimatedHours"] ?? "",
    sprintHint:     row["Sprint"]         ?? row["sprint"]       ?? "",
    parentSubject:  row["ParentSubject"]  ?? row["parentSubject"] ?? "",
    ruleReference:  row["RuleReference"]  ?? row["ruleReference"] ?? "",
  };
}

export function parseCSV(filePath: string): RawTask[] {
  const content = readFileSync(filePath, "utf-8");
  const raw = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];
  return raw.map(normalizeRow);
}
