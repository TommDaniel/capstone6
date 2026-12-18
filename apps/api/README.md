# Colmeia — API (`apps/api`)

API JSON da Colmeia, escrita em **Laravel for Rust** (Axum/Tokio) sobre **PostgreSQL 17 + pgvector**.
Porta **8080**. O painel (`apps/web`, porta 3000) consome esta API.

## O que tem aqui (fase 1)

| Parte | O que é | Por quê |
|---|---|---|
| Migrations | `agents`, `runs`, `run_steps`, `approvals`, `memories`, `documents`, `chunks` (vector 384 + HNSW), `tickets` | o schema do harness inteiro já existe, então as fases 2 e 3 só adicionam comportamento |
| Ledger só de inserção | um *trigger* no Postgres recusa `UPDATE`/`DELETE` em `run_steps` | o "livro-razão" não pode reescrever a história, e isso é garantido pelo banco, não só por convenção |
| `RunStatus::can_transition_to` | máquina de estados do Run (padrão *State*) num único `match` | transições válidas ficam num lugar só e têm testes unitários |
| Seeder | os 4 agentes semente (Maestro, Pesquisador, Operador, Revisor) | idempotente: rodar de novo atualiza o que o código controla (instruções, tools) e **preserva** o que o usuário escolheu no painel (modelo, effort, provedor, modo, limite) |
| `GET/POST/PUT/DELETE /api/agents` | CRUD de agentes | sementes: `PUT` só altera modelo/effort/provedor/modo/limite (outros campos dão 422) e `DELETE` dá 403 (ADR 0004) |
| `GET /api/runs`, `GET /api/runs/{id}` | lista paginada (filtros `agent`, `status`) e detalhe com steps em ordem de `seq` e runs filhos | é o que o painel usa para inspecionar o ledger |
| CORS | só `http://localhost:3000` (e `127.0.0.1:3000`) | o navegador do painel pode chamar a API, outros sites não |

## O que tem aqui (fase 2): o harness

O harness mora em `src/harness/` (domínio próprio). Ele é o "motor" que pega um pedido, conversa com o
LLM, executa ferramentas, pausa para um humano quando precisa e grava **cada passo** no ledger.

### Como um run anda

```
POST /api/runs ─► run "queued" + job ExecuteRun ─► 202 (o painel abre o SSE)
worker: guardrails de entrada ─► ContextBuilder ─► LOOP { LLM ─► tools } ─► guardrails de saída ─► output
        tool sensível? ─► approval + status awaiting_approval ─► o job TERMINA (nada fica em memória)
POST /api/approvals/{id}/approve|deny ─► job ResumeRun ─► conversa reconstruída DO LEDGER ─► loop continua
sucesso + chain_to? ─► run do Revisor (trigger chain) entra na fila
```

### Cada peça: o que, por que e como

| Arquivo | O que é | Por que | Como |
|---|---|---|---|
| `engine.rs` | início, retomada e o loop | a atividade avalia justamente o loop: ele precisa ser nosso, visível e testável (ADR 0003) | `execute` e `resume` montam uma `Session` (conversa + contadores) e chamam `drive`: LLM → tool round → de novo, até o modelo parar de pedir tools ou um limite bater |
| `lifecycle.rs` | mudanças de status e finais (falhou, bloqueado, limite) | padrão **State**: toda transição passa por `RunStatus::can_transition_to` | `transition` relê o status do banco antes de mudar, então um run cancelado pelo usuário nunca é sobrescrito pelo worker |
| `llm/` | `LlmProvider` com `OpenRouterProvider` e `ScriptedProvider` | **Strategy + Adapter**: trocar o LLM real pelo roteirizado sem mudar o loop; o formato do OpenRouter fica isolado num arquivo | OpenRouter: `POST /chat/completions` (tools, `tool_choice`, `reasoning.effort` só se o modelo aceitar, objeto `provider`, `usage.cost`). Roteirizado: cenários JSON em `resources/scenarios/` |
| `routing.rs` | `AgentRouter`: `JevRouter`, `LlmRouter`, `ScriptedRouter` | **Strategy + fallback**: o Maestro pergunta ao JEV (decisão `choice`, barata e rápida) para quem delegar | qualquer erro do JEV, opção inválida ou confiança < `JEV_MIN_CONFIDENCE` (0,5) cai no `LlmRouter` (a escolha do próprio LLM do Maestro). A decisão vira o step `routing` |
| `tools/` | `Tool` + `ToolRegistry` (8 tools) | **Command + Registry**: o loop não conhece nenhuma tool pelo nome; adicionar uma tool = um struct + uma linha no registro. O registro também valida as tools dos agentes no CRUD | cada tool tem `input_schema` (JSON Schema), `is_sensitive` e `execute`. Os argumentos são validados **no servidor** (`tools/schema.rs`) antes de executar |
| `guardrails.rs` | `GuardrailChain` de entrada e de saída | **Chain of Responsibility**: regras independentes em sequência, cada uma passa, mascara ou bloqueia (ADR 0005) | entrada: `max_length`, `secrets` (bloqueia), `prompt_injection` (bloqueia), `pii` (mascara). Saída: `pii`, `secrets` (mascaram), `url_allowlist` (remove URLs fora da lista) |
| `events.rs` | `EventBus` → `LedgerWriter` + `TracingLog` | **Observer**: o harness só anuncia; gravar no banco e logar são assinantes separados | o `LedgerWriter` numera os steps (`seq`) a partir do maior `seq` do run, então um run retomado por outro job continua a contagem |
| `context.rs` | `ContextBuilder` | **Builder**: o pedido ao LLM é montado por partes testáveis | system = instruções do agente + regras da plataforma + time delegável (para o Maestro) + fatos recuperados da memória hard e trechos RAG; depois a memória soft (as mensagens do próprio run) |
| `conversation.rs` | reconstrói a conversa a partir dos steps | provar que o ledger é **completo**: retomar depois de um HITL usa só ele (ADR 0010) | `input` → user, `llm_call` → assistant (+tool_calls), `tool_result` → tool |
| `handoff.rs` | `delegate_to_agent` e cadeia | multiagente: handoff síncrono (resultado do filho vira tool_result do pai) e cadeia para o Revisor | profundidade máxima 2; só agentes `is_delegable`; o filho tem `trigger=handoff` e `parent_run_id` |
| `limits.rs` | tetos por run | limites explícitos (critério do professor) | `single_shot` ≤ 2 chamadas (a 2ª sem tools), `loop` ≤ `max_iterations` (teto 12), tokens de saída somados, tempo de parede, nº de tool calls; resultado de tool grande é truncado e marcado `truncated` |
| `catalog.rs` | modelos com tools do OpenRouter | o painel só oferece modelos compatíveis e o provider só envia `effort` aceito | `GET /models?supported_parameters=tools`, cache de 1 h; no modo roteirizado, lista fixa (4 modelos semente + `typesafe/jev-router`) |
| `steps.rs` | payload tipado de cada step | o contrato `StepPayloads` é a fonte da verdade; tipar no Rust impede divergência | enum serializado "achatado", sempre com `summary` em português |

### Tools

| Tool | Sensível | Como funciona |
|---|---|---|
| `calculator` | não | parser próprio (descida recursiva) de `+ - * / % ^` e parênteses, **sem eval** |
| `fetch_url` | não | só domínios de `FETCH_URL_ALLOWLIST`; bloqueia localhost, IPs privados/link-local/CGNAT e IP literal; resolve o DNS e recusa se apontar para IP interno (SSRF); não segue redirect; extrai texto do HTML; 512 KB no máximo. Modo roteirizado: fixture local |
| `github_search_issues` | não | API de busca pública do GitHub (`GITHUB_TOKEN` opcional). Modo roteirizado: fixture |
| `create_ticket` | **sim (HITL)** | grava em `tickets` só depois da aprovação humana |
| `delegate_to_agent` | não | roteamento (`AgentRouter`) → run filho síncrono → resposta do filho |
| `search_knowledge`, `remember_fact`, `recall_memory` | não | RAG (busca híbrida no pgvector, grava step `retrieval`) e memória hard por agente (PII mascarada antes de gravar, deduplicação). Ver ADR 0012 |

### Endpoints novos

`POST /api/runs` (202) · `GET /api/runs/{id}/events` (SSE: replay + polling de ~300 ms, eventos `step`/`status`/`done`,
fecha após `done`) · `POST /api/runs/{id}/cancel` (409 se já terminou) · `GET /api/approvals?status=` ·
`POST /api/approvals/{id}/approve|deny` (`{reason?}`, 409 se já decidida) · `GET /api/tools` · `GET /api/models`.

### Modo roteirizado (`LLM_PROVIDER=scripted`, padrão)

Sem chave nenhuma, o `ScriptedProvider` escolhe um cenário pelo agente + gatilho no texto e toca um
"turno" por iteração (o turno é o número de respostas do assistente já na conversa, então a retomada
depois de uma pausa continua no ponto certo). Gatilhos: `#calc`, `#ticket`, `#issues`, `#fetch`,
`#loop-infinito`, `#delegar`, `#vazar-pii`, `#args-invalidos` e, da fase 3, `#rag`, `#lembrar`,
`#recordar`, `#memoria`, `#continuar`, `#chamado-com-contato`. Injeção de prompt e segredos no texto
são barrados antes de chegar ao "LLM". Com `LLM_PROVIDER=openrouter` e `OPENROUTER_API_KEY`, tudo
passa a usar os modelos reais de cada agente e o JEV no roteamento.

### Variáveis do harness

`LLM_PROVIDER`, `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_APP_TITLE`, `JEV_MODEL`,
`JEV_MIN_CONFIDENCE` (0,5), `GITHUB_TOKEN`, `FETCH_URL_ALLOWLIST`, `RUN_MAX_TOKENS_OUT` (8000),
`RUN_MAX_SECONDS` (180), `RUN_MAX_TOOL_CALLS` (16), `TOOL_OUTPUT_MAX_CHARS` (4000), `INPUT_MAX_CHARS` (8000).

### Testes do harness

- **Regressão (runs dourados):** `tests/harness.rs` roda cada cenário do ADR 0011 pelo loop real e compara
  a sequência `kind + summary` dos steps e o status final com snapshots `insta` em `tests/snapshots/`.
  Mudou o loop e mudou um run? O teste quebra. Para aceitar uma mudança intencional:
  `INSTA_UPDATE=always cargo test --test harness` e revisar o diff dos `.snap`.
- **Estratégias reais sem rede:** `tests/openrouter.rs` usa o `client::fake()` do framework para fingir o
  OpenRouter e o JEV (formato exato de request/response, fallback do JEV, erro do provedor).
- **HTTP:** `tests/runs.rs` (202, SSE, cancelamento), `tests/approvals.rs`, `tests/catalog.rs`.
- **Unitários:** guardrails, calculadora, SSRF/allowlist, JSON Schema, limites, ContextBuilder, parser do OpenRouter.

### Limitações honestas

- O endpoint exato de decisões do JEV via OpenRouter não está confirmado: o `JevRouter` envia um
  `choice` como mensagem para `~typesafe/jev-latest` e aceita `decisions[0]` no topo ou no conteúdo. Se o
  formato real for outro, o fallback para o LLM mantém tudo funcionando, e a montagem/leitura fica em
  duas funções (`jev_request`, `read_jev_choice`).
- Tool calls paralelas são executadas **em sequência** (ordem determinística no ledger).
- Se o filho de um handoff pausar para aprovação, o pai recebe um tool_result de erro e segue; o filho
  termina sozinho depois da decisão.
- O tempo de parede conta só enquanto o run executa (a espera humana não conta).
- Se o worker morrer no meio de um run, ele fica `running` (sem *reaper* ainda).
- O custo das chamadas de roteamento (JEV) ainda não é somado ao run.

## Como rodar

```bash
cargo run -- migrate        # cria as tabelas (o banco precisa da extensão vector disponível)
cargo run -- db:seed        # cria/atualiza os 4 agentes semente (pode rodar quantas vezes quiser)
cargo run                   # sobe em http://localhost:8080 (GET /up = health check)
cargo run -- queue:work     # worker que executa os runs (ADR 0010)
cargo test                  # testes unitários + HTTP contra o banco colmeia_test
```

Os testes usam `TEST_DATABASE_URL` (padrão `postgres://colmeia:colmeia@127.0.0.1:5432/colmeia_test`).
O framework cria cópias numeradas desse banco (`colmeia_test_1`, ...) para rodar em paralelo, e cada
teste roda numa transação desfeita no fim.

## Docker

```bash
docker build -t colmeia-api .
docker run -p 8080:8080 -e APP_KEY=base64:... -e DATABASE_URL=postgres://... colmeia-api
```

Imagem *multi-stage*: o estágio `builder` (rust) compila o binário em release (migrations e seeders vão
compilados dentro dele) e o estágio final (`debian:trixie-slim`, porque o ONNX Runtime do fastembed exige glibc ≥ 2.38) leva só o binário, roda como usuário
não-root e expõe a 8080. O `docker-entrypoint.sh` roda `migrate --force` e `db:seed --force` antes de
servir (use `SKIP_MIGRATIONS=1` para pular). No Compose, o serviço `worker` usa a mesma imagem com
`queue:work --concurrency=4 --sleep=1` e `SKIP_MIGRATIONS=1` (quem migra é a `api`). Os cenários e fixtures
(`resources/`) entram no binário em tempo de compilação (`include_str!`).
