# `@colmeia/e2e` · testes ponta a ponta, regressão visual e acessibilidade

> **O que é:** a suíte Playwright que testa a Colmeia como o usuário (e o professor) usa: navegador
> real contra a stack real em Docker (Postgres + API Laravel for Rust + painel React servido pelo nginx).
> **Por quê:** a REGRA DE OURO do projeto (docs/REGRAS.md §3) é "nada está pronto sem teste passando e
> verificação no navegador". Testes unitários provam peças; só o E2E prova que as peças conversam
> (CORS, portas 3000/8080, banco, rotas do SPA).
> **Como:** `@playwright/test` + `@axe-core/playwright`, seletores só por papel/rótulo acessível
> (`getByRole`, `getByLabel`, texto), nunca classe CSS, e nenhum `waitForTimeout` (só asserções
> que esperam sozinhas). Decisões em `docs/adr/0007-qualidade-testes.md`.

## Pré-requisito: a stack precisa estar de pé

O `playwright.config.ts` **não** sobe servidor (`webServer` ausente de propósito): os testes rodam
contra os containers, do mesmo jeito que a aplicação é entregue.

```bash
docker compose up -d --build        # na raiz: db :5432, api :8080, web :3000
docker compose ps                   # os 3 serviços "healthy"
```

Outras URLs: `WEB_URL=http://host:3000 API_URL=http://host:8080 bun run e2e`.

## Como rodar

```bash
cd e2e
bun run e2e                          # tudo: projetos api, desktop e mobile
bunx playwright test --project=api   # só a API (rápido, sem navegador)
bunx playwright test tests/visual    # só regressão visual
bun run report                       # abre o relatório HTML (traces, screenshots, anexos do axe)
```

### Atualizar as baselines visuais

Só quando a mudança visual for **intencional** (ex.: redesign de um card):

```bash
bun run e2e:update -- tests/visual   # regrava os PNG em tests/visual/visual.spec.ts-snapshots/
bun run e2e -- tests/visual          # roda de novo para provar que ficou estável
```

Revise os PNG no diff antes de commitar: a baseline vira a "verdade" visual.
As baselines têm sufixo de plataforma (`-linux`), então geradas no Linux/CI.

## Projetos (config)

| Projeto | O que roda | Por quê |
|---|---|---|
| `api` | `tests/api/**` com a fixture `request` (sem navegador) | contrato HTTP rápido e independente do front |
| `desktop` | UI + visual + a11y em Chromium 1440×900 | tela principal de quem desenvolve |
| `mobile` | as mesmas suítes em Pixel 7 (Chromium) | o layout muda (barra inferior no lugar do trilho lateral) |

`retries: 1` e `trace: on-first-retry` só no CI: localmente uma falha aparece na hora, sem retry
mascarando flakiness. Reporter `list` (terminal) + `html` (`playwright-report/`).

## O que cada suíte cobre e por quê

| Suíte | Cobre | Critério do professor / regra |
|---|---|---|
| `tests/api/health.spec.ts` | `/api/health` 200; CORS liberado só para :3000 (GET e preflight de POST) | portas 8080/3000 separadas; front e back se falam |
| `tests/api/agents.spec.ts` | 4 sementes com o modelo barato de cada uma (todos diferentes); Maestro em loop com cadeia para o Revisor; CRUD de agente dinâmico (201/200/204/404); validações 422 (obrigatórios, teto de iterações, tool fora do registro, cadeia/papel/effort inválidos, nome repetido); semente protegida (PUT de instruções/tools 422, DELETE 403); `/api/runs` paginado | "criar agentes", "um modelo por agente", guardrails de configuração |
| `tests/ui/agents.spec.ts` | lista com os 4 cards (papel, modelo, selo "semente"); detalhe do Maestro com instruções, tools, medidor de iterações e link "dispara revisor ao terminar"; "Ver runs" já filtrado; agente inexistente | o developer enxerga o harness sem abrir código |
| `tests/ui/shell.spec.ts` | selo "API on-line" e "API fora do ar"; `/` → `/agentes`; tema claro/escuro persistindo após reload; skip link como 1º Tab levando o foco ao `main`; navegação principal e `aria-current` | usabilidade e acessibilidade por teclado |
| `tests/ui/pages.spec.ts` | runs vazio (filtros, estado que ensina), filtro na URL sobrevive ao reload, run inexistente, aprovações (fase 2), conhecimento (fase 3), 404 | telas honestas sobre o que ainda não existe |
| `tests/ui/integration.spec.ts` | agente criado/editado/apagado **pela API** aparece/muda/some **no painel** | prova de integração ponta a ponta, sem mock |
| `tests/visual/visual.spec.ts` | `toHaveScreenshot` de agentes, detalhe do Maestro e runs vazio (desktop e mobile, tema escuro) | regressão visual (ADR 0007) |
| `tests/a11y/a11y.spec.ts` | axe (WCAG 2.0/2.1/2.2 A+AA + best-practice) em 6 telas × 2 temas; falha em `serious`/`critical` | acessibilidade sem violações sérias (REGRAS §3) |

Fases seguintes (run single-shot/loop, HITL, RAG, memória, handoff, guardrail bloqueando) entram
aqui quando `POST /api/runs` existir (fase 2), com o `ScriptedProvider` para nunca chamar o OpenRouter.

## Como os testes ficam determinísticos (e por quê)

- **Limpeza garantida:** agentes criados nos testes passam pela fixture `createAgent`/`trackAgent`
  (`support/fixtures.ts`), que apaga tudo no teardown, mesmo se o teste falhar. Nomes são únicos
  (`uniqueAgentName`), então os testes rodam em paralelo sem colidir.
- **Lista de agentes estável:** telas que listam agentes usam `onlySeedAgents` (`support/page.ts`):
  a resposta **real** de `GET /api/agents` passa por um filtro que mantém só as sementes. Sem isso,
  um agente criado por outro teste paralelo apareceria no meio de um snapshot.
- **Visual:** animações desligadas (`animations: "disabled"` + `prefers-reduced-motion: reduce`),
  datas do banco mascaradas (o seed regrava `updated_at` a cada `compose up`), fuso
  `America/Sao_Paulo`, locale `pt-BR`, tema escuro, tolerância de 1% de pixels (antialiasing).
- **Sem esperas fixas:** só `expect(...)` com auto-wait; nenhum `waitForTimeout`.

> Observação: no `mobile`, o screenshot `fullPage` mostra a barra de navegação fixa no ponto em que
> ela fica na primeira tela (comportamento do `fullPage` com `position: fixed`). É determinístico,
> então serve como baseline; só não estranhe a barra no meio da imagem.

## Estrutura

```
playwright.config.ts   projetos api/desktop/mobile, reporter, expect.toHaveScreenshot
support/api.ts         URLs, sementes esperadas, gerador de AgentInput válido, limpeza
support/fixtures.ts    test.extend com createAgent/trackAgent (teardown apaga)
support/page.ts        onlySeedAgents (dados determinísticos) e openPage (espera shell pronto)
tests/api|ui|visual|a11y
```

Complexidade ciclomática fica fora daqui: `scripts/complexity.sh` (raiz), relatório em
`docs/evidencias/complexidade/`.
