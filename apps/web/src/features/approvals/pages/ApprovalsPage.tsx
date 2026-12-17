import { Hand } from "lucide-react";
import { EmptyState } from "@/ui/EmptyState";
import { PageHeader } from "@/ui/PageHeader";

/** Placeholder da fase 2 (HITL): explica o que vai aparecer aqui em vez de uma tela vazia. */
export function ApprovalsPage() {
  return (
    <>
      <PageHeader
        title="Aprovações"
        description="Tools sensíveis (como abrir um ticket) pausam o run em “aguardando aprovação” até alguém decidir."
      />
      <EmptyState icon={<Hand className="size-6" strokeWidth={1.75} aria-hidden="true" />} title="Chega na fase 2">
        Aqui vão aparecer os pedidos pendentes com a tool, os argumentos exatos e o run de origem, com os botões
        <strong className="font-semibold text-ink"> Aprovar</strong> e <strong className="font-semibold text-ink">Negar</strong> (com motivo).
      </EmptyState>
    </>
  );
}
