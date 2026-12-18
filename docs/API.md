# API da Colmeia: contrato REST + SSE

> Tipos em `packages/contracts/src/index.ts`. Base: `http://localhost:8080/api`. JSON em snake_case.
> **Por quê um contrato escrito antes do código?** Backend e frontend são feitos em paralelo (por
> agentes especialistas diferentes). O contrato é o "acordo" entre eles: cada lado pode ser
> construído e testado sem esperar o outro.

| Método | Rota | O que faz | Fase |
|---|---|---|---|
| GET | `/up` | health check | 1 |
| GET | `/api/agents` | lista agentes (`Agent[]`) | 1 |
| GET | `/api/agents/{slug}` | um agente | 1 |
| POST | `/api/agents` | cria agente dinâmico (`AgentInput`) → 201 | 1 |
| PUT | `/api/agents/{slug}` | edita agente (sementes: só modelo/effort/provedor/limites) | 1 |
| DELETE | `/api/agents/{slug}` | remove agente dinâmico (sementes → 403; com runs no ledger → 409, para não apagar histórico) | 1 |
| GET | `/api/runs?agent=&status=&page=` | lista runs (`Paginated<Run>`) | 1 |
| GET | `/api/runs/{id}` | run + steps + filhos (`RunWithSteps`) | 1 |
| POST | `/api/runs` | inicia run (`StartRunInput`) → 202 com `Run` (status `queued`); execução no worker (ADR 0010) | 2 |
| GET | `/api/runs/{id}/events` | SSE: replay dos steps + eventos ao vivo (`RunEvent`); fecha após `done` | 2 |
| POST | `/api/runs/{id}/cancel` | cancela | 2 |
| GET | `/api/approvals?status=pending` | aprovações pendentes (`Approval[]`) | 2 |
| POST | `/api/approvals/{id}/approve` \| `/deny` | decisão humana (`{reason?}`) | 2 |
| GET | `/api/tools` | tools do registro (`ToolInfo[]`) | 2 |
| GET | `/api/models` | modelos do OpenRouter com tools (`ModelInfo[]`, cache) | 2 |
| POST | `/api/knowledge/documents` | ingere documento (`IngestDocumentInput`) → 201 `KnowledgeDocument` | 3 |
| GET | `/api/knowledge/documents` | lista documentos, do mais novo (`KnowledgeDocument[]`) | 3 |
| DELETE | `/api/knowledge/documents/{id}` | remove documento e seus chunks → 204 | 3 |
| GET | `/api/knowledge/search?q=&top_k=` | busca híbrida (`KnowledgeHit[]`), a mesma da tool `search_knowledge` | 3 |
| GET | `/api/memories?agent=` | memória hard (`Memory[]`), do mais novo; sem `agent` lista todas | 3 |
| POST | `/api/memories` | cadastra fato (`MemoryInput`) → 201 `Memory` | 3 |
| DELETE | `/api/memories/{id}` | esquece um fato → 204 | 3 |

Erros: `422` com `{message, errors}` em validação, `404`, `403`, `409`.

**Detalhes de comportamento (fase 1):** `PUT` é parcial (campo omitido = mantém). Em sementes, mudar
campo controlado pelo código → 422 por campo. O slug é gerado do nome no `POST` e não muda depois; os
slugs das sementes são reservados. `GET /api/agents` lista as sementes primeiro. `GET /api/runs` vem do
mais novo para o mais antigo, 20 por página. CORS liberado para `http://localhost:3000`.

**Payloads dos steps:** cada `kind` tem um formato fixo (`StepPayloads` no contrato), sempre com `summary`.

## Fase 3: memória e conhecimento (o que, por que e como)

**Base de conhecimento (RAG).**
- `POST /api/knowledge/documents` valida `title` (obrigatório, ≤255), `source` (opcional, ≤500; padrão =
  título) e `content` (obrigatório, ≤200 000 caracteres). **Por quê o guardrail aqui:** um documento é
  conteúdo externo que vai parar no contexto dos agentes. Se ele tenta anular as instruções (*prompt
  injection*) ou carrega um segredo (chave, token), a API responde **422** com
  `errors.content = ["Documento recusado pelos guardrails: ..."]` e nada é gravado (ADR 0012).
- **Como:** o texto vira chunks de ~500 tokens (≈380 palavras) com sobreposição de ~50 (≈40 palavras),
  respeitando parágrafos; cada chunk vira um vetor de 384 dimensões (ADR 0009) e vai para
  `chunks.embedding` (pgvector, índice HNSW por cosseno). Tudo numa transação.
- `GET /api/knowledge/search?q=&top_k=` (`top_k` 1..8, padrão 4; `q` com menos de 2 letras → `[]`):
  pega os vizinhos mais próximos por cosseno e reordena com um bônus de palavra-chave.
  `score = min(1, max(0, cosseno) + 0.2 × fração das palavras da pergunta presentes no trecho)`;
  resultados com `score < 0.3` são descartados (ruído). `excerpt` tem até 600 caracteres.

**Memória hard (longo prazo, por agente).**
- `POST /api/memories` (`agent_slug` existente; `content` 5..1000) passa pelo mesmo caminho da tool
  `remember_fact`: **mascara PII e segredos antes de gravar** (e-mail, CPF, telefone, chaves) e
  **não duplica**: um fato com similaridade ≥ 0.92 com outro do mesmo agente → **422** em `content`.
- No início de cada run, o harness recupera até 3 fatos do agente parecidos com o pedido
  (similaridade ≥ 0.3), põe no system prompt e grava um step `memory` com `operation: "recall"`.
  Sem fato relevante, não há step (o ledger não fica com passos vazios).

**Memória soft entre runs (conversa continuada).**
- `POST /api/runs` aceita `previous_run_id`: o run anterior precisa ser **do mesmo agente** e **já
  ter terminado**; senão **422** em `previous_run_id` (inexistente também é 422). O `Run` devolve
  `previous_run_id` (ou `null`).
- **Como:** o harness segue a cadeia `previous_run_id` (até 20 runs) e remonta a conversa a partir do
  ledger (step `input` = usuário, step `output` = agente). As últimas `SOFT_MEMORY_WINDOW` (padrão 6)
  mensagens entram na íntegra; as mais antigas viram um **resumo extrativo** (primeira frase de cada,
  sem LLM: determinístico e de graça). Grava um step `memory` com `operation: "soft_window"`
  (`items` = resumo + prévia de cada mensagem da janela).

**Dados sensíveis nos argumentos de tool.** Os argumentos gravados nos steps `llm_call`/`tool_call`, a
saída no `tool_result` e os `arguments` de `GET /api/approvals` vêm com PII e segredos mascarados
(`[e-mail oculto]`, `[segredo oculto]`...). A tool executa com os argumentos originais (ADR 0012).

**Steps novos no ledger** (formatos em `StepPayloads`): `retrieval` (gravado pela tool
`search_knowledge`: `query` + `hits`), `memory` com `operation` `recall` (início do run ou tool
`recall_memory`), `remember` (tool `remember_fact`) e `soft_window` (conversa continuada).
