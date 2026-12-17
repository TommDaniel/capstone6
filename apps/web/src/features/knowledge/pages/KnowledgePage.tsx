import { Library } from "lucide-react";
import { EmptyState } from "@/ui/EmptyState";
import { PageHeader } from "@/ui/PageHeader";

/** Placeholder da fase 3 (RAG + memória hard). */
export function KnowledgePage() {
  return (
    <>
      <PageHeader
        title="Conhecimento"
        description="Documentos internos que o Pesquisador consulta (RAG) e os fatos que cada agente decidiu lembrar."
      />
      <EmptyState icon={<Library className="size-6" strokeWidth={1.75} aria-hidden="true" />} title="Chega na fase 3">
        Você vai poder colar um texto ou markdown, ver em quantos trechos ele virou e testar a busca por similaridade.
        Os embeddings rodam localmente na API, sem custo por chamada.
      </EmptyState>
    </>
  );
}
