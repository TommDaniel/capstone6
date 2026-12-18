# Evidências de testes · Fase 3 (memória hard e soft, RAG, Conhecimento, PII em args de tool)

**Data:** 2026-12-17 (≈21:20–22:00, horário de Brasília) · **Ambiente:** Linux (Fedora), Chromium do
Playwright 1.66, stack `docker compose up -d --build` com db, api :8080, worker e web :3000 de pé,
`LLM_PROVIDER=scripted` (ADR 0011: nenhuma chamada ao OpenRouter). Embeddings locais (fastembed,
`paraphrase-multilingual-MiniLM-L12-v2`, ADR 0009) rodando de verdade dentro da API.

## O que foi testado e por quê

A fase 3 entrega o que faz um agente "aprender" e "consultar": a base de conhecimento (RAG), a memória de
longo prazo por agente (hard), a conversa continuada entre runs (soft) e o mascaramento de dados sensíveis
nos argumentos de tool. O risco desse tipo de recurso é ele "existir" sem ter efeito (a tool roda, mas a
resposta não muda). Por isso os testes provam o **efeito observável**:

- **RAG em A/B:** o MESMO pedido `#rag …` sobre um fato fictício responde "não encontrei" sem o documento e
  cita documento, fonte e trecho depois da ingestão. A única variável é a base.
- **Memória hard:** o fato gravado por `#lembrar` aparece em `GET /api/memories` e no painel do agente, e um
  run **novo** (`#recordar`) responde com ele, com o step `memory/recall` no ledger.
- **Memória soft:** "Continuar conversa" cria um run com `previous_run_id`, step `memory/soft_window` e a
  resposta retomando a troca anterior.
- **PII:** e-mail/telefone nos argumentos de `create_ticket` nunca aparecem no ledger, na aprovação nem na
  tela; aprovado, o ticket é aberto com os valores originais.

Os roteiros do ScriptedProvider leem do **contexto que o harness montou** (trecho, fatos, conversa), não do
banco: se o `ContextBuilder` quebrar, a resposta muda e o teste quebra (ADR 0011).

## Como (isolamento num banco compartilhado)

- A base de conhecimento é global e a memória é por agente; desktop, mobile e os temas do a11y rodam em
  paralelo. Cada teste usa um **assunto fictício só dele** + código aleatório. Por quê não basta o código: a
  busca é por significado, e dois documentos com o mesmo texto empatam no score (o "primeiro" vira sorteio);
  fatos com similaridade ≥ 0.92 no mesmo agente são deduplicados.
- Documentos e fatos criados entram nas fixtures `trackDocument`/`trackMemory` e são apagados via `DELETE`
  no teardown, mesmo se o teste falhar.
- Telas filtram as respostas **reais** da API pelos ids do teste (`onlyDocumentsOf`, `onlyHitsOf`,
  `onlyMemoriesOf`); a API continua sendo chamada de verdade.
- Regressão visual com textos fixos por projeto, tempos relativos ("há 3 segundos"), ids, `trecho N` e
  durações mascarados. Detalhes em `e2e/README.md`.

## Comandos executados

```bash
docker compose up -d --build                         # stack (scripted)
cd e2e
bunx playwright test tests/visual --update-snapshots # baselines novas e as que mudaram por design (ver abaixo)
bunx playwright test                                 # suíte inteira, execução 1
bunx playwright test                                 # suíte inteira, execução 2
bunx playwright test <specs da fase 3> tests/visual --repeat-each=3   # estabilidade extra
cd ../apps/api && cargo test
cd ../.. && bun run lint && bun run typecheck && bun run test && scripts/complexity.sh
node scripts/evidencias.mjs                          # evidências de runs (agora com os cenários da fase 3)
```

## Resultado E2E (real)

| Projeto | Testes | Execução 1 (56,3 s) | Execução 2 (55,0 s) |
|---|---:|---|---|
| `api` | 61 (+17 da fase 3) | 61 passaram | 61 passaram |
| `desktop` | 94 (+29) | 94 passaram | 94 passaram |
| `mobile` | 94 (+29) | 94 passaram | 94 passaram |
| **Total** | **249** (eram 174) | **249 passaram** | **249 passaram** |

Estabilidade extra: specs da fase 3 + toda a regressão visual com `--repeat-each=3`: **255/255 passaram**.
**Flakiness: nenhuma** nas duas execuções finais. (Antes de chegar lá, as execuções acusaram 4 fontes de
instabilidade **dos testes**, corrigidas no isolamento, e 1 **bug real do app**, corrigido; ver abaixo.)

### Testes novos da fase 3 (75 execuções)

| Arquivo | Testes | Prova |
|---|---:|---|
| `tests/api/knowledge.spec.ts` | 8 | ingestão 201 + `chunks_count`; documento longo em vários chunks; busca por paráfrase (score ≥ 0.3, fonte, ordem); `top_k` e consulta curta; DELETE 204 → some da busca → 404; 422 de validação, de prompt injection e de segredo (nada gravado) |
| `tests/api/memory.spec.ts` | 9 | A/B do RAG; `#lembrar` → `GET /api/memories` → `#recordar` (recall) → `#memoria`; recall sem fato não grava step vazio; duplicata (`duplicate_of`); cadastro manual (PII, 422, DELETE); `#continuar` (soft_window, cadeia de 3); sem `previous_run_id`; 422 de `previous_run_id` (inexistente, outro agente, run não terminado); `#chamado-com-contato` mascarado e aprovado |
| `tests/ui/knowledge.spec.ts` | 7 × 2 | adicionar colado e por arquivo `.md`; validação local; 422 de injeção no campo; laboratório (top-k, URL, `meter`); excluir pelo diálogo; run `#rag` com "Trechos encontrados" |
| `tests/ui/memory.spec.ts` | 4 × 2 | cadastrar/recusar duplicata/esquecer fato; fato do `#lembrar` com link para o run de origem e recall no run seguinte; "Continuar conversa"; PII mascarada no cartão de aprovação e em Aprovações |
| `tests/a11y/a11y-fase3.spec.ts` | 7 × 2 temas × 2 | axe sem violações `serious`/`critical` em todas as telas/estados novos |
| `tests/visual/visual.spec.ts` | +4 × 2 | snapshots de Conhecimento, memória do agente, run com RAG, run continuado |

### Testes que mudaram por design (não para esconder falha)

| Teste | Por quê mudou |
|---|---|
| `ui/pages.spec.ts` "conhecimento explica que chega na fase 3" | a tela placeholder virou a tela real; agora testa o estado vazio (convite leva o foco ao formulário) |
| `api/runs.spec.ts` `#fetch`, `#vazar-pii`, `#delegar` | falharam com um step `memory` extra: o banco de dev tem um fato do Pesquisador ("O deploy de produção acontece às sextas-feiras") e o harness faz **recall automático** de fatos parecidos com o pedido (ADR 0012, comportamento correto). A sequência exata continua exigida, sem o `memory/recall` (`kindsWithoutRecall`); o recall tem testes próprios |
| visual `detalhe do maestro` | a página ganhou a seção "Memória de longo prazo"; a lista é filtrada para vazia (o banco de dev tem um fato do Maestro) e a baseline foi regravada |
| visual `run concluído (#calc)` | ganhou o compositor "Continuar conversa" (baseline regravada, diff revisado) |
| visual `run aguardando aprovação` | baseline regravada com dígitos tabulares no `h1` (ver "instabilidades") |
| `a11y-fase2.spec.ts` | só refatoração: o helper do axe foi para `support/axe.ts` (reuso na fase 3) |

## Bug real encontrado e corrigido

**Run concluído mostrava "Este run terminou sem resposta."** (apps/web, `useRunStream`).

- **Reprodução:** "Continuar conversa" num run e o run novo demorar um pouco mais que o normal (aconteceu na
  suíte inteira, com carga; isolado passava). O painel mostrava status **Concluído**, mas a seção Resposta
  dizia "Este run terminou sem resposta." até recarregar a página. Saída do Playwright:
  ```
  Locator: getByRole('region', { name: 'Resposta' })
  Expected substring: "Continuando a nossa conversa: antes você disse \"#calc quanto é (12*7)+3?\""
  Received string:    "RespostaEste run terminou sem resposta."
  ```
- **Causa:** o SSE manda `status: succeeded` e logo em seguida `done` (com o run final). Ao aplicar o
  `status`, a página re-renderiza com o run inativo e desliga o stream (`enabled: false` → `close()`); o
  `done` chega numa conexão já fechada e se perde, então o run final (com `output`) nunca era buscado.
- **Correção:** ao receber um `status` terminal, o hook já invalida o detalhe do run (mesmo `finish` do
  `done`), e o React Query busca o run final. `apps/web/src/features/runs/hooks/useRunStream.ts`.
- **Teste de regressão (vermelho antes, verde depois):** `useRunStream.test.tsx` "status final sem done…",
  que reproduz a página (`useRun` + `useRunStream` com `enabled` derivado do status) e o fechamento antes do
  `done`. O mock de EventSource passou a ignorar eventos depois do `close()`, como o navegador real.
  No E2E, `ui/memory.spec.ts` "Continuar conversa" cobre o fluxo ponta a ponta.

## Instabilidades encontradas nos testes (corrigidas no isolamento)

1. **Empate de score no RAG:** testes do mesmo arquivo ingeriam o mesmo texto em paralelo; o run citava o
   documento de outro teste. Cada teste de busca ganhou assunto próprio.
2. **Dedup de fatos entre instâncias paralelas** (a11y: 2 temas × 2 projetos): fatos parecidos eram
   deduplicados e a limpeza de uma instância apagava o fato da outra. Assunto por tema×projeto.
3. **Largura do id do run:** o `h1 "Run #N"` é mascarado, mas a largura muda com os dígitos (fonte
   proporcional) e no mobile decidia se o selo de status quebrava de linha. O visual usa dígitos tabulares.
4. **`chunk_id` no JSON do `tool_result`** do snapshot do run com RAG: serial do banco, normalizado para 0.

Também: o helper de "esperar animações" do axe contava a decoração do estado vazio (favo `aria-hidden`
com opacidade fixa) como "animação em curso"; agora ignora `aria-hidden` (o axe também ignora).

## Outras verificações

| Verificação | Resultado |
|---|---|
| `cd apps/api && cargo test` | **189 passaram**, 0 falharam, 1 ignorado (12 binários de teste) |
| `bun run lint` (ESLint + `cargo fmt --check` + `clippy -D warnings`) | passou (2/2 tarefas) |
| `bun run typecheck` | passou (2/2 tarefas) |
| `bun run test` (turbo: cargo + vitest) | web **118 testes / 24 arquivos**, api como acima. **1 falha intermitente** na 1ª execução: `RunDetailPage.test.tsx › mostra métricas, resposta, linha do tempo e runs filhos` (3,4 s, rodando em paralelo com a compilação Rust); passou em 2 execuções seguidas do turbo (`--force`) e 3 do vitest isolado. Suspeita: `findByRole` com o timeout padrão de 1 s sob CPU cheia. Não corrigido (registro aqui) |
| `scripts/complexity.sh` | **PASSOU**: api 470 funções (CCN médio 2,24, máx. 10), web 654 funções (médio 2,01, máx. 10), 0 acima de 10. Relatório em `docs/evidencias/complexidade/` |
| `node scripts/evidencias.mjs` | 17 runs gravados (JSON + PNG) em `docs/evidencias/runs/`, incluindo os novos 09–14: RAG A/B, `#lembrar`, `#recordar`, `#continuar` (original + continuação) e `#chamado-com-contato` (0 ocorrências do e-mail no JSON) |

Verificado à parte, direto no Postgres: o ticket aberto pelo `#chamado-com-contato` aprovado tem o corpo
**original** (`Falar com maria.souza@empresa.com.br ou (11) 98765-4321 …`), enquanto ledger e aprovação
guardam a versão mascarada: a tool recebe os argumentos reais, só o que é gravado/mostrado é mascarado.

## Observações e pendências

- **Limiar 0.3 e perguntas curtas:** "qual a umidade mantida no viveiro?" **não** encontrou um documento
  que diz "No viveiro de orquídeas a umidade fica em 70%…" (nenhum resultado ≥ 0.3), enquanto "qual é a
  umidade do viveiro de orquídeas?" achou com 0.78. Não é bug (o limiar é decisão do ADR 0012), mas vale
  saber para a demo: perguntas muito curtas/genéricas podem cair abaixo do limiar.
- `e2e/` não tem `@types/node` nem tarefa de typecheck no turbo; `tsc -p e2e` acusa `process`/`Buffer`
  sem tipo (já acontecia com `process` antes da fase 3).
- Sobras no banco de dev: os testes apagam documentos e fatos; runs ficam no ledger (por design).
