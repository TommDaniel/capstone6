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
    knowledge/    api.ts · form.ts (regras puras da ingestão) · hooks/ (useDocuments, useIngestForm, useKnowledgeSearch)
                  · components/ (DocumentList, IngestForm, SearchLab, DeleteDocumentDialog) · pages/
    memory/       api.ts · form.ts · hooks/ (useMemories + mutações) · components/ (AgentMemory container, MemoryList, MemoryForm)
  lib/            api.ts (cliente HTTP tipado + ApiError), format.ts (pt-BR), highlight.ts (destaque sem acento), queryClient.ts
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
- **Conhecimento** (fase 3): base de documentos do RAG, ingestão e laboratório de busca (ver abaixo).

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

## Fase 3: o que entrou, por que e como

| Tela / peça | O que faz | Por que assim | Como |
|---|---|---|---|
| **Conhecimento** (`/conhecimento`) | Lista os documentos (título, fonte, nº de trechos, caracteres, data), ingere um documento novo (título, fonte opcional, texto colado **ou** arquivo `.md`/`.txt` lido no navegador, ou arrastado para o campo) e exclui com confirmação. | O professor precisa ver que o RAG é real: quanto texto entrou, em quantos trechos virou e de onde veio (a fonte que os agentes citam). | `useDocuments`/`useIngestForm`/`useDeleteDocument`. O arquivo é lido com `File.text()` e vai no mesmo JSON do `POST` (sem upload multipart). Título e fonte são sugeridos pelo nome do arquivo sem sobrescrever o que já foi digitado. Validação local com os limites da API (título, conteúdo até 200 mil); 422 aparece no campo. Sucesso anuncia "X entrou na base em N trechos" (`status`) e a linha nova acende em mel (`animate-fresh`) com o selo "novo". Exclusão em `<dialog>` nativo (nada de `window.confirm`), foco inicial em "Manter documento". |
| **Laboratório de busca** | Consulta + top-k (3/5/8) → hits com **barra de similaridade + número**, documento, fonte, nº do trecho e o trecho com os termos da consulta destacados. | É o mesmo `GET /api/knowledge/search` da tool `search_knowledge`: o developer vê, antes de rodar um agente, o que ele vai achar. O destaque ajuda a entender por que um trecho veio. | Consulta na URL (`?q=…&top_k=…`), como os filtros de runs: link compartilhável e voltar funciona. `keepPreviousData` deixa o resultado anterior (esmaecido, `aria-busy`) enquanto busca o novo. `lib/highlight.ts` compara sem acento e sem caixa ("configuracao" marca "configuração") mantendo os índices do texto original. Sem consulta, sugere títulos da base. |
| **Memória de longo prazo** (detalhe do agente) | Fatos do agente com a origem (`do run #N`, link, ou "cadastro manual") e a data; cadastro manual (5–1000 caracteres); esquecer um fato. | Memória hard tem que ser auditável e corrigível: se o agente "aprendeu" algo errado, o humano apaga. | `AgentMemory` (container) + `MemoryList`/`MemoryForm` (presentational). Cadastro entra no topo sem esperar o GET. Esquecer pede **confirmação em linha** (é pequeno e fácil de refazer, então modal seria peso demais): foco vai para "Manter", Esc cancela e o foco volta para a lixeira. |
| **Continuar conversa** (run terminado) | Compositor abaixo da resposta: a próxima mensagem vira um run novo do **mesmo agente** com `previous_run_id` e o usuário cai direto nele. | Memória soft entre runs: a conversa é uma cadeia de runs, e cada um continua auditável no ledger. | `useStartRun` com `{ agent_slug, input, previous_run_id }`. Só aparece em run que não está ativo. Ctrl+Enter envia. 422 de `input` aparece no campo. |
| **Conversa encadeada** (run que continua outro) | Acima do "Pedido", um bloco tracejado "Continua o run #N" (link + status) com a troca anterior (Você → agente) e, se houver, "que continuava o #M". Na ficha lateral, "Continua #N". | Ler de cima para baixo como um chat: a troca anterior, o pedido atual, a resposta e o compositor para a próxima. | `useRun(previous_run_id)` busca o run anterior; um fio tracejado liga o bloco ao "Pedido". A tela é remontada por `key={run.id}` ao trocar de run (linha do tempo e compositor recomeçam limpos). |
| **Steps `retrieval` e `memory`** | `retrieval`: consulta + cada trecho com barra de similaridade, documento, nº do trecho e termos destacados (ou "nenhum trecho passou do limiar"). `memory`: selo da operação (**lembrou** / **guardou** / **janela da conversa**) com uma frase do que significa e os itens (janela da conversa numerada, em ordem; fatos com célula de favo). | Mesma leitura do laboratório de busca: o que o agente viu de conhecimento e de memória fica explícito no ledger. | `steps/KnowledgeDetail.tsx`, registrado no mapa `kind → componente`. Família sálvia (conhecimento) do DESIGN.md. Mostra até 6 itens de memória e "e mais N no payload". |

### Rótulos estáveis para o QA (fase 3)

| Onde | Role e nome |
|---|---|
| Navegação | `link "Conhecimento"` (sem o selo "em breve") |
| Conhecimento · lista | `region "Documentos"` com `list "Documentos"`; cada `listitem` tem `heading` (h3) com o título e `button "Excluir {título}"`. Fonte URL vira `link` com "(abre em nova aba)". Vazio: `heading "A base ainda está vazia"` + `button "Adicionar o primeiro documento"` (leva o foco ao título) |
| Conhecimento · ingestão | `complementary "Ingestão"` → `form "Adicionar documento"` com `textbox "Título"`, `textbox "Fonte (opcional)"`, `textbox "Conteúdo (texto ou markdown)"`, input de arquivo com rótulo `"Carregar arquivo .md ou .txt"` (`getByLabelText`), `button "Adicionar à base"` ("Gerando trechos…" enquanto envia), `status` com "{título} entrou na base em N trechos." |
| Conhecimento · exclusão | `dialog "Excluir “{título}”?"` com `button "Manter documento"` (foco inicial) e `button "Excluir documento"` |
| Laboratório | `region "Laboratório de busca"` → `search "Buscar na base"` com `searchbox "Consulta"`, `group "Trechos (top-k)"` com `radio "3"`/`"5"`/`"8"`, `button "Buscar"`; `status` "N trechos para “{consulta}”"; `list "Resultados da busca"` com `meter "Similaridade do resultado N"` (`aria-valuenow` 0–100) e `heading` (h3) com o documento; termos destacados em `<mark>` |
| Agente · memória | `region "Memória de longo prazo"` → `list "Fatos lembrados"`, `link "Abrir run de origem #N"`, `button "Esquecer: {início do fato}"` → `group "Confirmar: esquecer “…”"` com `button "Manter"`/`"Esquecer"`; `form "Adicionar fato"` com `textbox "Novo fato"` e `button "Lembrar fato"` |
| Run · conversa | `region "Continuar conversa"` com `textbox "Próxima mensagem para {Agente}"` e `button "Continuar conversa"`; no run novo: `region "Conversa anterior"` com `link "Continua o run #N"`; na ficha `link "Run anterior da conversa #N"` |
| Run · steps | `list "Trechos encontrados"` com `meter "Similaridade do trecho N"`; memória: `list "Fatos lembrados"` (recall), `"Fatos guardados"` (remember), `"Trocas anteriores"` (soft_window, `<ol>`) |

## Markdown das respostas: o que, por que e como

| | |
|---|---|
| **O que** | Texto escrito pelo modelo aparece formatado (negrito, itálico, listas, `código`, blocos de código, citações, tabelas GFM, links): **Resposta** do run, conteúdo do step `llm_call`, step `output`, tarefa do `handoff` e a resposta anterior em **Conversa anterior**. O pedido do usuário, saídas de tools e JSON continuam texto/código puro. |
| **Por que** | Com modelos reais (OpenRouter) as respostas vêm em markdown e o painel mostrava `**` e `-` crus. |
| **Por que `react-markdown` (+ `remark-gfm`, `remark-breaks`) e não um renderer próprio** | É a lib consolidada do ecossistema unified/micromark (CommonMark completo, casos de borda como ênfase aninhada e links de referência já resolvidos) e **monta elementos React a partir da árvore, sem `innerHTML`**. Um parser próprio seria menor, mas cada caso de borda viraria um risco de segurança nosso. |
| **Como (segurança: o conteúdo é não confiável)** | `src/ui/Markdown.tsx`. Sem `rehype-raw` e sem `dangerouslySetInnerHTML`: HTML escrito no texto (`<script>`, `<img onerror>`, `<iframe>`) vira **texto literal** (plugin `remarkHtmlAsText`) e `skipHtml` fica como segunda trava. Toda URL passa por `lib/safeUrl.ts` (lista de **permissão**: só `http`/`https` absolutos; `javascript:`, `data:`, `vbscript:`, relativos etc. viram texto sem `<a>`). Links abrem com `target="_blank" rel="noopener noreferrer"` e avisam "(abre em nova aba)" ao leitor de tela. **Imagens nunca são carregadas** (rastreamento, conteúdo inesperado): viram o link "imagem: {alt}". |
| **Como (leitura)** | Duas variantes: `prose` (Resposta: títulos do modelo descem para h3–h6, abaixo do h2 da seção) e `compact` (steps e conversa anterior: títulos viram parágrafo em negrito, para não poluir o sumário de títulos da página). Quebra de linha simples vira `<br>` (o modelo escreve listas "à mão" assim). `lib/markdownText.ts` escapa `*` de contas (`(12*7)+3`), que pelo CommonMark virariam itálico (achado no E2E do `#calc`). Tipografia em `.md-favo` (`index.css`), só com tokens; tabelas e blocos de código rolam na horizontal com foco de teclado. `memo` evita refazer o parse a cada evento SSE. |
| **Testes** | `Markdown.test.tsx` (formatação, títulos por variante, tabela, link seguro e XSS: `<script>`, `<img onerror>`, `<iframe>`, `javascript:`/`data:`/`vbscript:`/relativo, link de referência, imagem), `safeUrl.test.ts`, `markdownText.test.ts` e um caso em `StepDetail.test.tsx`. Verificado no navegador nos dois temas com axe (WCAG 2 AA) sem violações; os snapshots visuais do E2E não mudaram (texto sem markdown sai idêntico). |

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

154 testes Vitest: helpers (`format`, `api`, `safeUrl`, `markdownText`, `jsonTokens`, `steps`, `labels`, `stream`, `form`, `highlight`, formulários de
ingestão e memória), hooks (`useKnowledgeSearch`/documentos e `useMemories` na fase 3, `useAgents`, `useRunStream` com `EventSource` falso em `src/test/eventSource.ts`: replay, dedupe, `done`,
reconexão e fallback), renderização de cada `kind` de step, diálogo de execução (atalho de demo, POST,
422, Esc), aprovações (aprovar, negar exige motivo), formulário de agente (validação, effort filtrado pelo
modelo, 422 por campo, semente somente leitura, PUT parcial, exclusão com 409) e as páginas montadas com o
roteador real (`renderRoute`) e `fetch` mockado por rota/método. Fixtures em `src/test/fixtures.ts` são
dados sintéticos. O jsdom não tem `<dialog>.showModal`: `src/test/setup.ts` traz um polyfill mínimo.

Screenshots de verificação (Playwright, API mockada, desktop 1440×900 e mobile 390×844, escuro e
claro) ficam em `screenshots/` (fora do git). Os da fase 2 começam com `f2-` e os da fase 3 com `f3-`
(conhecimento, ingestão, exclusão, vazio, memória do agente, conversa encadeada); todos passaram no axe
(WCAG 2 AA) sem violações. Fase 3 também cobre: página Conhecimento (lista, vazio com foco, validação, ingestão,
422 no campo, arquivo `.md` e tipo recusado, exclusão com diálogo, busca com URL), memória do agente (lista,
cadastro, 422, confirmação em linha com foco) e conversa encadeada (POST com `previous_run_id`, navegação e "Continua o run").

## Créditos de terceiros

| Item | Origem | Licença | Como foi adaptado |
|---|---|---|---|
| `src/ui/SpotlightCard.tsx` | [React Bits · SpotlightCard](https://reactbits.dev) (David Haz) | MIT + Commons Clause | versão enxuta com variáveis CSS, cor mel dos tokens, some em reduced-motion |
| `src/ui/HoneycombField.tsx` | geometria hexagonal do [React Bits · ShapeGrid](https://reactbits.dev) | MIT + Commons Clause | SVG estático leve no lugar do canvas; células "respiram" via CSS |
| Ícones | [lucide-react](https://lucide.dev) | ISC | traço 1.75 |
| Fontes | Bricolage Grotesque, Hanken Grotesk, JetBrains Mono via [Fontsource](https://fontsource.org) | OFL | self-hosted (funciona offline no Docker) |
| Animação | [Motion](https://motion.dev) | MIT | entrada da linha do tempo e expansão do payload |
| Markdown | [react-markdown](https://github.com/remarkjs/react-markdown), [remark-gfm](https://github.com/remarkjs/remark-gfm), [remark-breaks](https://github.com/remarkjs/remark-breaks) | MIT | sem `rehype-raw`; componentes próprios para link (só http/https), imagem (vira link) e tabela/código (rolagem com foco); estilos `.md-favo` com os tokens |
| Combobox de modelos, diálogo, etiquetas | próprios, seguindo o [ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/) (combobox, dialog modal) | — | sem biblioteca: `<dialog>` nativo e radios/checkboxes nativos com a cara dos tokens |
