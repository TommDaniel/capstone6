import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { makeAgent } from "@/test/fixtures";
import { mockFetch, withQuery } from "@/test/render";
import { sortAgents, useAgents } from "./useAgents";

const wrapper = ({ children }: { children: ReactNode }) => withQuery(<>{children}</>);

describe("useAgents", () => {
  it("busca /api/agents e devolve sementes primeiro", async () => {
    const custom = makeAgent({ id: 9, slug: "custom", name: "Custom", is_seed: false });
    const maestro = makeAgent();
    const spy = mockFetch((url) => (url.pathname === "/api/agents" ? { body: [custom, maestro] } : undefined));
    const { result } = renderHook(() => useAgents(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map((a) => a.slug)).toEqual(["maestro", "custom"]);
    expect(String(spy.mock.calls[0]?.[0])).toBe("http://localhost:8080/api/agents");
  });

  it("expõe o erro da API", async () => {
    mockFetch(() => ({ status: 500, body: { message: "banco fora" } }));
    const { result } = renderHook(() => useAgents(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe("banco fora");
  });

  it("sortAgents não altera a lista original", () => {
    const list = [makeAgent({ id: 2, is_seed: false }), makeAgent({ id: 1 })];
    const sorted = sortAgents(list);
    expect(sorted.map((a) => a.id)).toEqual([1, 2]);
    expect(list.map((a) => a.id)).toEqual([2, 1]);
  });
});
