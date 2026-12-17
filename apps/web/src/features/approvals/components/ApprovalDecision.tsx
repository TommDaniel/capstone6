import type { Approval } from "@colmeia/contracts";
import { useDecideApproval } from "../hooks/useDecideApproval";
import { ApprovalCard } from "./ApprovalCard";

interface ApprovalDecisionProps {
  approval: Approval;
  agentName?: string;
  showRunLink?: boolean;
}

/** Container do cartão: liga os botões à mutation. Usado em /aprovacoes e no detalhe do run. */
export function ApprovalDecision({ approval, agentName, showRunLink }: ApprovalDecisionProps) {
  const decide = useDecideApproval();
  const pending = decide.isPending ? (decide.variables.decision ?? null) : null;
  return (
    <ApprovalCard
      approval={approval}
      agentName={agentName}
      showRunLink={showRunLink}
      pending={pending}
      error={decide.error?.message}
      onApprove={() => decide.mutate({ approval, decision: "approve" })}
      onDeny={(reason) => decide.mutate({ approval, decision: "deny", reason })}
    />
  );
}
