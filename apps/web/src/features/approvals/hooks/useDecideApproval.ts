import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Approval } from "@colmeia/contracts";
import { runKeys } from "@/features/runs/api";
import { approvalKeys, decideApproval, type Decision } from "../api";

interface DecideInput {
  approval: Approval;
  decision: Decision;
  reason?: string;
}

/**
 * Aprovar/negar. Ao decidir, a aprovação sai da lista na hora (otimista) e o run de origem é
 * recarregado: a API retoma o run a partir do ledger e o SSE mostra o resto.
 */
export function useDecideApproval() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ approval, decision, reason }: DecideInput) => decideApproval(approval.id, decision, reason),
    onSuccess: (_result, { approval }) => {
      client.setQueryData<Approval[]>(approvalKeys.list("pending"), (list) => list?.filter((item) => item.id !== approval.id));
      void client.invalidateQueries({ queryKey: approvalKeys.all });
      void client.invalidateQueries({ queryKey: runKeys.detail(approval.run_id) });
    },
  });
}
