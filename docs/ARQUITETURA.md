# Arquitetura — Colmeia

> Cada seção traz **o que é**, **por que foi feito assim** e **como funciona**. As decisões maiores
> têm um ADR próprio em [`adr/`](./adr/). Status: **proposta inicial (17/12/2026)**. Vai evoluir
> junto com o código. Quando algo mudar, o ADR correspondente é atualizado ou substituído.

## 1. Visão geral

```
┌──────────────────────── Turborepo (monorepo) ─────────────────────────┐
│                                                                       │
│  apps/web  (React + Vite + Tailwind)           :3000                  │
│     painel: agentes · runs ao vivo · aprovações · conhecimento        │
│            │  REST (JSON)  +  SSE (eventos do run ao vivo)            │
│            ▼                                                          │
│  apps/api  (Laravel for Rust · Axum/Tokio)     :8080                  │
│     HTTP ─► Casos de uso ─► HARNESS ─► LlmProvider (OpenRouter|Fake)  │
│                               │  ├─► AgentRouter (JEV | LLM)          │
│                               │  ├─► ToolRegistry (6 tools)           │
│                               │  ├─► GuardrailChain (in/out)          │
│                               │  ├─► ContextBuilder (memória + RAG)   │
│                               │  ├─► Embedder (MiniLM local, 384d)    │
│                               │  └─► EventBus ─► Ledger · SSE         │
│            │                                                          │
│            ▼                                                          │
│  PostgreSQL 17 + pgvector       :5432 (interno ao Docker)             │
│     agents · runs · run_steps · approvals · memories · documents      │
│     · chunks(embedding vector) · tickets · jobs (fila)                │
│                                                                       │
│  OpenRouter (externo): modelos de chat por agente + JEV (decisões)    │
│                                                                       │
│  apps/video (Remotion)   → vídeo tutorial renderizado para o README   │
│  e2e/       (Playwright) → E2E + regressão visual + acessibilidade    │
│  packages/contracts      → tipos TS gerados do contrato da API        │
└───────────────────────────────────────────────────────────────────────┘
```

**Por que separar front e back (em vez de Inertia, que o Laravel for Rust também oferece)?**
O enunciado pede front na porta 3000 e back na 8080, e queremos testar a API isoladamente (é ela
que o professor vai inspecionar como "harness"). Com dois apps, o front é uma SPA pura e o back é
uma API REST + SSE. → [`adr/0001-stack-e-monorepo.md`](./adr/0001-stack-e-monorepo.md)

## 2. O harness (o coração do projeto)

### 2.1 Ciclo de um Run

```
 input ─► [Guardrails de ENTRADA] ─► ContextBuilder ─► ┌─────────── LOOP ───────────┐
                                    (system + memória   │ 1. chama o LLM             │
                                     soft/hard + RAG)   │ 2. resposta tem tool_use?  │
                                                        │    não → sai do loop       │
                                                        │    sim → p/ cada tool:     │
                                                        │      valida JSON (schema)  │
                                                        │      sensível? → PAUSA     │
                                                        │        (awaiting_approval) │
                                                        │      executa, grava step   │
                                                        │ 3. iteração++ ; checa      │
                                                        │    tetos (iter/tokens/tempo)│
                                                        └────────────────────────────┘
                     ─► [Guardrails de SAÍDA] ─► grava output ─► status final
                     ─► (cadeia) dispara Revisor, se configurado
```

**Por quê um loop manual (e não um "runner" pronto ou agentes hospedados)?** Porque a atividade
avalia justamente o harness: precisamos **gravar cada passo**, **pausar para aprovação humana** no
meio do loop e **impor tetos** próprios. O LLM vem do **OpenRouter**, com um modelo por agente
(trocável no painel). → [`adr/0008-openrouter-jev-multi-modelo.md`](./adr/0008-openrouter-jev-multi-modelo.md) → [`adr/0003-harness-loop-manual.md`](./adr/0003-harness-loop-manual.md)

### 2.2 Máquina de estados do Run (padrão *State*)

```
queued ─► running ─┬─► succeeded
                   ├─► failed            (erro de LLM/tool não recuperável)
                   ├─► blocked           (guardrail barrou entrada ou saída)
                   ├─► limit_reached     (teto de iterações/tokens/tempo)
                   ├─► awaiting_approval ─► running (aprovado ou negado → segue)
                   │                    └─► cancelled
                   └─► cancelled         (usuário cancelou)
queued ─► cancelled   (cancelado antes de começar)
```

As transições válidas ficam num único lugar (`RunStatus::can_transition_to`). Qualquer transição
inválida é um erro de programação e tem teste próprio.

### 2.3 Modos e limites

| Modo | Comportamento | Teto |
|---|---|---|
| `single_shot` | 1 chamada ao LLM; se pedir tools, roda **uma** rodada e faz a chamada final | 2 chamadas ao LLM |
| `loop` | Repete até o LLM parar de pedir tools | `max_iterations` do agente (1–12, teto rígido 12) |

Limites globais por Run: tokens de saída somados, tempo de parede (wall-clock) e número de tool
calls. Bater em qualquer um encerra com `limit_reached` e grava **qual** limite foi atingido.

### 2.4 Ledger (Run + Steps)

- `runs`: agente, input, output, status, modo, iterações, tokens in/out, custo estimado, `parent_run_id`
  (handoff), `trigger` (`manual` | `handoff` | `chain`), timestamps.
- `run_steps` (**só inserção**, garantido também por um *trigger* no Postgres que recusa UPDATE/DELETE): `seq`, `kind` (`llm_call`, `tool_call`, `tool_result`,
  `guardrail`, `approval`, `handoff`, `memory`, `retrieval`), `payload` JSON, duração.

**Por quê só inserção?** Um ledger confiável não "reescreve a história". Para corrigir algo,
grava-se um novo step. Isso também é a **evidência de runs com tools invocadas** pedida na entrega.

## 3. Componentes e design patterns

> Regra que seguimos: **só usamos um pattern quando existem ≥2 implementações reais ou um ponto de
> extensão concreto**. O skill oficial do Laravel for Rust desencoraja abstrações especulativas, e
> concordamos com isso. Cada pattern abaixo tem a justificativa.

| Componente | Pattern | Por quê |
|---|---|---|
| `LlmProvider` (`OpenRouterProvider`, `ScriptedProvider`) | **Strategy** + **Adapter** | Trocar o LLM real por um "roteirizado" nos testes e no modo demo sem chave. O Adapter isola o formato do OpenRouter do resto do domínio |
| `AgentRouter` (`JevRouter`, `LlmRouter`) | **Strategy** + fallback | O Maestro decide para quem delegar com o JEV (decisão tipada, rápida, barata). Se a confiança for baixa, usa o LLM |
| `Embedder` (`FastEmbedEmbedder`, `HashingEmbedder`) | **Strategy** | Embeddings locais em produção (modelo MiniLM). Vetores determinísticos por *feature hashing* nos testes, com similaridade lexical de verdade |
| `Tool` trait + `ToolRegistry` | **Command** + **Registry** | Cada tool é um objeto com `name`, `schema`, `is_sensitive`, `execute`. O harness não conhece tools específicas: adicionar uma tool não muda o loop (aberto/fechado) |
| `GuardrailChain` | **Chain of Responsibility** | Guardrails independentes (tamanho, injeção de prompt, PII, segredos, lista de domínios) em sequência. Cada um pode passar, mascarar ou bloquear |
| `RunStatus` | **State** | Transições válidas centralizadas e testáveis |
| `EventBus` → `LedgerWriter`, `SseBroadcaster` | **Observer** | O harness emite eventos. Gravar no banco e transmitir ao vivo são assinantes separados |
| `ContextBuilder` | **Builder** | Monta o pedido ao LLM por partes (system, fatos hard, resumo da conversa anterior, memória soft), cada parte testável |
| `AgentFactory` | **Factory** | Cria o agente executável a partir da config (semente ou do banco) e valida as tools permitidas |
| Front: hooks `useRun`, `useRunStream` + componentes de apresentação | **Container/Presentational** | Lógica de dados separada da UI, o que facilita teste e regressão visual |

## 4. Memória e conhecimento

| Tipo | Onde fica | Como entra no contexto | Efeito observável |
|---|---|---|---|
| **Soft** (curto prazo) | `run_steps` do run e da cadeia `runs.previous_run_id` | conversa do run + das conversas anteriores: últimas N mensagens na íntegra + resumo extrativo das mais antigas (step `memory/soft_window`) | o agente retoma o que foi dito num run anterior (`#continuar`) |
| **Hard** (longo prazo) | tabela `memories` (por agente, com embedding) | `remember_fact` grava (PII/segredos mascarados, sem duplicar); no início de cada run os até 3 fatos mais parecidos com o pedido entram no system prompt (step `memory/recall`); `recall_memory` busca sob demanda | um run de amanhã usa um fato aprendido hoje (`#lembrar` → `#recordar`) |
| **RAG** | `documents` + `chunks.embedding vector(384)` (pgvector, HNSW cosseno) | `search_knowledge` faz busca híbrida: top-k por cosseno + bônus de palavra-chave (step `retrieval`) | a resposta cita trecho e fonte; sem o documento a resposta muda (teste A/B) |

**Onde fica no código.** `apps/api/src/knowledge/` (embedder, chunker, documentos, memórias) é usado
pelas tools (`harness/tools/knowledge.rs`), pelo harness (`harness/recollection.rs`: recall automático e
janela soft) e pelos endpoints (`/api/knowledge/*`, `/api/memories`).

**Ordem no início de um run:** guardrails de entrada → janela soft (se houver `previous_run_id`) →
recall de fatos → `ContextBuilder` (instruções, regras, time, fatos, resumo da conversa anterior) →
loop. Ao retomar após HITL, a janela soft é recalculada (os runs anteriores já terminaram, então é a
mesma) e os fatos são relidos do próprio ledger (não do banco, que pode ter mudado).

Embeddings: `paraphrase-multilingual-MiniLM-L12-v2` rodando **local** dentro da API (384 dimensões,
ONNX int8 via `fastembed`, modelo embutido na imagem Docker), sem chave e sem custo. Nos testes,
`HashingEmbedder` (determinístico, sem modelo). → [`adr/0009-embeddings-locais.md`](./adr/0009-embeddings-locais.md),
[`adr/0012-memoria-e-rag.md`](./adr/0012-memoria-e-rag.md)

## 5. Governança

1. **Guardrails de entrada:** tamanho máximo, heurística de *prompt injection*, detecção de segredos
   (chaves, tokens), mascaramento de PII (e-mail, CPF, telefone).
2. **Guardrails de saída:** mascaramento de PII/segredos, bloqueio de URL fora da lista permitida,
   validação de schema quando o agente tem saída estruturada.
3. **HITL:** tools marcadas `is_sensitive` pausam o Run (`awaiting_approval`). O painel mostra o que
   o agente quer fazer (tool + argumentos) e o humano aprova ou nega (com motivo). Negar devolve ao
   LLM um `tool_result` de erro, e o agente se adapta.
4. **Limites explícitos:** iterações, tokens, tempo, nº de tool calls, profundidade de handoff (máx. 2)
   e tamanho de resposta de tool (truncado e marcado).
5. **Tools de rede:** `fetch_url` só em domínios permitidos; nunca IPs privados (proteção SSRF).

## 6. Infra, portas e qualidade

| Serviço | Porta | Imagem/forma |
|---|---|---|
| web | 3000 | build Vite servido por Nginx (prod) / Vite dev |
| api | 8080 | binário Rust release (multi-stage, imagem final enxuta) |
| db | 5432 (só na rede Docker) | `pgvector/pgvector:pg17` |
| video (studio) | 3001 | só em desenvolvimento |

Qualidade (detalhes em [`REGRAS.md`](./REGRAS.md)): testes unitários (Rust + Vitest), testes HTTP da API,
**regressão** (snapshots de runs "dourados" com o `ScriptedProvider` + regressão visual no
Playwright), **complexidade ciclomática** (lizard ≤ 10 por função, em Rust e TS, falhando o build),
E2E Playwright de todos os fluxos, acessibilidade (axe).

## 7. Modelos por agente (padrões trocáveis no painel)

| Agente | Modelo (OpenRouter) | Effort |
|---|---|---|
| Maestro | `deepseek/deepseek-v4.1-flash` + JEV (`~typesafe/jev-latest`) para rotear | medium |
| Pesquisador | `google/gemini-3.5-flash-lite` | low |
| Operador | `openai/gpt-6-luna` | low |
| Revisor | `anthropic/claude-haiku-5.5` | low |

Qualquer agente pode usar **"Automático (JEV Router)"** (`typesafe/jev-router`). Justificativas e
preços em [`adr/0008`](./adr/0008-openrouter-jev-multi-modelo.md).

## 8. Perguntas em aberto

1. ~~Endpoint exato de *decisões* do JEV via OpenRouter~~ **Resolvida em 17/12/2026 com a chave real.**
   **O que:** é `POST {base}/decisions` (o `/chat/completions` responde 400 para o JEV), com `state` (a tarefa) e
   uma pergunta `choice` (`questions.agent`, critérios = descrição de cada agente delegável). A resposta é
   `answers.agent.choice` + `probabilities`, ou `refusal`, e traz `usage.cost`. **Como:** `JevRouter`
   (`jev_request`/`read_jev_choice`/`read_jev_usage`), com o mesmo fallback para o `LlmRouter`. O custo da
   decisão (~US$ 0,000008) é somado ao run pai sem contar iteração e aparece no step `routing`.
   **Por que importa:** sem isso, todo roteamento real cairia no fallback. Evidência:
   `docs/evidencias/runs-reais/` e [ADR 0008](adr/0008-openrouter-jev-multi-modelo.md).
