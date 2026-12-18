import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { IngestDocumentInput } from "@colmeia/contracts";
import { deleteDocument, fetchDocuments, ingestDocument, knowledgeKeys } from "../api";

/** Documentos da base (mais recentes primeiro, como a API devolve). */
export function useDocuments() {
  return useQuery({ queryKey: knowledgeKeys.documents, queryFn: ({ signal }) => fetchDocuments(signal) });
}

/**
 * Ingestão: ao terminar, a lista e as buscas já feitas ficam velhas (um trecho novo pode entrar
 * no top-k), então invalidamos tudo de `knowledge`.
 */
export function useIngestDocument() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: IngestDocumentInput) => ingestDocument(input),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["knowledge"] }),
  });
}

export function useDeleteDocument() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteDocument(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["knowledge"] }),
  });
}
