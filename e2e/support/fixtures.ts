import { test as base, expect } from "@playwright/test";
import { API_URL, JSON_HEADERS, deleteAgentQuietly, validAgentInput, type AgentInput, type AgentJson } from "./api";
import { deleteDocumentQuietly, deleteMemoryQuietly } from "./knowledge";
import { cancelQuietly } from "./runs";

interface Fixtures {
  /**
   * Cria agentes dinâmicos pela API e APAGA todos ao fim do teste (passando ou falhando).
   * Por quê fixture e não afterEach solto: a limpeza fica junto de quem cria, e nenhum teste
   * deixa lixo no banco que mude a lista de agentes de outro teste (ou um snapshot visual).
   */
  createAgent: (overrides?: Partial<AgentInput>) => Promise<AgentJson>;
  /** Registra um slug criado por fora do `createAgent` (ex.: POST testado diretamente). */
  trackAgent: (slug: string) => void;
  /**
   * Registra um run que pode ficar pausado (ex.: #ticket aguardando aprovação). No teardown ele é
   * cancelado (409 = já terminou, ignorado), para não deixar aprovação pendente que mudaria o
   * contador da navegação ou a página Aprovações de outro teste.
   */
  trackRun: (id: number) => void;
  /** Documento da base de conhecimento (fase 3): apagado no teardown (404 = o teste já apagou). */
  trackDocument: (id: number) => void;
  /** Fato da memória de longo prazo (fase 3): apagado no teardown (404 = o teste já esqueceu). */
  trackMemory: (id: number) => void;
}

export const test = base.extend<Fixtures>({
  trackAgent: async ({ request }, use) => {
    const slugs: string[] = [];
    await use((slug) => slugs.push(slug));
    for (const slug of slugs) await deleteAgentQuietly(request, slug);
  },
  trackRun: async ({ request }, use) => {
    const ids: number[] = [];
    await use((id) => ids.push(id));
    for (const id of ids) await cancelQuietly(request, id);
  },
  trackDocument: async ({ request }, use) => {
    const ids: number[] = [];
    await use((id) => ids.push(id));
    for (const id of ids) await deleteDocumentQuietly(request, id);
  },
  trackMemory: async ({ request }, use) => {
    const ids: number[] = [];
    await use((id) => ids.push(id));
    for (const id of ids) await deleteMemoryQuietly(request, id);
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
