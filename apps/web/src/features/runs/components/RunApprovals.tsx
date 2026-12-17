import type { RunWithSteps } from "@colmeia/contracts";
import { ApprovalDecision } from "@/features/approvals/components/ApprovalDecision";
import { usePendingApprovals } from "@/features/approvals/hooks/usePendingApprovals";

/**
 * Decisão inline: se este run (ou um filho dele, num handoff) está esperando um humano, o mesmo
 * cartão de /aprovacoes aparece aqui. Quem está olhando o run decide sem trocar de tela.
 */
export function RunApprovals({ run }: { run: RunWithSteps }) {
  const waiting = run.status === "awaiting_approval" || run.children.some((child) => child.status === "awaiting_approval");
  const approvals = usePendingApprovals({ poll: waiting });
  if (!waiting) return null;
  const ids = new Set([run.id, ...run.children.map((child) => child.id)]);
  const mine = (approvals.data ?? []).filter((approval) => ids.has(approval.run_id));
  if (mine.length === 0) return null;
  return (
    <section aria-label="Aprovação pendente deste run" className="mb-4 flex flex-col gap-3">
      {mine.map((approval) => (
        <ApprovalDecision key={approval.id} approval={approval} showRunLink={approval.run_id !== run.id} />
      ))}
    </section>
  );
}
