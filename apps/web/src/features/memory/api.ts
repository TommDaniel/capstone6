import type { Memory, MemoryInput } from "@colmeia/contracts";
import { apiGet, apiSend } from "@/lib/api";

export const memoryKeys = {
  byAgent: (slug: string) => ["memories", slug] as const,
};

export function fetchMemories(slug: string, signal?: AbortSignal): Promise<Memory[]> {
  return apiGet<Memory[]>("/api/memories", { agent: slug }, signal);
}

export function createMemory(input: MemoryInput): Promise<Memory> {
  return apiSend<Memory>("POST", "/api/memories", input);
}

export function deleteMemory(id: number): Promise<null> {
  return apiSend<null>("DELETE", `/api/memories/${id}`);
}
