import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { makeMemory } from "@/test/fixtures";
import { mockFetch, sentRequests, withQuery } from "@/test/render";
import { useCreateMemory, useDeleteMemory, useMemories } from "./useMemories";

const wrapper = ({ children }: { children: ReactNode }) => withQuery(<>{children}</>);

describe("useMemories", () => {
  it("busca os fatos do agente, grava no topo e apaga da lista", async () => {
    const existing = makeMemory();
    const created = makeMemory({ id: 2, content: "Deploy só às terças.", source_run_id: null });
    let stored = [existing];
    const spy = mockFetch((url, request) => {
      if (url.pathname === "/api/memories" && request.method === "GET") return { body: stored };
      if (url.pathname === "/api/memories" && request.method === "POST") {
        stored = [created, ...stored];
        return { status: 201, body: created };
      }
      if (url.pathname === "/api/memories/1" && request.method === "DELETE") {
        stored = stored.filter((memory) => memory.id !== 1);
        return { status: 204 };
      }
      return undefined;
    });
    const { result } = renderHook(() => ({ list: useMemories("pesquisador"), create: useCreateMemory("pesquisador"), remove: useDeleteMemory("pesquisador") }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toEqual([existing]));
    expect(String(spy.mock.calls[0]?.[0])).toBe("http://localhost:8080/api/memories?agent=pesquisador");

    await act(() => result.current.create.mutateAsync("Deploy só às terças."));
    expect(sentRequests(spy, "POST")).toEqual([{ path: "/api/memories", body: { agent_slug: "pesquisador", content: "Deploy só às terças." } }]);
    await waitFor(() => expect(result.current.list.data?.[0]?.id).toBe(2));

    await act(() => result.current.remove.mutateAsync(1));
    await waitFor(() => expect(result.current.list.data?.map((memory) => memory.id)).toEqual([2]));
  });
});
