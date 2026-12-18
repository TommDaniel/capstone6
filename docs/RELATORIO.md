# Relatório técnico: Capstone Módulo 6 · Colmeia

> Relatório da entrega. Cada seção responde **o que foi feito**, **por que foi feito assim** (com as
> alternativas consideradas) e **como funciona**. Os números vêm de [`evidencias/`](./evidencias/) e foram
> conferidos rodando os comandos. Quando algo não foi verificado, o texto diz isso.
> Data: 17/12/2026. Visão rápida e quick start no [README](../README.md).

## Sumário

1. [Objetivo e escopo](#1-objetivo-e-escopo)
2. [Decisões de projeto](#2-decisões-de-projeto)
3. [Arquitetura e ciclo de vida do run](#3-arquitetura-e-ciclo-de-vida-do-run)
4. [O harness em detalhe](#4-o-harness-em-detalhe)
5. [Tools](#5-tools)
6. [Memória e RAG](#6-memória-e-rag)
7. [Multi-modelo via OpenRouter](#7-multi-modelo-via-openrouter)
8. [Front-end](#8-front-end)
9. [Qualidade](#9-qualidade)
10. [Evidências de runs](#10-evidências-de-runs)
11. [Processo de desenvolvimento](#11-processo-de-desenvolvimento)
12. [Critérios × entrega](#12-critérios--entrega)
13. [Limitações honestas](#13-limitações-honestas)
14. [Caminho para produção](#14-caminho-para-produção)
15. [Conclusão](#15-conclusão)

---

## 1. Objetivo e escopo

**Objetivo do capstone** ([`contexto_capstone.txt`](../contexto_capstone.txt)): provar domínio de *harness*,
uso real de tools, loop de execução, memória e/ou RAG, coordenação multi-agente e governança básica, numa
plataforma onde se **cria, configura, executa e acompanha** agentes.

**O que a Colmeia entrega:** um painel privado para developers (React, porta 3000) e uma API (Rust, porta
8080) com:

| Exigido | Entregue |
|---|---|
| ≥2 agentes com papéis distintos (com trade-off) | 4 agentes semente (Maestro, Pesquisador, Operador, Revisor) + agentes dinâmicos criados no painel ([ADR 0004](./adr/0004-agentes-mistos.md)) |
| Harness com ledger input → saída → status | `runs` + `run_steps` só de inserção (garantido por *trigger* no Postgres), 8 status possíveis |
| Single-shot e loop | os dois, por agente e por run, com tetos |
| ≥2 tools com I/O estruturado | 8 tools com JSON Schema validado no servidor |
| Memória soft + (hard ou RAG) | os três: soft (entre runs), hard (fatos por agente) e RAG (busca híbrida em pgvector) |
| Guardrails ou HITL | os dois, mais limites explícitos |
| Coordenação multi-agente | orquestrador com roteador (JEV + fallback), handoff (run filho) e cadeia (Revisor) |
| Documentação | README, este relatório, 12 ADRs, contrato da API, vídeo tutorial |

**Fora do escopo (não obrigatório, decisão consciente):** cena 3D, voz, deploy em nuvem, billing e
autenticação. O caminho para isso está na [seção 14](#14-caminho-para-produção).

**Domínio escolhido e por quê.** Engenharia/ops: o time pergunta sobre a documentação interna (RAG), faz
contas de capacidade (calculadora), consulta issues e abre chamados (ação sensível → HITL). Esse domínio
exercita todos os critérios sem forçar nenhum ([`CONTEXTO.md`](./CONTEXTO.md)).

## 2. Decisões de projeto

Cada decisão grande tem um ADR com contexto, decisão, consequências e alternativas. Resumo:

| ADR | Decisão | Por quê | Alternativa descartada (e o motivo) |
|---|---|---|---|
| [0001](./adr/0001-stack-e-monorepo.md) | Turborepo + bun; API em **Laravel for Rust**; SPA React separada | portas 3000/8080 pedidas; a API (o harness) testável sozinha | Inertia dentro da API (mistura front e back); NestJS (usuário escolheu Rust) |
| [0002](./adr/0002-banco-postgres-pgvector.md) | um **PostgreSQL 17 + pgvector** para ledger, fila, memória e vetores | um serviço, transações ACID, inspecionável por SQL | Pinecone (SaaS, conta), Weaviate (mais um contêiner), SQLite (sem concorrência) |
| [0003](./adr/0003-harness-loop-manual.md) | **loop manual** em Rust | gravar cada passo, pausar no meio para um humano, impor tetos próprios | Mastra/LangGraph (outra linguagem, escondem o loop), agentes hospedados (perde o ledger) |
| [0004](./adr/0004-agentes-mistos.md) | agentes **mistos**: sementes no código + dinâmicos no banco | sementes previsíveis e cobertas por snapshot; dinâmicos flexíveis, mas limitados pelo servidor | só hard-coded (rígido), só dinâmicos (sem base confiável para testes) |
| [0005](./adr/0005-governanca-guardrails-hitl.md) | guardrails determinísticos em cadeia + HITL + limites rígidos | rápidos, gratuitos, testáveis e explicáveis; o Revisor (LLM) cobre o semântico | LLM-juiz em todo pedido (lento, caro, não determinístico) |
| [0006](./adr/0006-streaming-sse.md) | run ao vivo por **SSE** | fluxo só servidor → cliente; HTTP puro, reconecta sozinho | WebSocket (bidirecional sem necessidade), polling (atraso e custo) |
| [0007](./adr/0007-qualidade-testes.md) | snapshots de runs dourados, regressão visual, lizard, E2E | o que o harness **faz** vira teste; mesma métrica de complexidade para Rust e TS | só testes unitários (não pegam integração) |
| [0008](./adr/0008-openrouter-jev-multi-modelo.md) | **OpenRouter**, um modelo barato por agente (trocável) + **JEV** no roteamento | uma chave para tudo; roteamento é múltipla escolha, o que o JEV faz bem e barato | API da Anthropic direto (descartada pelo usuário), LiteLLM (mais um serviço), um modelo só |
| [0009](./adr/0009-embeddings-locais.md) | embeddings **locais** (MiniLM multilíngue, 384d) dentro da API | sem chave, sem custo, offline, português | embeddings via API (pagos), sidecar Python (mais um serviço) |
| [0010](./adr/0010-execucao-em-fila.md) | runs em **fila + worker**; pausa/retomada reconstruindo do ledger | HTTP rápido, HITL de qualquer duração, sobrevive a reinício | executar dentro da requisição (prende a conexão, perde estado ao reiniciar) |
| [0011](./adr/0011-provider-roteirizado.md) | `ScriptedProvider`: roteiros JSON determinísticos | testes e demo sem chave, sem rede e sem custo | mocks no código (ilegíveis para quem avalia) |
| [0012](./adr/0012-memoria-e-rag.md) | recall automático de fatos, conversa por `previous_run_id`, guardrail na ingestão, busca híbrida | efeitos de memória **garantidos** e auditáveis no ledger | depender de o modelo lembrar de chamar a tool (efeito aleatório) |

**Regra transversal sobre padrões de projeto:** só usamos um *pattern* quando há ≥2 implementações reais ou
um ponto de extensão concreto ([`REGRAS.md`](./REGRAS.md)). Exemplos: `LlmProvider` (OpenRouter e roteirizado),
`AgentRouter` (JEV, LLM e roteirizado), `Embedder` (fastembed e hashing), `GuardrailChain` (Chain of
Responsibility com 5 regras em 3 cadeias), `Tool` + `ToolRegistry` (Command + Registry com 8 tools), `RunStatus` (State),
`EventBus` (Observer). Tabela completa em [`ARQUITETURA.md` §3](./ARQUITETURA.md#3-componentes-e-design-patterns).

## 3. Arquitetura e ciclo de vida do run

### 3.1 Peças

```mermaid
flowchart TB
  WEB["apps/web (React) :3000"] -- "REST" --> API["api :8080<br/>handlers HTTP"]
  API -- "SSE (lê o ledger a cada ~300 ms)" --> WEB
  API -- "INSERT run queued + job" --> DB[("Postgres + pgvector")]
  DB -- "job ExecuteRun / ResumeRun" --> WK["worker<br/>(mesma imagem, queue:work)"]
  WK -- "steps, status, approvals" --> DB
  WK -- "chat/completions + JEV" --> OR["OpenRouter"]
```

A **API** só valida, grava e enfileira; quem executa o harness é o **worker** (mesma imagem Docker, outro
comando). Os dois só conversam **pelo banco**. Isso explica o SSE por *polling* do ledger (ver 3.4).

### 3.2 Máquina de estados (padrão State)

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> running
  queued --> cancelled
  running --> succeeded
  running --> failed
  running --> blocked: guardrail
  running --> limit_reached: teto
  running --> awaiting_approval: tool sensível
  running --> cancelled
  awaiting_approval --> running: aprovado ou negado
  awaiting_approval --> cancelled
  succeeded --> [*]
  failed --> [*]
  blocked --> [*]
  limit_reached --> [*]
  cancelled --> [*]
```

**Como:** todas as transições válidas ficam num único `match` (`RunStatus::can_transition_to` em
[`models/run.rs`](../apps/api/src/models/run.rs)). Toda mudança de status passa por `transition`
([`lifecycle.rs`](../apps/api/src/harness/lifecycle.rs)), que **relê o status do banco** antes de mudar:
assim um run cancelado pelo usuário nunca é sobrescrito pelo worker. **Por quê centralizar:** uma transição
inválida é um erro de programação; com um único lugar, ela tem teste próprio e não se espalha pelo código.

### 3.3 Ledger só de inserção

- `runs`: agente, input, output, status, modo, iterações, tokens, custo, `limit_hit`, `parent_run_id`
  (handoff), `previous_run_id` (conversa), `trigger` (`manual`, `handoff`, `chain`).
- `run_steps`: `seq`, `kind` (`input`, `output`, `llm_call`, `tool_call`, `tool_result`, `guardrail`,
  `approval`, `routing`, `handoff`, `retrieval`, `memory`, `error`), `payload` JSON tipado (sempre com
  `summary` em português) e duração.

**Por quê só inserção:** um livro-razão confiável não reescreve a história. Isso é garantido **pelo banco**
(um *trigger* recusa `UPDATE`/`DELETE` em `run_steps`), não só por convenção. **Consequência útil:** o
ledger é completo o bastante para **reconstruir a conversa** com o LLM; é isso que permite pausar e retomar
(3.5). E ele já é, por si só, a evidência de runs com tools invocadas.

### 3.4 Fila, worker e SSE

1. `POST /api/runs` → valida → grava o run `queued` → enfileira `ExecuteRun` → responde **202** com o run.
2. O worker (`queue:work --concurrency=4`) pega o job e roda o harness.
3. O painel abre `GET /api/runs/{id}/events` (SSE). O servidor manda primeiro o **replay** dos steps já
   gravados e depois lê `seq > último` a cada ~300 ms. Eventos: `step`, `status`, `done` (fecha a conexão).

**Por quê polling do ledger no SSE e não um canal em memória:** API e worker são processos diferentes. Ler o
ledger é simples, sobrevive a reinício e usa a mesma fonte da verdade. Custo: até ~300 ms de atraso.
Alternativa futura: `LISTEN/NOTIFY` do Postgres.

### 3.5 Pausa e retomada (HITL)

```mermaid
sequenceDiagram
  participant U as Humano (painel)
  participant A as API
  participant W as Worker
  participant L as Ledger (Postgres)
  W->>L: llm_call pede create_ticket
  W->>L: approval pending + step approval/requested
  W->>L: status awaiting_approval
  Note over W: o job TERMINA (nada fica em memória)
  U->>A: POST /api/approvals/{id}/approve (ou deny + motivo)
  A->>L: grava a decisão, enfileira ResumeRun
  L->>W: ResumeRun
  W->>L: lê steps e reconstrói a conversa
  W->>L: tool_result (executou, ou "negado pelo humano: motivo")
  W->>L: loop continua até output
```

**Por quê reconstruir do ledger em vez de manter o run em memória:** a espera humana pode durar horas; um
worker parado não pode segurar estado. Reconstruir prova que o ledger é completo e torna o sistema resistente
a reinícios ([ADR 0010](./adr/0010-execucao-em-fila.md)). A conversa é remontada em
[`conversation.rs`](../apps/api/src/harness/conversation.rs): `input` → mensagem do usuário, `llm_call` →
mensagem do assistente com `tool_calls`, `tool_result` → mensagem `tool`.

## 4. O harness em detalhe

### 4.1 O loop

[`engine.rs`](../apps/api/src/harness/engine.rs): `execute` (início) e `resume` (retomada) montam uma
`Session` (conversa + contadores) e chamam `drive`:

```
guardrails de entrada ─► janela soft (se previous_run_id) ─► recall de fatos ─► ContextBuilder
  ─► LOOP:
       checa tetos ─► chama o LLM ─► grava llm_call (modelo, tokens, custo, finish_reason, tools pedidas)
       sem tool_calls?  ─► sai do loop
       para cada tool_call (em sequência):
           valida argumentos contra o JSON Schema (no servidor)
           sensível?  ─► approval + awaiting_approval ─► FIM DO JOB
           executa ─► grava tool_call + tool_result (truncado se grande)
  ─► guardrails de saída ─► output ─► succeeded ─► (chain_to?) enfileira o Revisor
```

**Por quê validar no servidor mesmo com `strict`:** nem todo provedor do OpenRouter garante o `strict`, e os
`arguments` chegam como string JSON. Erro de validação ou de tool **volta ao LLM como resultado de erro**
(ele se adapta) e nunca derruba o run (cenário `#args-invalidos`).

### 4.2 Limites (valores reais)

| Limite | Valor padrão | Onde configura | O que acontece |
|---|---|---|---|
| Iterações no modo `loop` | `max_iterations` do agente (Maestro 6, Pesquisador 8, Operador 8), **teto rígido 12** no código | painel / [`limits.rs`](../apps/api/src/harness/limits.rs) | `limit_reached`, `limit_hit = iterations` |
| Chamadas no `single_shot` | 2 (a 2ª sem tools) | código | idem; se a chamada final vier sem texto → `failed` com explicação |
| Tokens de saída somados por run | 8000 | `RUN_MAX_TOKENS_OUT` | `limit_reached` (`tokens`) |
| Tempo de parede | 180 s (só enquanto executa; espera humana não conta) | `RUN_MAX_SECONDS` | `limit_reached` (`time`) |
| Tool calls por run | 16 | `RUN_MAX_TOOL_CALLS` | `limit_reached` (`tool_calls`) |
| Tamanho do resultado de tool | 4000 caracteres | `TOOL_OUTPUT_MAX_CHARS` | truncado e marcado `truncated` |
| Tamanho da entrada | 8000 caracteres | `INPUT_MAX_CHARS` | guardrail `max_length` bloqueia |
| Profundidade de handoff | 2 | código (`MAX_HANDOFF_DEPTH`) | `delegate_to_agent` devolve erro |

**Por quê tetos no servidor e não no prompt:** um prompt pede, um teto garante. Agentes dinâmicos podem ter
instruções ruins; o servidor não deixa um agente rodar para sempre. O step `error` grava **qual** limite bateu
(evidência: [`06-loop-infinito.json`](./evidencias/runs/06-loop-infinito.json), "teto de 8 chamadas ao LLM
atingido").
Com modelo real, o mesmo corte aparece em
[`LOOP-E-MULTIAGENTE.md`](./evidencias/LOOP-E-MULTIAGENTE.md#b-teto-de-iterações-com-modelo-real-run-3183):
o GPT-6 Luna precisava de 4 iterações, o teto era 2, e o harness parou antes da 3ª chamada (`limit_reached`,
metade do custo).

### 4.3 Guardrails (Chain of Responsibility)

[`guardrails.rs`](../apps/api/src/harness/guardrails.rs). Cada regra devolve **passa**, **mascara** ou
**bloqueia**; a cadeia grava um step `guardrail` com as regras checadas e o veredito.

| Cadeia | Regras (em ordem) | Efeito |
|---|---|---|
| Entrada | `max_length`, `secrets` (chaves `sk-…`, `ghp_…`, AWS, Slack, chave privada, `senha: …`), `prompt_injection` (frases como "ignore as instruções anteriores", "revele o system prompt", "jailbreak", em português e inglês), `pii` | as três primeiras **bloqueiam** (`blocked`, nenhum token gasto); `pii` **mascara** e-mail, CPF e telefone |
| Saída | `pii`, `secrets`, `url_allowlist` | mascaram; URLs fora de `FETCH_URL_ALLOWLIST` são removidas |
| Documento (ingestão no RAG) | `secrets` (bloqueia), `prompt_injection` | documento recusado com **422**, nada gravado |
| Argumentos gravados | `redact` (PII + segredos) | ledger, `tool_result` e cartão de aprovação mascarados; a tool recebe os **originais** |

**Por quê regex e não um LLM-juiz:** rápido, de graça, determinístico e testável. O Revisor (LLM em cadeia)
é a segunda camada, semântica ([ADR 0005](./adr/0005-governanca-guardrails-hitl.md)). **Por quê mascarar nos
argumentos:** o ledger dura para sempre; o dado sensível não pode morar nele. A tool ainda precisa do valor
real (um chamado com o e-mail de contato), então só o que é **gravado ou mostrado** é mascarado. Prova:
[`14-chamado-com-contato.json`](./evidencias/runs/14-chamado-com-contato.json) não tem o e-mail; o ticket no
Postgres tem ([`fase3-testes.md`](./evidencias/fase3-testes.md)).

### 4.4 HITL

Tools com `is_sensitive = true` (hoje `create_ticket`) **sempre** pausam. Não há configuração que desligue
isso, nem para agentes dinâmicos ([ADR 0004](./adr/0004-agentes-mistos.md)). O painel mostra a tool e os
argumentos exatos (mascarados) e exige **motivo** para negar. A negação vira um `tool_result` de erro
("negado pelo humano: motivo") e o LLM decide como seguir; o motivo fica no ledger (step `approval/denied`).

### 4.5 Roteamento (JEV + fallback) e handoff

[`routing.rs`](../apps/api/src/harness/routing.rs) e [`handoff.rs`](../apps/api/src/harness/handoff.rs).

1. O Maestro chama `delegate_to_agent` com a tarefa (e, opcionalmente, o agente que ele acha certo).
2. O `JevRouter` pergunta ao JEV (`~typesafe/jev-latest`) um `choice` entre os agentes **delegáveis**, usando
   a descrição de cada um como critério. A chamada é `POST {base}/decisions`, com `state` = a tarefa e
   `questions.agent = {type: "choice", criteria}`. A resposta vem em `answers.agent.choice`, com
   `probabilities` (formato confirmado com a chave real em 17/12/2026; o `/chat/completions` recusa o JEV).
3. **Fallback:** erro do JEV (a mensagem dele vai junto), `refusal`, opção inválida ou confiança abaixo de
   `JEV_MIN_CONFIDENCE` (0,5) → vale a escolha do próprio LLM do Maestro (`LlmRouter`), com
   `fallback_reason` gravado.
4. Step `routing`: roteador usado, escolhido, confiança, opções e **custo da decisão** (`cost_usd`). O painel
   mostra uma barra de confiança e o custo. O custo e os tokens do JEV (e os da pergunta extra ao LLM, se
   houver) são **somados ao run pai sem contar iteração**. Num run real, isso deu ~US$ 0,000008 e ~390
   tokens por decisão.
5. **Handoff:** cria o run filho (`trigger = handoff`, `parent_run_id`) e o executa **no mesmo job**, de forma
   síncrona. A resposta do filho vira o `tool_result` do pai.
6. **Cadeia:** quando o Maestro termina com sucesso e tem `chain_to = revisor`, um run do Revisor
   (`trigger = chain`) entra na fila com a resposta do Maestro como entrada. Um run de cadeia não encadeia de
   novo (evita ciclo).

**Por quê o JEV só no roteamento:** escolher um especialista é uma decisão de múltipla escolha, exatamente o
que o JEV faz rápido, barato e com probabilidade. Gerar texto e usar tools continua com modelos de chat.
**Por quê handoff síncrono:** o resultado do filho é a resposta da tool do pai; é o modelo mais simples de
explicar e de auditar (custo: o job do Maestro fica mais longo). Nos testes, o `ScriptedRouter` faz o papel
do JEV (evidência: "Roteador scripted escolheu operador (confiança 90%)").

## 5. Tools

[`harness/tools/`](../apps/api/src/harness/tools/). Cada tool é um objeto com `name`, `input_schema` (JSON
Schema), `is_sensitive` e `execute`. O loop não conhece nenhuma tool pelo nome: adicionar uma é um *struct* +
uma linha no registro (Command + Registry). O registro também valida as tools de agentes criados no painel.

| Tool | Sensível | Como funciona | No modo `scripted` |
|---|---|---|---|
| `calculator` | não | parser próprio (descida recursiva) de `+ - * / % ^` e parênteses. **Sem `eval`** | real |
| `create_ticket` | **sim** | grava em `tickets` só depois da aprovação | real (local) |
| `search_knowledge` | não | busca híbrida na base (seção 6); grava step `retrieval` | real |
| `remember_fact` | não | grava fato mascarado e sem duplicar | real |
| `recall_memory` | não | busca fatos do agente por similaridade | real |
| `delegate_to_agent` | não | roteamento + run filho (4.5) | real (roteador roteirizado) |
| `fetch_url` | não | só domínios da lista; recusa localhost, IP privado/link-local/CGNAT e IP literal; resolve o DNS e recusa IP interno (SSRF); não segue redirect; extrai texto; máx. 512 KB | *fixture* local |
| `github_search_issues` | não | API pública de busca do GitHub (`GITHUB_TOKEN` opcional) | *fixture* local |

**Por quê fixtures para as tools de rede no modo roteirizado:** os testes não podem depender da internet. As
outras seis tools rodam de verdade em qualquer modo, o que já cobre com folga o "≥2 tools reais".

## 6. Memória e RAG

### 6.1 Embeddings locais

**O que:** `paraphrase-multilingual-MiniLM-L12-v2`, 384 dimensões, versão ONNX quantizada int8 (~235 MB), via
crate `fastembed`, **dentro da API**. O modelo é baixado no build da imagem e funciona offline.
**Por quê:** sem chave, sem custo, multilíngue (documentos e perguntas em português) e sem um serviço Python à
parte. **Como:** o modelo carrega uma vez por processo, no primeiro uso; a inferência roda em
`spawn_blocking` para não travar o runtime que atende HTTP/SSE. Nos testes, o `HashingEmbedder` (*feature
hashing* de palavras, determinístico) gera vetores com **similaridade lexical de verdade**, então os testes
passam pelo mesmo SQL e pelo mesmo código da produção ([ADR 0009](./adr/0009-embeddings-locais.md)).
Medido com o modelo real: paráfrase "Deploys em produção são feitos nas sextas" × "O deploy de produção
acontece às sextas" = 0,95; frases sem relação entre 0,05 e 0,2.

### 6.2 RAG: ingestão e busca

- **Chunking:** ~500 tokens com sobreposição de ~50, contados em **palavras** (≈380 e ≈40) para não depender
  de tokenizador; parágrafos inteiros sempre que cabem. **Por quê:** o fastembed usa até 512 tokens, então o
  chunk inteiro entra no vetor; a sobreposição evita cortar uma resposta ao meio.
- **Armazenamento:** `chunks.embedding vector(384)` com índice HNSW por cosseno, tudo numa transação.
- **Busca híbrida:** pgvector traz os `top_k × 4` mais próximos por cosseno; cada um ganha
  `+0,2 × fração das palavras da pergunta presentes no trecho`; score limitado a 1; abaixo de **0,3** é
  descartado. **Por quê híbrida:** embeddings pequenos "borram" termos exatos (códigos, nomes); o bônus devolve
  a vantagem a quem tem o termo, sem perder a busca por sentido (a pergunta "em quanto tempo devolvem o
  dinheiro" acha "prazo para pedir reembolso" com 0,75, sem palavra em comum).
- **Guardrail na ingestão:** documento com segredo ou prompt injection → 422 (4.3).

### 6.3 Memória hard (longo prazo)

Fatos por agente na tabela `memories` (com embedding). `remember_fact` e `POST /api/memories` mascaram PII e
segredos **antes** de gravar e **não duplicam** (similaridade ≥ **0,92** com outro fato do agente). No início de
cada run o harness faz **recall automático**: até 3 fatos com similaridade ≥ 0,3 entram no system prompt e
viram um step `memory/recall` (sem fato relevante, nenhum step).

**Por quê 0,92:** fica acima de "às sextas" × "às segundas" (0,89, fatos **diferentes**) e abaixo de uma
paráfrase (0,95). **Por quê recall automático:** modelos baratos esquecem de chamar `recall_memory`; com o
recall no harness, "um run de amanhã usa um fato de hoje" é garantido ([ADR 0012](./adr/0012-memoria-e-rag.md)).

### 6.4 Memória soft (curto prazo, entre runs)

Um run pode continuar outro do **mesmo agente** e **já terminado** (`previous_run_id`; senão 422). O harness
segue a cadeia (até 20 runs) e remonta a conversa **pelo ledger** (`input` = usuário, `output` = agente). As
últimas `SOFT_MEMORY_WINDOW` (6) mensagens entram inteiras; as mais antigas viram um **resumo extrativo**
(primeira frase de cada). Step `memory/soft_window`. **Por quê só input/output:** a resposta final já passou
pelos guardrails e carrega o que importa; mandar tool calls antigas exigiria manter pares válidos no formato
OpenAI e gastaria tokens. **Por quê resumo extrativo:** determinístico, de graça e testável por snapshot.

### 6.5 Efeito observável (A/B)

O mesmo pedido `#rag qual é a senha de rádio da expedição polar Aurora?`:

| | Base | `retrieval` | Resposta |
|---|---|---|---|
| A ([09](./evidencias/runs/09-rag-sem-documento.json)) | sem o documento | nenhum trecho do assunto | diz que não encontrou, sem inventar |
| B ([10](./evidencias/runs/10-rag-com-documento.json)) | depois de ingerir o diário | 1 trecho, score 0,967 | cita "Diário da expedição polar Aurora", fonte `expedicoes/aurora.md` e o trecho |

A única variável é a base. Os roteiros leem **o que o harness colocou no contexto**, não o banco: se o
`ContextBuilder` quebrar, a resposta muda e o teste quebra ([ADR 0011](./adr/0011-provider-roteirizado.md)).

## 7. Multi-modelo via OpenRouter

Cada agente guarda `model`, `effort` e `provider_prefs` (objeto `provider` do OpenRouter: ordem, fallback,
coleta de dados, ordenar por preço/latência), todos editáveis no painel **sem deploy**.

| Agente | Modelo padrão | US$/1M (entrada/saída) | Effort | Por quê |
|---|---|---|---|---|
| Maestro (síntese) | `deepseek/deepseek-v4.1-flash` | 0,05 / 0,48 | low | bom raciocínio por preço baixo para planejar e juntar respostas |
| Maestro (roteamento) | `~typesafe/jev-latest` | ~US$ 0,000008 por decisão | — | decisão tipada e rápida |
| Pesquisador | `google/gemini-3.5-flash-lite` | 0,30 / 2,50 | low | contexto grande, bom em ler trechos e citar |
| Operador | `openai/gpt-6-luna` | 0,10 / 0,50 | low | muito barato e confiável em tool calling |
| Revisor | `anthropic/claude-haiku-5.5` | 0,10 / 0,50 | low | outra família de modelo = outro "olhar" na revisão |

Preços lidos de `GET /api/v1/models` do OpenRouter em 17/12/2026, com a chave real
([ADR 0008](./adr/0008-openrouter-jev-multi-modelo.md)). O Maestro passou de `medium` para `low` porque o
DeepSeek V4.1 Flash só aceita `none/low/high/max`. Com `medium`, o harness não enviava effort nenhum, e o
modelo usava o padrão `high`, que é mais caro.
Qualquer agente também pode usar **"Automático (JEV Router)"** (`typesafe/jev-router`). No teste real, ele
escolheu `google/gemini-4-neon` e o pedido custou ~43× o mesmo pedido no GPT-6 Luna (US$ 0,0060 × 0,00014).

**Como o harness evita configuração inválida:** o painel só lista modelos com `tools` em
`supported_parameters` (catálogo com cache de 1 h, [`catalog.rs`](../apps/api/src/harness/catalog.rs)); o
`reasoning.effort` só é enviado se o modelo aceitar aquele valor; `usage` (tokens e custo) de cada chamada vai
para o step `llm_call` e é somado no run.

## 8. Front-end

**Design** ([`apps/web/DESIGN.md`](../apps/web/DESIGN.md)): "um run é um favo sendo preenchido". O hexágono
sempre carrega um dado (tools do agente, iterações usadas/limite, cada step da linha do tempo). Fundo
própolis, mel como único acento, uma "paleta de forrageio" para famílias de step (pensar, controle humano,
conhecimento, ação, erro). Tema escuro padrão (o usuário é developer) e claro opcional. **Por quê um
documento de design:** sem um contrato visual, cada tela inventa a sua cor e o resultado vira template.

**Arquitetura do front** ([`apps/web/README.md`](../apps/web/README.md)): Container/Presentational (páginas
chamam hooks; componentes só recebem props), tipos vindos de `packages/contracts`, run ao vivo pelo SSE
escrevendo no **mesmo cache** do React Query (a tela não sabe se o dado veio do GET, do SSE ou do polling de
reserva), linha do tempo com um componente por `kind` de step (o TypeScript obriga a cobrir todos).

**Acessibilidade:** foco visível, "Pular para o conteúdo", navegação por teclado, `<dialog>` nativo com foco
preso, contraste AA nos dois temas, `prefers-reduced-motion` respeitado, `aria-live` anunciando steps novos.
Verificado com axe em todas as telas e estados, nos dois temas, desktop e mobile (seção 9).

## 9. Qualidade

| Camada | Ferramenta | O que garante | Resultado |
|---|---|---|---|
| Unitário (lógica crítica, TDD planejado no [ADR 0007](./adr/0007-qualidade-testes.md)) | `cargo test` | guardrails, state machine, calculadora, SSRF, JSON Schema, limites, ContextBuilder, parser do OpenRouter | incluídos nos 195 |
| Unitário + HTTP (API) | `cargo test` contra Postgres de teste (cada teste numa transação desfeita) | endpoints e ledger gravado certo | **195 passaram, 1 ignorado** (re-executado em 17/12/2026, após os runs reais) |
| **Regressão do harness** | `insta`: 20 snapshots de runs dourados ([`tests/snapshots/`](../apps/api/tests/snapshots/)) | qualquer mudança no que o loop faz (sequência `kind + summary` e status) quebra o teste | incluídos nos 195 |
| Estratégias reais sem rede | `client::fake()` do framework ([`tests/openrouter.rs`](../apps/api/tests/openrouter.rs)) | formato de request/response do OpenRouter e do JEV (`/decisions`, `refusal`, erro, custo somado ao pai), fallback, erro do provedor; as respostas falsas copiam as reais | incluídos nos 195 |
| Unitário (web) | Vitest + Testing Library | hooks (SSE com `EventSource` falso), formulários, páginas com roteador real | **154 passaram** (27 arquivos, re-executado em 17/12/2026) |
| E2E | Playwright: projetos `api`, `desktop` (1440×900), `mobile` (Pixel 7) | fluxos reais contra a stack Docker | **249 passaram** em 2 execuções seguidas (api 61, desktop 94, mobile 94) |
| Regressão visual | `toHaveScreenshot` (9 telas × 2 viewports) | mudança visual não intencional | incluída nos 249; `--repeat-each=3`: 255/255 |
| Acessibilidade | `@axe-core/playwright` (WCAG 2.0/2.1/2.2 A+AA + best-practice), falha em `serious`/`critical` | sem violações sérias | incluída nos 249 |
| Complexidade ciclomática | lizard (Rust e TS, mesmo critério), ESLint `complexity`, Clippy | CCN ≤ 10 por função, falha o build | **api 470 funções (média 2,24, máx. 10), web 654 (média 2,01, máx. 10), 0 acima** |

Fontes: [`fase3-testes.md`](./evidencias/fase3-testes.md) (E2E, complexidade, lint) e
[`complexidade/RESUMO.md`](./evidencias/complexidade/RESUMO.md) (top 10 por app, HTML e CSV). As contagens de
`cargo test` e Vitest foram conferidas de novo ao escrever este relatório; o E2E **não** foi re-executado
agora (o número é o da rodada registrada na fase 3).

**Evolução honesta:** a fase 1 terminou com 88/90 (contraste 4,34:1 no tema claro, corrigido no token); a
fase 2 com 161/174 (13 violações de a11y e 2 bugs, todos corrigidos e depois 174/174); a fase 3 encontrou um
bug real de SSE (o evento `done` se perdia e a tela dizia "terminou sem resposta"), que ganhou teste de
regressão antes da correção. Detalhes com reprodução em [`fase1`](./evidencias/fase1-testes.md),
[`fase2`](./evidencias/fase2-testes.md) e [`fase3-testes.md`](./evidencias/fase3-testes.md). **Por quê
deixar o teste vermelho até corrigir o app:** teste que falha por um problema real é evidência; ajustar o teste
esconderia o bug.

**Como os E2E ficam determinísticos num banco compartilhado:** cada teste filtra as respostas reais pelos ids
que ele criou, usa um assunto fictício próprio (a busca é por significado, então textos iguais empatariam) e
limpa no teardown; sem `waitForTimeout`, só asserções que esperam sozinhas ([`e2e/README.md`](../e2e/README.md)).

## 10. Evidências de runs

Gerados por [`scripts/evidencias.mjs`](../scripts/evidencias.mjs) contra a stack Docker (modo `scripted`):
JSON completo (`GET /api/runs/{id}`: run + steps + filhos) e print do painel. Índice comentado em
[`evidencias/runs/README.md`](./evidencias/runs/README.md).

| # | Cenário | Status | Critério | JSON | Print |
|---|---|---|---|---|---|
| 01 | `#calc`: loop com `calculator` | succeeded | loop + tool | [json](./evidencias/runs/01-calc.json) | [png](./evidencias/runs/01-calc.png) |
| 02 | `#ticket` aguardando | awaiting_approval | HITL | [json](./evidencias/runs/02-ticket-aguardando.json) | [png](./evidencias/runs/02-ticket-aguardando.png) |
| 03 | `#ticket` aprovado | succeeded | HITL + tool com efeito | [json](./evidencias/runs/03-ticket-aprovado.json) | [png](./evidencias/runs/03-ticket-aprovado.png) |
| 04 | `#ticket` negado com motivo | succeeded | HITL: negação volta ao LLM | [json](./evidencias/runs/04-ticket-negado.json) | [png](./evidencias/runs/04-ticket-negado.png) |
| 05 | `#delegar`: Maestro | succeeded | roteamento + handoff | [json](./evidencias/runs/05-delegar-maestro.json) | [png](./evidencias/runs/05-delegar-maestro.png) |
| 05 | `#delegar`: filho Operador | succeeded | handoff (`parent_run_id`) | [json](./evidencias/runs/05-delegar-filho-operador.json) | [png](./evidencias/runs/05-delegar-filho-operador.png) |
| 05 | `#delegar`: Revisor | succeeded | cadeia (`trigger = chain`) | [json](./evidencias/runs/05-delegar-revisor.json) | [png](./evidencias/runs/05-delegar-revisor.png) |
| 06 | `#loop-infinito` | limit_reached | loop com limite | [json](./evidencias/runs/06-loop-infinito.json) | [png](./evidencias/runs/06-loop-infinito.png) |
| 07 | prompt injection | blocked | guardrail de entrada | [json](./evidencias/runs/07-injecao-bloqueada.json) | [png](./evidencias/runs/07-injecao-bloqueada.png) |
| 08 | `#vazar-pii` | succeeded | guardrail de saída | [json](./evidencias/runs/08-vazar-pii.json) | [png](./evidencias/runs/08-vazar-pii.png) |
| 09 | `#rag` sem documento | succeeded | RAG A/B (A) | [json](./evidencias/runs/09-rag-sem-documento.json) | [png](./evidencias/runs/09-rag-sem-documento.png) |
| 10 | `#rag` com documento | succeeded | RAG A/B (B) | [json](./evidencias/runs/10-rag-com-documento.json) | [png](./evidencias/runs/10-rag-com-documento.png) |
| 11 | `#lembrar` | succeeded | memória hard (grava) | [json](./evidencias/runs/11-lembrar.json) | [png](./evidencias/runs/11-lembrar.png) |
| 12 | `#recordar` | succeeded | memória hard (recall) | [json](./evidencias/runs/12-recordar.json) | [png](./evidencias/runs/12-recordar.png) |
| 13 | `#continuar`: original | succeeded | memória soft | [json](./evidencias/runs/13-continuar-original.json) | [png](./evidencias/runs/13-continuar-original.png) |
| 13 | `#continuar`: continuação | succeeded | memória soft (`soft_window`) | [json](./evidencias/runs/13-continuar-continuacao.json) | [png](./evidencias/runs/13-continuar-continuacao.png) |
| 14 | `#chamado-com-contato` | succeeded | PII mascarada em args de tool | [json](./evidencias/runs/14-chamado-com-contato.json) | [png](./evidencias/runs/14-chamado-com-contato.png) |

**Runs com os modelos reais.** [`evidencias/runs-reais/`](./evidencias/runs-reais/README.md) tem 7 cenários
executados pelo OpenRouter, sem roteiro. O gasto total foi **US$ 0,0096**.

| Cenário | Modelos | Status | Tokens | Custo (US$) |
|---|---|---|---|---|
| Operador + calculadora | GPT-6 Luna | succeeded, 2 iter. | 1.159 / 51 | 0,000142 |
| Maestro → JEV → Operador → Revisor | DeepSeek + JEV (p = 1,0) + Luna + Haiku | succeeded (3 runs) | 2.738 / 225 (pai, com 388 do JEV) | 0,000299 + 0,000166 + 0,000230 |
| Pesquisador + `search_knowledge` | Gemini 3.5 Flash Lite | succeeded, citou o documento | 1.387 / 148 | 0,000787 |
| Ticket com HITL | Luna | awaiting_approval → aprovado → succeeded | 1.247 / 173 | 0,000212 |
| Prompt injection | — | blocked antes do LLM | 0 / 0 | 0 |
| Maestro → JEV → Pesquisador → Revisor | DeepSeek + JEV + Gemini + Haiku | succeeded (3 runs) | 3.046 / 420 | 0,000276 + 0,001125 + 0,000209 |
| "Automático" (JEV Router) | escolheu Gemini 4 Neon | succeeded | 1.487 / 105 | 0,006036 |

Esses runs acharam e corrigiram cinco problemas reais, cada um com teste de regressão:
1. o endpoint do JEV estava errado;
2. o custo do JEV ficava fora do run;
3. o preço `-1` (dinâmico) do JEV Router virava um número negativo;
4. o Maestro estava em `medium`, que o DeepSeek não aceita;
5. o ledger gravava o effort pedido em vez do effort enviado.

Detalhes no README da pasta.

**Como ler um JSON:** `status`, `iterations`, `tokens_in/out`, `cost_usd`, `limit_hit` resumem o run;
`steps[]` em ordem de `seq` contam a história (`llm_call.tool_calls` = o que o modelo pediu,
`tool_result.output` = o que a tool devolveu, `routing.confidence` = confiança do roteador); `children[]`
são os runs de handoff e cadeia. No modo roteirizado, `provider` é `scripted` e o custo é 0.

## 11. Processo de desenvolvimento

**Fases** (histórico do git, todas em 17/12/2026):

| Fase | Entrega | Commits |
|---|---|---|
| 0 | contexto, arquitetura, regras, ADRs 0001–0008, agentes e skills | `docs: fase 0` |
| 1 | schema do ledger, CRUD de agentes, painel com design próprio, stack no Compose, E2E + a11y + visual + complexidade | `chore: raiz Turborepo…`, `feat(api)`, `feat(web)`, `test: suíte E2E…` |
| 2 | harness completo (loop, tools, guardrails, HITL, JEV, handoff, SSE), fila/worker, telas de run ao vivo e aprovações | `docs: contrato e ADRs da fase 2`, `feat(api): harness completo…`, `feat(web)`, `test: E2E da fase 2…` |
| 3 | RAG com embeddings locais, memória hard/soft, PII mascarada no ledger, tela de Conhecimento | `docs: … fase 3`, `feat(api): RAG…`, `feat(web)`, `test: E2E da fase 3…` |
| 4 | README, este relatório, vídeo tutorial em Remotion | (esta entrega) |

**Como cada fase andou:** (1) **contrato primeiro** ([`API.md`](./API.md) + tipos em `packages/contracts`) e
ADRs da fase; (2) backend e frontend **em paralelo**, cada um por um agente especialista, contra o contrato;
(3) o agente de QA escreve os E2E, roda tudo duas vezes, registra falhas reais com reprodução; (4) correções
com teste de regressão antes; (5) evidências regeneradas. **Por quê contrato primeiro:** é o "acordo" que
deixa dois agentes trabalharem ao mesmo tempo sem esperar um ao outro.

**Agentes especialistas** (Claude Code, [`.claude/agents/`](../.claude/agents/)): `rust-backend-engineer`,
`agent-harness-engineer`, `frontend-ui-engineer`, `qa-playwright-engineer`, `docs-video-producer`. Cada um tem
escopo, regras e skills próprias. **Por quê separar:** contexto menor e focado por área, e revisão cruzada
(quem testa não é quem escreveu).

**Skills** (de skills.sh, versões em [`skills-lock.json`](../skills-lock.json)): as do Laravel for Rust
(escrever e testar), rust-best-practices, turborepo, docker-compose-patterns, multi-stage-dockerfile,
impeccable e web-design-guidelines (design e auditoria de UI), tailwind-design-system, react-bits,
playwright-best-practices, test-driven-development, verification-before-completion, systematic-debugging,
clean-code e as de Remotion. **Por quê:** dão aos agentes o "jeito certo" documentado de cada ferramenta (por
exemplo, a skill oficial do Laravel for Rust desencoraja abstrações especulativas, o que virou regra nossa).

## 12. Critérios × entrega

| Critério de aceitação | Atendido? | Onde ver |
|---|---|---|
| Harness: execução ponta a ponta; runs com I/O/status; loop com limite | sim | seções 3 e 4; evidências 01, 06 |
| Tools: ≥2 reais invocadas; I/O coerente | sim (8 tools, 6 reais em qualquer modo) | seção 5; evidências 01, 03, 10, 11 |
| Memória/conhecimento: soft + (hard ou RAG com efeito observável) | sim (os três) | seção 6; evidências 09–13 |
| Multi-agente: ≥2 papéis; handoff/cadeia/orquestração | sim (os três mecanismos) | seção 4.5; evidência 05; com modelos reais: [`LOOP-E-MULTIAGENTE.md`](./evidencias/LOOP-E-MULTIAGENTE.md) (2 handoffs + cadeia num pedido) |
| Governança: guardrail ou HITL; limites explícitos | sim (os dois + limites) | seções 4.2–4.4; evidências 02–04, 07, 08, 14 |
| Engenharia: código organizado, README claro, limitações honestas | sim | seções 9, 11, 13; [README](../README.md) |

## 13. Limitações honestas

Reunidas dos ADRs, dos READMEs e das evidências. Cada uma com o impacto e o motivo de ter ficado assim.

**LLM e roteamento**
- **Os modelos reais foram exercitados uma vez, à mão, e não entram na suíte automática.** Foram 7 cenários
  em [`runs-reais/`](./evidencias/runs-reais/README.md), por US$ 0,0096. Os testes continuam sem rede (o
  formato real foi copiado para os *fakes*). Os runs mostraram que o harness funciona com os quatro modelos
  e com o JEV. Uma amostra tão pequena, porém, não mede a taxa de acerto de cada modelo com as nossas tools.
  Para isso faltam *evals*.
- **O roteamento do JEV foi testado com poucas perguntas.** Nas duas chamadas reais ele escolheu certo, com
  probabilidade 1,0. Perguntas ambíguas não foram medidas, e é nelas que o limite de 0,5 e o fallback para
  o LLM entram em jogo.
- **No modo roteirizado as respostas são fixas** fora dos *placeholders* de contexto (o `#delegar` sempre
  calcula `(12*7)+3`, o `#ticket` sempre abre o mesmo chamado). Proposital, mas quem testar com outro texto
  verá a mesma resposta.

**Execução**
- **Sem *reaper*:** se o worker morrer no meio de um run, ele fica `running` para sempre.
- **Tool calls paralelas rodam em sequência** (ordem determinística no ledger; mais lento quando o modelo pede
  várias).
- **Handoff com filho pausado:** se o run filho pedir aprovação, o pai recebe um resultado de erro e segue; o
  filho termina sozinho depois da decisão, mas a resposta dele não volta ao pai.
- **Handoff síncrono** deixa o job do Maestro mais longo.
- **Argumentos após pausa:** se o mesmo turno tiver outras tool calls depois da que pausou, elas são
  retomadas a partir do ledger, ou seja, com os argumentos já mascarados.
- **O tempo de parede só conta enquanto o run executa** (a espera humana não conta). É uma escolha, mas
  significa que um run pode durar mais que 180 s no relógio.
- **SSE com até ~300 ms de atraso** (polling do ledger).

**Memória, RAG e guardrails**
- **Limiares calibrados com poucos exemplos** (0,3 para busca e recall; 0,92 para duplicata) e específicos
  deste modelo de embeddings. Perguntas muito curtas podem ficar abaixo de 0,3 (exemplo real registrado na
  fase 3: "qual a umidade mantida no viveiro?" não achou o documento; "qual é a umidade do viveiro de
  orquídeas?" achou com 0,78).
- **Resumo extrativo** da conversa antiga perde nuances.
- **Guardrails heurísticos:** pegam os padrões comuns de prompt injection, não todos. Um documento legítimo
  que *fala sobre* prompt injection é recusado na ingestão.
- **Qualidade de embedding** menor que a de modelos grandes via API (suficiente para o volume de um capstone).

**Infra e produto**
- **Imagem da API com 736 MB** (medido com `docker images`): binário com ONNX Runtime estático + modelo de
  ~235 MB + base Debian trixie. Antes dos embeddings era ~260 MB.
- **Primeiro embedding de cada processo leva ~1 s** (carregar o modelo).
- **Sem autenticação nem multiusuário**; Postgres exposto na 5432 para desenvolvimento.
- **Mensagens de validação do framework em inglês** (ex.: `"The agent slug field is required."`,
  `"The content field must be at least 5 characters."`); as mensagens do domínio (guardrails, harness) estão
  em português.
- **Laravel for Rust é beta:** a API do framework pode mudar (versão fixada no `Cargo.lock`).

**Testes**
- O E2E roda num banco de desenvolvimento compartilhado: runs e agentes `QA Form …` criados pelos testes
  ficam no ledger (por design, não se apaga histórico); `docker compose down -v` limpa.
- `e2e/` não tem tarefa de typecheck no turbo (faltam os tipos do Node).
- Um teste Vitest (`RunDetailPage.test.tsx`) falhou **uma vez** sob CPU cheia (compilação Rust em paralelo) e
  passou em todas as execuções seguintes; suspeita de timeout padrão de 1 s do `findByRole`. Não corrigido,
  registrado em [`fase3-testes.md`](./evidencias/fase3-testes.md).

## 14. Caminho para produção

Em ordem de prioridade, do que mais reduz risco ao que mais agrega:

1. **Segurança e acesso.** Autenticação (OAuth/SSO) e times/projetos com agentes, base e memória por time;
   segredos num cofre (Vault, AWS Secrets Manager) em vez de `.env`; Postgres só na rede privada; *rate limit*
   por usuário na API.
2. **Validar com modelos reais.** Rodar os mesmos cenários dos snapshots com `LLM_PROVIDER=openrouter` como
   **evals** (sem exigir texto igual, checando tools chamadas, status e citações); confirmar o endpoint do JEV
   e somar o custo dele ao run; orçamento por agente/time com corte automático.
3. **Execução robusta.** *Heartbeat* do worker + *reaper* que devolve runs travados à fila; fila dedicada
   (Redis ou SQS, já suportados pelo framework) e workers escaláveis horizontalmente; tool calls paralelas com
   limite por tool; handoff assíncrono (o pai pausa até o filho terminar, como no HITL).
4. **Tempo real.** `LISTEN/NOTIFY` do Postgres (ou Redis pub/sub) no lugar do polling do SSE.
5. **Conhecimento em escala.** pgvector gerenciado (Neon, Aurora) ou banco vetorial dedicado
   (Pinecone/Weaviate) se o volume crescer; recalibrar limiares com um conjunto de perguntas maior; reranqueador;
   ingestão de PDFs e páginas com sincronização.
6. **Guardrails mais fortes.** Classificador de prompt injection (modelo pequeno) somado às heurísticas;
   política de PII configurável por time.
7. **Operação.** Contêineres em ECS/Fly.io/Railway; imagem da API menor (modelo de embeddings num volume ou
   serviço próprio); OpenTelemetry com um *span* por step (o ledger já tem os dados); CI rodando
   `bun run check` + E2E a cada PR; mensagens de validação traduzidas.
8. **Produto.** Créditos e cobrança por run (o próximo passo citado na aula), agendamento de runs e gatilhos
   por webhook.

## 15. Conclusão

A Colmeia atende todos os critérios de aceitação e, em memória e governança, vai além do mínimo (soft + hard +
RAG; guardrails + HITL + limites). O ponto central do trabalho é o **harness explícito**: um loop nosso, com
cada passo gravado num ledger que não pode ser reescrito e que é completo o bastante para pausar um run, esperar
um humano e retomá-lo do zero em outro processo. Isso deixa tudo **auditável** (o professor pode abrir qualquer
run e ver por que o agente fez o que fez) e **testável** (o modo roteirizado transforma comportamento de agente
em snapshot).

As limitações mais relevantes são a falta de validação com os modelos reais e de um *reaper* de runs travados.
Ambas têm caminho claro na seção 14. O que aprendemos de mais útil: decidir **onde** colocar a inteligência
(regex barata e determinística nos guardrails, JEV só na decisão de roteamento, LLM só onde precisa gerar texto)
pesa mais na qualidade e no custo do sistema do que a escolha do modelo.
