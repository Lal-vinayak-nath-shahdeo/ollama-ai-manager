import axios, { AxiosInstance } from "axios";
import { logger } from "../utils/logger.js";

interface OPConfig {
  baseUrl: string;
  apiKey: string;
  projectId: number;
}

function createClient(config: OPConfig): AxiosInstance {
  const token = Buffer.from(`apikey:${config.apiKey}`).toString("base64");
  return axios.create({
    baseURL: `${config.baseUrl}/api/v3`,
    headers: {
      Authorization: `Basic ${token}`,
      "Content-Type": "application/json",
    },
  });
}

// Cache fetched hrefs so we only call the API once per run
let _typeMap: Record<string, string> | null = null;
let _priorityMap: Record<string, string> | null = null;

/**
 * Fetch real type HREFs from your OpenProject instance.
 * Returns map like { "Task": "/api/v3/types/5", "Bug": "/api/v3/types/1", ... }
 */
export async function getTypeMap(config: OPConfig): Promise<Record<string, string>> {
  if (_typeMap) return _typeMap;
  const client = createClient(config);
  const res = await client.get("/types");
  const elements = res.data._embedded?.elements ?? [];
  _typeMap = Object.fromEntries(
    elements.map((t: { name: string; _links: { self: { href: string } } }) => [
      t.name,
      t._links.self.href,
    ])
  );
  logger.info(`Loaded ${Object.keys(_typeMap!).length} work package types from OpenProject`);
  return _typeMap!;
}

/**
 * Fetch real priority HREFs from your OpenProject instance.
 * Returns map like { "Normal": "/api/v3/priorities/8", "High": "/api/v3/priorities/9", ... }
 */
export async function getPriorityMap(config: OPConfig): Promise<Record<string, string>> {
  if (_priorityMap) return _priorityMap;
  const client = createClient(config);
  const res = await client.get("/priorities");
  const elements = res.data._embedded?.elements ?? [];
  _priorityMap = Object.fromEntries(
    elements.map((p: { name: string; _links: { self: { href: string } } }) => [
      p.name,
      p._links.self.href,
    ])
  );
  logger.info(`Loaded ${Object.keys(_priorityMap!).length} priorities from OpenProject`);
  return _priorityMap!;
}

export async function getBacklog(config: OPConfig): Promise<unknown[]> {
  const client = createClient(config);
  const res = await client.get(`/projects/${config.projectId}/work_packages?pageSize=100`);
  return res.data._embedded?.elements ?? [];
}

export async function createVersion(
  config: OPConfig,
  name: string,
  startDate: string,
  endDate: string
): Promise<{ id: number; name: string }> {
  const client = createClient(config);
  const res = await client.post(`/projects/${config.projectId}/versions`, {
    name,
    startDate,
    endDate,
    status: "open",
    sharing: "none",
  });
  logger.success(`Created sprint version: ${name} (ID: ${res.data.id})`);
  return { id: res.data.id, name: res.data.name };
}

export interface WorkPackagePayload {
  subject: string;
  description: { format: "markdown"; raw: string };
  estimatedTime: string;
  storyPoints: number;
  _links: {
    type: { href: string };
    assignee: { href: string };
    version: { href: string };
    priority: { href: string };
  };
}

export async function createWorkPackage(
  config: OPConfig,
  data: WorkPackagePayload
): Promise<{ id: number }> {
  const client = createClient(config);
  const res = await client.post(`/projects/${config.projectId}/work_packages`, data);
  return { id: res.data.id };
}

export async function patchWorkPackage(
  config: OPConfig,
  id: number,
  data: Partial<WorkPackagePayload>,
  lockVersion: number
): Promise<void> {
  const client = createClient(config);
  await client.patch(`/work_packages/${id}`, { ...data, lockVersion });
}
