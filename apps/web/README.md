# `@colmeia/web` · painel da Colmeia

> **O que é:** o painel (SPA) onde o developer vê os agentes, os runs e cada passo do harness.
> **Por que um app separado:** o enunciado pede front na porta 3000 e back na 8080, e a API precisa
> ser testável sozinha (ver `docs/adr/0001`). O front só conversa com a API por HTTP, usando os tipos
> de `packages/contracts`.
> **Como:** React 19 + Vite + TypeScript strict + Tailwind v4 + React Router + TanStack Query.

## Rodando

```bash
bun install                 # na raiz do monorepo
cd apps/web
bun run dev                 # http://localhost:3000 (API esperada em http://localhost:8080)
VITE_API_URL=http://outra:8080 bun run dev   # outra API
```

| Script | O que faz | Por quê |
|---|---|---|
| `dev` | Vite na porta 3000 (`--host`) | porta combinada no projeto |
| `build` | `tsc -b` + `vite build` → `dist/` | build falha se o tipo quebrar |
| `lint` | ESLint com `complexity: 10` e sem `any` | REGRAS §1 |
| `typecheck` | `tsc -b --noEmit` | strict + `noUncheckedIndexedAccess` |
| `test` | Vitest + Testing Library (jsdom), `fetch` mockado | nunca depende da API real |
| `complexity` | `lizard` em `.ts` e `.tsx`, falha acima de CCN 10 | relatório de complexidade ciclomática |

### Docker

```bash
# da RAIZ do repo (o build precisa de packages/contracts e do bun.lock)
docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=http://localhost:8080 -t colmeia-web .
docker run -p 3000:3000 colmeia-web
```

Multi-stage: Bun compila, Nginx serve `dist/` na 3000 com fallback de SPA (`/runs/42` abre direto),
cache longo para `/assets/*` e `/healthz` para o health check do Compose. A imagem final não tem
Bun, `node_modules` nem código-fonte. `VITE_API_URL` é *build arg* porque o Vite embute o valor no JS.

## Estrutura (e por quê)

```
src/
  app/            shell: trilho lateral, barra inferior (mobile), topo com status da API e tema
  features/
    agents/       api.ts · form.ts (regras puras do formulário) · hooks/ (useAgents, useAgent, useAgentForm,
                  useCatalog, useAgentMutations) · components/ (+ form/) · pages/ (containers)
    runs/         api.ts · stream.ts (regras puras do SSE) · demoPrompts.ts · hooks/ (useRuns, useRun, useRunStream,
                  useStartRun, useCancelRun, useElapsed) · components/ (+ steps/) · pages/ · status.ts · steps.ts
    approvals/    api.ts · hooks/ (usePendingApprovals, useDecideApproval) · components/ (ApprovalCard, ApprovalDecision) · pages/
    knowledge/    placeholder (fase 3)
  lib/            api.ts (cliente HTTP tipado + ApiError), format.ts (pt-BR), queryClient.ts
  ui/             componentes genéricos sem regra de negócio (HexCell, CombMeter, Badge, Button…)
  styles/         tokens.css (tokens do DESIGN.md no @theme do Tailwind v4)
  test/           setup, fixtures SINTÉTICAS e helpers (renderRoute, mockFetch)
```

- **Container/Presentational:** páginas (`pages/`) chamam os hooks e escolhem o estado
  (carregando → skeleton, erro → alerta com "Tentar de novo", vazio → estado que ensina, sucesso).
  Componentes em `components/` só recebem props, o que deixa teste e regressão visual simples.
- **Tipos da API** vêm de `@colmeia/contracts`; nenhum tipo de resposta é redeclarado aqui.
- **Erros:** toda falha HTTP vira `ApiError` (`status`, `message`, `errors`). `status 0` = API fora.
  Erros 4xx não são repetidos automaticamente; rede/5xx tentam 1 vez.
- **Filtros na URL** (`/runs?status=failed&agent=operador&page=2`): link compartilhável e botão voltar funcionando.
- **Run ativo ao vivo por SSE** (fase 2, ver abaixo); o polling de 2 s ficou só como fallback.
- **Rotas carregadas sob demanda** (`lazy` do React Router) e Motion com `LazyMotion`: o primeiro
  carregamento baixa só o shell e a tela aberta.
- **Conhecimento** ainda é placeholder honesto (fase 3).

## Fase 2: o que entrou, por que e como

| Tela / peça | O que faz | Por que assim | Como |
|---|---|---|---|
| **Executar** (`RunAgentLauncher` + `RunAgentForm`) | Botão "Executar agente" (lista, runs) e "Executar {nome}" (detalhe) abrem um diálogo: agente, pedido, modo (padrão do agente) e **atalhos de demo** (`#calc`, `#ticket`, `#delegar`, `#fetch`, `#issues`, `#loop-infinito`, injeção). `POST /api/runs` → navega para `/runs/:id`. | Os atalhos são os gatilhos do `ScriptedProvider` (ADR 0011): quem avalia consegue provar cada critério com um clique, sem decorar comandos. Clicar no atalho já escolhe o agente do cenário. | `<dialog>` nativo (`ui/Dialog.tsx`): `showModal()` deixa o resto inerte (foco preso), Esc fecha, o foco volta ao botão. Foco inicial no pedido (`data-autofocus`). Ctrl+Enter executa. 422 aparece no campo. |
| **Run ao vivo** (`useRunStream`) | Abre `EventSource` em `/api/runs/{id}/events`, aplica `step`/`status`/`done` no cache do React Query. Mostra "Ao vivo / Reconectando / Atualizando a cada 2 s". | SSE é o canal do ADR 0006. Escrever no **mesmo cache** do `useRun` faz a tela não saber de onde veio o dado (GET, SSE ou polling). | `stream.ts` (puro, testado): dedupe por `seq` (replay ao reconectar não duplica), ordena por `seq`, `llm_call` novo já soma tokens/custo/iterações no cabeçalho, `done` traz os números oficiais e **fecha** a conexão. Erro → reconecta com espera exponencial até 3×; depois cai no polling. Aceita `data:` com o `RunEvent` inteiro ou só o conteúdo. |
| **Linha do tempo tipada** (`components/steps/`) | Cada `kind` tem renderização própria: `llm_call` (modelo, provedor, effort, tokens, custo, fim, tools pedidas), `tool_call`/`tool_result` (argumentos, ok/erro, truncado), `routing` (JEV/LLM, escolhido, **barra de confiança**, opções, fallback), `guardrail` (estágio, regra, pass/mask/block), `approval`, `handoff` (link para o run filho), `error` (limite), `retrieval`, `memory`, `input`/`output`. | O professor quer ver o harness "por dentro". Ler JSON cru cansa; o resumo + os campos certos contam a história e o JSON continua a um clique. | Registro `kind → componente` (`StepDetail.tsx`, mapa tipado com `StepPayloads`: o TS obriga a cobrir todo `StepKind`). Steps antigos (sem `summary`) caem no resumo genérico. Steps que chegam ao vivo entram sem atraso; os do carregamento em cascata curta. `aria-live` anuncia "Novo step #N". |
| **Árvore do pedido** (`RunTree`) | Pai (se houver), este run e filhos (handoff e cadeia do Revisor) com status. | Um pedido vira até 3 runs (Maestro → Operador → Revisor); ver juntos explica o multi-agente. | `run.children` + `parent_run_id`; um step `handoff` novo recarrega o run para trazer o filho. |
| **Aprovações** (`/aprovacoes`, `ApprovalCard`) | Lista pendentes (atualiza a cada 5 s): agente, tool, **argumentos exatos**, run de origem; Aprovar / Negar (Negar pede motivo). Contador na navegação. O mesmo cartão aparece **inline** no run em `awaiting_approval` (inclusive de um filho). | HITL só funciona se quem aprova vê exatamente o que vai acontecer. O motivo da negação volta ao LLM e fica no ledger, então é obrigatório. | `useDecideApproval` remove o cartão na hora e recarrega o run (a API retoma a partir do ledger, ADR 0010). Badge com texto para leitor de tela ("Aprovações (2 pendentes)"). |
| **Configurar agente** (`/agentes/novo`, `/agentes/:slug/editar`) | Nome, papel, descrição, instruções, tools (do `GET /api/tools`, sensíveis marcadas), modo, iterações 1–12 (com favo), delegável, cadeia; **modelo** (combobox pesquisável do `GET /api/models` com preço in/out por 1M, contexto e "Automático (JEV Router)" no topo), **effort** (só os `supported_efforts` do modelo; `null` = todos; trocar de modelo reconcilia), **provedor** (prioridade, fallback, coleta de dados, ordem/ignorar como etiquetas). Excluir agente dinâmico com confirmação (409 explicado). | São os "botões de ajuste" do ADR 0008: trocar modelo/effort/provedor sem deploy. Filtrar effort pelo modelo evita mandar um valor que o modelo recusa. | `form.ts` (puro): validação com os mesmos limites da API, `diffAgent` (o `PUT` leva só o que mudou: em semente isso evita o 422), erros do 422 agrupados pelo campo raiz (`provider_prefs.sort` → provedor). Em semente, nome/papel/descrição/instruções/tools/delegável/cadeia ficam **somente leitura** (selo "no código"). Rodapé fixo com "Alterações não salvas". |
| **Cancelar run** | Botão no cabeçalho de run ativo (`POST /api/runs/{id}/cancel`). | Saída para um run que o usuário não quer mais esperar. | `useCancelRun`. |

### Rótulos estáveis para o QA (`getByRole`)

| Onde | Role e nome |
|---|---|
| Lista/Runs | `button "Executar agente"`, `link "Novo agente"` |
| Detalhe do agente | `button "Executar {Nome}"`, `link "Editar"` |
| Diálogo | `dialog "Executar agente"` (ou `"Executar {Nome}"`), `combobox "Agente"`, `textbox "Pedido"`, `group "Modo"` com `radio "single-shot"`/`"loop"`, `list "Exemplos de demonstração"` com `button "Usar exemplo #calc: …"`, `button "Executar"`, `button "Cancelar"`, `button "Fechar"` |
| Run | `status` "Ao vivo" / "Reconectando…" / "Atualizando a cada 2 s", `button "Cancelar run"`, `list "Linha do tempo dos steps"`, `meter "Confiança do roteador"`, `list "Opções do roteador"`, `list "Tools pedidas pelo LLM"`, `link "Abrir run filho #N"`, `link "Abrir aprovações"`, `region "Árvore do pedido"` com `list "Runs filhos"`, `region "Aprovação pendente deste run"` |
| Aprovações | `list "Aprovações pendentes"`, `article` com `heading "{tool} quer rodar"`, `button "Aprovar"`, `button "Negar"`, `textbox "Motivo da negação…"`, `button "Confirmar negação"`; navegação `link "Aprovações (N pendentes)"` |
| Formulário de agente | `form "Criar agente"`/`"Salvar alterações"`, `textbox "Nome"`, `combobox "Papel"`, `textbox "Descrição"`, `textbox "Instruções (system prompt)"`, `list "Tools disponíveis"` com `checkbox "{tool} …"`, `spinbutton "Máximo de iterações"`, `checkbox "Delegável…"`, `combobox "Em cadeia"`, `combobox "Modelo"` → `listbox "Modelos"`/`option`, `group "Effort (raciocínio)"`, `group "Priorizar"`, `button "Criar agente"`/`"Salvar alterações"`, `button "Excluir agente"` → `dialog "Excluir {Nome}?"` com `button "Excluir definitivamente"`/`"Manter agente"` |

## Direção visual

Ver [`DESIGN.md`](./DESIGN.md): "um run é um favo sendo preenchido". Fundo própolis, acento mel,
paleta de forrageio para famílias de step, Bricolage Grotesque + Hanken Grotesk + JetBrains Mono.
O hexágono sempre carrega um dado (tools do agente, iterações usadas/limite, nós da linha do tempo).
Tema escuro padrão, claro opcional (botão no topo, salvo no `localStorage`).

## Acessibilidade

Foco visível (anel mel), "Pular para o conteúdo", navegação por teclado, contraste AA nos dois temas,
`prefers-reduced-motion` desliga pulsos/brilhos/spotlight e o Motion usa `reducedMotion="user"`.
Roles estáveis para o E2E: `navigation "Principal"`, `list "Agentes"`, `list "Runs"`,
`list "Linha do tempo dos steps"`, `meter` de iterações, `status` da API, `alert` de erro,
botões `Ver payload do step N` com `aria-expanded` (fase 2: ver a tabela acima).

## Testes

85 testes Vitest: helpers (`format`, `api`, `jsonTokens`, `steps`, `labels`, `stream`, `form`), hooks
(`useAgents`, `useRunStream` com `EventSource` falso em `src/test/eventSource.ts`: replay, dedupe, `done`,
reconexão e fallback), renderização de cada `kind` de step, diálogo de execução (atalho de demo, POST,
422, Esc), aprovações (aprovar, negar exige motivo), formulário de agente (validação, effort filtrado pelo
modelo, 422 por campo, semente somente leitura, PUT parcial, exclusão com 409) e as páginas montadas com o
roteador real (`renderRoute`) e `fetch` mockado por rota/método. Fixtures em `src/test/fixtures.ts` são
dados sintéticos. O jsdom não tem `<dialog>.showModal`: `src/test/setup.ts` traz um polyfill mínimo.

Screenshots de verificação (Playwright, API mockada, desktop 1440×900 e mobile 390×844, escuro e
claro) ficam em `screenshots/` (fora do git). Os da fase 2 começam com `f2-` e passaram no axe (WCAG 2 AA)
sem violações.

## Créditos de terceiros

| Item | Origem | Licença | Como foi adaptado |
|---|---|---|---|
| `src/ui/SpotlightCard.tsx` | [React Bits · SpotlightCard](https://reactbits.dev) (David Haz) | MIT + Commons Clause | versão enxuta com variáveis CSS, cor mel dos tokens, some em reduced-motion |
| `src/ui/HoneycombField.tsx` | geometria hexagonal do [React Bits · ShapeGrid](https://reactbits.dev) | MIT + Commons Clause | SVG estático leve no lugar do canvas; células "respiram" via CSS |
| Ícones | [lucide-react](https://lucide.dev) | ISC | traço 1.75 |
| Fontes | Bricolage Grotesque, Hanken Grotesk, JetBrains Mono via [Fontsource](https://fontsource.org) | OFL | self-hosted (funciona offline no Docker) |
| Animação | [Motion](https://motion.dev) | MIT | entrada da linha do tempo e expansão do payload |
| Combobox de modelos, diálogo, etiquetas | próprios, seguindo o [ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/) (combobox, dialog modal) | — | sem biblioteca: `<dialog>` nativo e radios/checkboxes nativos com a cara dos tokens |
