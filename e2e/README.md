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
| `tests/ui/pages.spec.ts` | runs vazio (lista filtrada para nenhum run), filtro na URL, lista com o run criado abrindo o detalhe, run inexistente, aprovações sem pendência, conhecimento vazio (convite leva o foco ao formulário), 404 | telas honestas e estados vazios |
| `tests/ui/integration.spec.ts` | agente criado/editado/apagado **pela API** aparece/muda/some **no painel** | prova de integração ponta a ponta, sem mock |
| `tests/api/runs.spec.ts` (fase 2) | um teste por cenário do ADR 0011 via `POST /api/runs` → poll até o fim → **sequência exata de `kind`** + payloads: padrão, `#calc` (87), single_shot forçado (teto de 2 chamadas), `#issues`, `#args-invalidos`, `#fetch` (permitido e bloqueado), `#loop-infinito` (`limit_reached`/`iterations`), injeção (`blocked`), `#vazar-pii` (mascarado), `#ticket` aprovado e negado com motivo, cancelamento de run pausado, `#delegar` (routing + handoff + filho com `parent_run_id` + Revisor `chain`) | single-shot e loop, tools, HITL, guardrails, limites, multi-agente |
| `tests/api/harness-api.spec.ts` (fase 2) | SSE: replay em ordem + `done`; replay + eventos ao vivo depois de aprovar; 404. `GET /api/tools` (8, só `create_ticket` sensível), `GET /api/models` (inclui `typesafe/jev-router`), 422 do `POST /api/runs`, 404/409 de cancelar/aprovar | streaming, registro de tools, modelo por agente |
| `tests/ui/runs.spec.ts` (fase 2) | `#calc` pelo atalho do diálogo com os steps chegando **pelo SSE**; `#ticket` → "Ao vivo" + cartão inline → Aprovar → Concluído; `#ticket` → Negar com motivo (motivo na linha do tempo); página Aprovações + contador da navegação; `#delegar` → árvore com filho e Revisor, link do filho e volta ao pai; atalho de injeção → Bloqueado | os mesmos critérios vistos pelo usuário |
| `tests/ui/agent-form.spec.ts` (fase 2) | criar agente pelo formulário (combobox de modelo, effort filtrado pelo modelo, provedor) → aparece na lista → executar (usa o modelo escolhido) → excluir recusado (409, tem run); criar e excluir sem runs; validação de nome; semente: campos do código somente leitura e effort salvo (restaurado no fim); bug do combobox (`test.fail`) | "criar agentes", "um modelo por agente" |
| `tests/api/knowledge.spec.ts` (fase 3) | ingestão 201 com `chunks_count` (fonte padrão = título), documento longo em vários chunks, busca por **significado** (paráfrase sem as palavras do texto) com score/fonte/ordem, `top_k` e consulta curta, DELETE 204 → some da busca → 404; 422 de validação (obrigatórios, tamanhos), de **prompt injection** e de **segredo** no documento (nada gravado) | RAG, guardrails na entrada de conteúdo externo |
| `tests/api/memory.spec.ts` (fase 3) | **A/B do RAG**: `#rag` sem o documento não cita nada → ingere → o MESMO pedido cita documento, fonte e trecho; `retrieval` entre `tool_call` e `tool_result`. `#lembrar` grava mascarado (e-mail nunca aparece no run), `GET /api/memories`, `#recordar` no run seguinte (step `memory/recall` logo após os guardrails), `#memoria` (tool `recall_memory`); `#recordar` sem fato não grava step vazio; duplicata não duplica (`duplicate_of`); cadastro manual (PII mascarada, 422 de duplicata/validação, DELETE 204/404). Memória soft: `#continuar` com `previous_run_id` (`soft_window` com as trocas, cadeia de 3 runs), sem `previous_run_id`, 422 (inexistente, outro agente, run não terminado). `#chamado-com-contato`: argumentos e aprovação mascarados, aprovado conclui sem vazar | memória hard e soft, RAG observável, governança de dados |
| `tests/ui/knowledge.spec.ts` (fase 3) | adicionar documento colado (status com os trechos, item na lista), validação local com foco, 422 de injeção no campo Conteúdo, carregar `.md` (título/fonte/conteúdo), laboratório (top-k pelo teclado, URL, `meter` de similaridade, recarregar mantém), excluir pelo diálogo (foco em Manter), run `#rag` com "Trechos encontrados" e resposta citando a fonte | RAG visto pelo usuário |
| `tests/ui/memory.spec.ts` (fase 3) | cadastrar fato pela UI (PII mascarada, "cadastro manual"), duplicata recusada no campo, esquecer com confirmação em linha (Manter devolve o foco); fato do `#lembrar` com link "Abrir run de origem #N" e o run seguinte mostrando "Fatos lembrados"; "Continuar conversa" (erro vazio, run novo com "Continua o run #N", "Run anterior da conversa", "Trocas anteriores", volta ao anterior); `#chamado-com-contato` com `[e-mail oculto]` no cartão e em Aprovações | memória hard/soft e governança no painel |
| `tests/visual/visual.spec.ts` | `toHaveScreenshot` de agentes, detalhe do Maestro, runs vazio, **run concluído (#calc)**, **run aguardando aprovação** e, na fase 3, **Conhecimento** (documentos + laboratório), **memória do agente**, **run com RAG** e **run continuado** (desktop e mobile, tema escuro) | regressão visual (ADR 0007) |
| `tests/a11y/a11y.spec.ts` | axe (WCAG 2.0/2.1/2.2 A+AA + best-practice) em 6 telas × 2 temas; falha em `serious`/`critical` | acessibilidade sem violações sérias (REGRAS §3) |
| `tests/a11y/a11y-fase2.spec.ts` | axe nas telas novas × 2 temas: diálogo aberto, run `#calc` (com payload aberto), run `#delegar`, run aguardando aprovação (negação aberta), Aprovações, formulário novo (lista de modelos aberta) e editar semente | idem |
| `tests/a11y/a11y-fase3.spec.ts` | axe × 2 temas: Conhecimento com documentos e resultados, diálogo de exclusão aberto, base vazia com erros de validação, memória do agente com a confirmação de esquecer aberta, run `#rag`, runs `#lembrar`/`#recordar`, run continuado | idem |

Resultado real da fase 2 (falhas de a11y que são do app, bugs com reprodução): `docs/evidencias/fase2-testes.md`.
Resultado real da fase 3: `docs/evidencias/fase3-testes.md`.

## Evidências de runs (entrega)

`node scripts/evidencias.mjs` (na raiz, stack de pé) apaga e recria `docs/evidencias/runs/`: JSON completo
(`GET /api/runs/{id}`) + screenshot de cada cenário principal e o índice `README.md` ligando cada arquivo ao
critério do professor. Usa o Playwright deste workspace (resolvido a partir de `e2e/package.json`).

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
- **Sem esperas fixas:** só `expect(...)` com auto-wait; nenhum `waitForTimeout`. Runs são esperados com
  `expect.poll` no ledger (`waitForStatus` em `support/runs.ts`).
- **Banco de dev compartilhado (fase 2):** nada depende de contagens absolutas. `onlyApprovalsOf` e
  `onlyRunsOf` filtram as respostas **reais** de `GET /api/approvals` e `GET /api/runs` pelos ids que o
  teste criou (contador "Aprovações (N pendentes)" estável). Runs que podem pausar entram na fixture
  `trackRun`, que os cancela no teardown (nenhuma aprovação pendente "vaza" para outro teste).
- **SSE provado sem depender de corrida:** o `#calc` termina em ~20 ms, antes da tela abrir. O teste
  responde o primeiro `GET /api/runs/{id}` como `queued` sem steps (a partir da resposta real), então os 8
  steps só podem ter chegado pelo `EventSource`. O "Ao vivo" é verificado no `#ticket`, que fica pausado.
- **Sementes editadas:** desktop edita o Revisor e mobile o Pesquisador (rodam em paralelo) e o effort é
  restaurado num `finally`; os snapshots fixam o runtime de fábrica das sementes.
- **axe depois das animações:** com reduced motion o Motion ainda faz fade de opacidade na linha do tempo;
  o a11y da fase 2 espera `document.getAnimations()` vazio antes de medir contraste.
- **Radios do design system:** são `<input class="sr-only">` dentro do `<label>`; o `check()` acusa o label
  "interceptando" o clique, então os testes marcam pelo teclado (foco + Espaço), como um usuário sem mouse.
- **Base de conhecimento e memória compartilhadas (fase 3):** a base é global e a memória é por agente,
  então cada teste usa um **assunto fictício só dele** (por projeto e, no a11y, por tema) + um código aleatório
  (`qaCode`). Por quê assunto e não só código: a busca é por significado; dois documentos com o mesmo texto
  empatam no score e o "primeiro" vira sorteio. E fatos com similaridade ≥ 0.92 no mesmo agente são
  deduplicados (a limpeza de um teste apagaria o fato do outro). Documentos e fatos entram nas fixtures
  `trackDocument`/`trackMemory` (apagados no teardown). Telas filtram as respostas reais com
  `onlyDocumentsOf`, `onlyHitsOf` e `onlyMemoriesOf` (`support/knowledge.ts`).
- **Recall automático vs. sequência exata:** no início de todo run o harness grava `memory/recall` se o agente
  tiver um fato parecido com o pedido. Os testes de sequência exata em agentes que guardam fatos (Pesquisador,
  Maestro) usam `kindsWithoutRecall`; o recall tem testes próprios. O Operador nunca recebe fatos nos testes.
- **Visual do run com RAG:** os trechos do step são filtrados para o documento do teste e o `chunk_id` (serial
  do banco, aparece no JSON do `tool_result`) vira 0. Em todo snapshot visual o `h1` usa dígitos tabulares:
  o id do run é mascarado, mas a largura dele (proporcional) decidia se o selo de status quebrava de linha no
  mobile (`Run #1048` vs `Run #1111`).
- **Sobra conhecida:** um agente com run no ledger não pode ser apagado (409). O teste "criar → executar"
  deixa um agente `QA Form …` por execução. Para limpar o banco de dev: `docker compose down -v`.

> Observação: no `mobile`, o screenshot `fullPage` mostra a barra de navegação fixa no ponto em que
> ela fica na primeira tela (comportamento do `fullPage` com `position: fixed`). É determinístico,
> então serve como baseline; só não estranhe a barra no meio da imagem.

## Estrutura

```
playwright.config.ts   projetos api/desktop/mobile, reporter, expect.toHaveScreenshot
support/api.ts         URLs, sementes esperadas, gerador de AgentInput válido, limpeza
support/fixtures.ts    test.extend com createAgent/trackAgent (teardown apaga), trackRun (teardown cancela) e
                       trackDocument/trackMemory (teardown apaga)
support/page.ts        onlySeedAgents, onlyRunsOf (dados determinísticos) e openPage (espera shell pronto)
support/runs.ts        cenários do ADR 0011, startRun/waitForStatus (poll), kinds/kindsWithoutRecall/payloadsOf,
                       aprovações, onlyApprovalsOf, cancelQuietly
support/knowledge.ts   fase 3: ingest/search/memórias pela API, qaCode, onlyDocumentsOf/onlyHitsOf/onlyMemoriesOf
support/axe.ts         axe (WCAG 2.x A/AA + best-practice) depois das animações; falha em serious/critical
tests/api|ui|visual|a11y
```

Complexidade ciclomática fica fora daqui: `scripts/complexity.sh` (raiz), relatório em
`docs/evidencias/complexidade/`.
