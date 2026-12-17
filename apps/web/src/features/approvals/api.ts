import type { Approval } from "@colmeia/contracts";
import { apiGet, apiSend } from "@/lib/api";

export type ApprovalStatus = Approval["status"];
export type Decision = "approve" | "deny";

export const approvalKeys = {
  all: ["approvals"] as const,
  list: (status: ApprovalStatus) => ["approvals", status] as const,
};

export function fetchApprovals(status: ApprovalStatus, signal?: AbortSignal): Promise<Approval[]> {
  return apiGet<Approval[]>("/api/approvals", { status }, signal);
}

/** `POST /api/approvals/{id}/approve|deny` com `{reason?}`. A API enfileira a retomada do run (ADR 0010). */
export function decideApproval(id: number, decision: Decision, reason?: string): Promise<Approval> {
  return apiSend<Approval>("POST", `/api/approvals/${id}/${decision}`, reason ? { reason } : {});
}
