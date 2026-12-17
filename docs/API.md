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
| DELETE | `/api/agents/{slug}` | remove agente dinâmico (sementes → 403) | 1 |
| GET | `/api/runs?agent=&status=&page=` | lista runs (`Paginated<Run>`) | 1 |
| GET | `/api/runs/{id}` | run + steps + filhos (`RunWithSteps`) | 1 |
| POST | `/api/runs` | inicia run (`StartRunInput`) → 202 com `Run` (status `queued`) | 2 |
| GET | `/api/runs/{id}/events` | SSE: replay dos steps + eventos ao vivo (`RunEvent`) | 2 |
| POST | `/api/runs/{id}/cancel` | cancela | 2 |
| GET | `/api/approvals?status=pending` | aprovações pendentes (`Approval[]`) | 2 |
| POST | `/api/approvals/{id}/approve` \| `/deny` | decisão humana (`{reason?}`) | 2 |
| GET | `/api/tools` | tools do registro (`ToolInfo[]`) | 2 |
| GET | `/api/models` | modelos do OpenRouter com tools (`ModelInfo[]`, cache) | 2 |
| POST | `/api/knowledge/documents` | ingere documento (texto/markdown) | 3 |
| GET | `/api/knowledge/documents` | lista documentos | 3 |
| GET | `/api/memories?agent=` | memória hard por agente | 3 |

Erros: `422` com `{message, errors}` em validação, `404`, `403`. CORS liberado para `http://localhost:3000`.
