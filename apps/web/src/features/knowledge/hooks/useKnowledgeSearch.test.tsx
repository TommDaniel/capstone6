import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { makeDocument, makeHit } from "@/test/fixtures";
import { mockFetch, sentRequests, withQuery } from "@/test/render";
import { useDeleteDocument, useDocuments, useIngestDocument } from "./useDocuments";
import { useKnowledgeSearch, useSearchParamsQuery } from "./useKnowledgeSearch";

const wrapper = ({ children }: { children: ReactNode }) => withQuery(<MemoryRouter initialEntries={["/conhecimento?q=deploy&top_k=8"]}>{children}</MemoryRouter>);

describe("useKnowledgeSearch", () => {
  it("não busca sem consulta", () => {
    const spy = mockFetch(() => undefined);
    const { result } = renderHook(() => useKnowledgeSearch("", 5), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(spy).not.toHaveBeenCalled();
  });

  it("busca com q e top_k e devolve os hits", async () => {
    const spy = mockFetch((url) => (url.pathname === "/api/knowledge/search" ? { body: [makeHit()] } : undefined));
    const { result } = renderHook(() => useKnowledgeSearch("deploy", 3), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.[0]?.score).toBe(0.83);
    expect(String(spy.mock.calls[0]?.[0])).toBe("http://localhost:8080/api/knowledge/search?q=deploy&top_k=3");
  });
});

describe("useSearchParamsQuery", () => {
  it("lê q e top_k da URL e escreve de volta ao buscar", () => {
    mockFetch(() => undefined);
    const { result } = renderHook(() => useSearchParamsQuery(), { wrapper });
    expect(result.current).toMatchObject({ q: "deploy", topK: 8 });
    act(() => result.current.submit("  rollback  ", 5));
    expect(result.current).toMatchObject({ q: "rollback", topK: 5 });
  });
});

describe("documentos", () => {
  it("lista, ingere e exclui pelos endpoints do contrato", async () => {
    const spy = mockFetch((url, request) => {
      if (url.pathname === "/api/knowledge/documents" && request.method === "GET") return { body: [makeDocument()] };
      if (url.pathname === "/api/knowledge/documents" && request.method === "POST") return { status: 201, body: makeDocument({ id: 2 }) };
      if (url.pathname === "/api/knowledge/documents/1" && request.method === "DELETE") return { status: 204 };
      return undefined;
    });
    const { result } = renderHook(() => ({ list: useDocuments(), ingest: useIngestDocument(), remove: useDeleteDocument() }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toHaveLength(1));
    await act(() => result.current.ingest.mutateAsync({ title: "Guia", content: "texto" }));
    await act(() => result.current.remove.mutateAsync(1));
    expect(sentRequests(spy, "POST")).toEqual([{ path: "/api/knowledge/documents", body: { title: "Guia", content: "texto" } }]);
    expect(sentRequests(spy, "DELETE")).toEqual([{ path: "/api/knowledge/documents/1", body: undefined }]);
  });
});
