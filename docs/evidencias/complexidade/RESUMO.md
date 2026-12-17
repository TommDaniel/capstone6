# Complexidade ciclomática (lizard)

Gerado em 2026-12-17 19:54 por `scripts/complexity.sh` · limite: **CCN ≤ 10** por função.

**O que é:** CCN = número de caminhos independentes numa função (1 + cada `if`, `match` arm, `&&`, `||`, `?:`, laço...).
**Por quê:** cada caminho pede um caso de teste; acima de 10 a função fica difícil de testar e de ler (REGRAS §1).
**Como:** `uvx lizard` com o mesmo critério para Rust e TypeScript. Detalhe por função em `api.html`/`web.html` e `*.csv`.

| App | Funções | CCN médio | CCN máximo | Acima do limite | NLOC total |
|---|---:|---:|---:|---:|---:|
| api | 365 | 2.29 | 10 | 0 | 3672 |
| web | 501 | 2.03 | 10 | 0 | 3333 |

## Top 10 mais complexas: api

| # | CCN | NLOC | Função | Arquivo:linha |
|---:|---:|---:|---|---|
| 1 | 10 | 27 | `succeed` | `apps/api/src/harness/engine.rs:363` |
| 2 | 10 | 21 | `handle_call` | `apps/api/src/harness/engine.rs:263` |
| 3 | 10 | 14 | `kind` | `apps/api/src/harness/steps.rs:89` |
| 4 | 10 | 14 | `execute` | `apps/api/src/harness/engine.rs:36` |
| 5 | 9 | 30 | `call_llm` | `apps/api/src/harness/engine.rs:201` |
| 6 | 9 | 27 | `index` | `apps/api/src/http/handlers/run_events.rs:11` |
| 7 | 9 | 21 | `drive` | `apps/api/src/harness/engine.rs:173` |
| 8 | 9 | 13 | `check_url` | `apps/api/src/harness/tools/fetch_url.rs:62` |
| 9 | 9 | 12 | `has_type` | `apps/api/src/harness/tools/schema.rs:33` |
| 10 | 9 | 11 | `resume` | `apps/api/src/harness/engine.rs:59` |

## Top 10 mais complexas: web

| # | CCN | NLOC | Função | Arquivo:linha |
|---:|---:|---:|---|---|
| 1 | 10 | 51 | `ModelCombobox` | `apps/web/src/features/agents/components/form/ModelCombobox.tsx:25` |
| 2 | 10 | 43 | `StepItem` | `apps/web/src/features/runs/components/StepTimeline.tsx:58` |
| 3 | 9 | 29 | `ModelOption` | `apps/web/src/features/agents/components/form/ModelCombobox.tsx:140` |
| 4 | 9 | 22 | `LlmCallDetail` | `apps/web/src/features/runs/components/steps/LlmCallDetail.tsx:17` |
| 5 | 9 | 17 | `toRunEvent` | `apps/web/src/features/runs/stream.ts:37` |
| 6 | 8 | 45 | `ApprovalCard` | `apps/web/src/features/approvals/components/ApprovalCard.tsx:30` |
| 7 | 7 | 32 | `ProviderFields` | `apps/web/src/features/agents/components/form/RuntimeSection.tsx:83` |
| 8 | 7 | 27 | `RunAgentForm` | `apps/web/src/features/runs/components/RunAgentForm.tsx:44` |
| 9 | 7 | 16 | `RunDetailPage` | `apps/web/src/features/runs/pages/RunDetailPage.tsx:34` |
| 10 | 7 | 14 | `HexCell` | `apps/web/src/ui/HexCell.tsx:23` |

## Resultado

**PASSOU:** nenhuma função acima de CCN 10.
