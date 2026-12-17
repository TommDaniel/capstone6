# Complexidade ciclomática (lizard)

Gerado em 2026-12-17 18:30 por `scripts/complexity.sh` · limite: **CCN ≤ 10** por função.

**O que é:** CCN = número de caminhos independentes numa função (1 + cada `if`, `match` arm, `&&`, `||`, `?:`, laço...).
**Por quê:** cada caminho pede um caso de teste; acima de 10 a função fica difícil de testar e de ler (REGRAS §1).
**Como:** `uvx lizard` com o mesmo critério para Rust e TypeScript. Detalhe por função em `api.html`/`web.html` e `*.csv`.

| App | Funções | CCN médio | CCN máximo | Acima do limite | NLOC total |
|---|---:|---:|---:|---:|---:|
| api | 46 | 1.91 | 6 | 0 | 481 |
| web | 189 | 2.06 | 9 | 0 | 1429 |

## Top 10 mais complexas: api

| # | CCN | NLOC | Função | Arquivo:linha |
|---:|---:|---:|---|---|
| 1 | 6 | 14 | `destroy` | `apps/api/src/http/handlers/agents.rs:117` |
| 2 | 5 | 14 | `update` | `apps/api/src/http/handlers/agents.rs:99` |
| 3 | 5 | 10 | `available_slug` | `apps/api/src/http/handlers/agents.rs:136` |
| 4 | 4 | 30 | `migrate` | `apps/api/database/migrations/2026_12_17_000003_create_run_steps_table.rs:3` |
| 5 | 4 | 17 | `index` | `apps/api/src/http/handlers/runs.rs:15` |
| 6 | 4 | 12 | `can_transition_to` | `apps/api/src/models/run.rs:71` |
| 7 | 4 | 10 | `show` | `apps/api/src/http/handlers/runs.rs:37` |
| 8 | 3 | 29 | `plant` | `apps/api/database/seeders/agents.rs:18` |
| 9 | 3 | 22 | `reject_locked_changes` | `apps/api/src/http/handlers/agents.rs:151` |
| 10 | 3 | 6 | `validate` | `apps/api/src/http/handlers/agents.rs:69` |

## Top 10 mais complexas: web

| # | CCN | NLOC | Função | Arquivo:linha |
|---:|---:|---:|---|---|
| 1 | 9 | 40 | `StepItem` | `apps/web/src/features/runs/components/StepTimeline.tsx:41` |
| 2 | 7 | 14 | `HexCell` | `apps/web/src/ui/HexCell.tsx:23` |
| 3 | 7 | 9 | `providerSummary` | `apps/web/src/features/agents/labels.ts:49` |
| 4 | 6 | 15 | `RunDetailPage` | `apps/web/src/features/runs/pages/RunDetailPage.tsx:27` |
| 5 | 6 | 8 | `buildUrl` | `apps/web/src/lib/api.ts:62` |
| 6 | 5 | 23 | `RunIO` | `apps/web/src/features/runs/components/RunOverview.tsx:43` |
| 7 | 5 | 19 | `RunsPage` | `apps/web/src/features/runs/pages/RunsPage.tsx:16` |
| 8 | 5 | 18 | `RunFiltersBar` | `apps/web/src/features/runs/components/RunFiltersBar.tsx:35` |
| 9 | 5 | 16 | `ToolComb` | `apps/web/src/features/agents/components/ToolComb.tsx:5` |
| 10 | 5 | 15 | `ErrorState` | `apps/web/src/ui/ErrorState.tsx:14` |

## Resultado

**PASSOU:** nenhuma função acima de CCN 10.
