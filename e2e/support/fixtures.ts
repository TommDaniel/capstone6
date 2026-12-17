import { test as base, expect } from "@playwright/test";
import { API_URL, JSON_HEADERS, deleteAgentQuietly, validAgentInput, type AgentInput, type AgentJson } from "./api";

interface Fixtures {
  /**
   * Cria agentes dinâmicos pela API e APAGA todos ao fim do teste (passando ou falhando).
   * Por quê fixture e não afterEach solto: a limpeza fica junto de quem cria, e nenhum teste
   * deixa lixo no banco que mude a lista de agentes de outro teste (ou um snapshot visual).
   */
  createAgent: (overrides?: Partial<AgentInput>) => Promise<AgentJson>;
  /** Registra um slug criado por fora do `createAgent` (ex.: POST testado diretamente). */
  trackAgent: (slug: string) => void;
}

export const test = base.extend<Fixtures>({
  trackAgent: async ({ request }, use) => {
    const slugs: string[] = [];
    await use((slug) => slugs.push(slug));
    for (const slug of slugs) await deleteAgentQuietly(request, slug);
  },
  createAgent: async ({ request, trackAgent }, use) => {
    await use(async (overrides = {}) => {
      const res = await request.post(`${API_URL}/api/agents`, { headers: JSON_HEADERS, data: validAgentInput(overrides) });
      expect(res.status(), await res.text()).toBe(201);
      const agent = (await res.json()) as AgentJson;
      trackAgent(agent.slug);
      return agent;
    });
  },
});

export { expect };
