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

## Como rodar

```bash
cargo run -- migrate        # cria as tabelas (o banco precisa da extensão vector disponível)
cargo run -- db:seed        # cria/atualiza os 4 agentes semente (pode rodar quantas vezes quiser)
cargo run                   # sobe em http://localhost:8080 (GET /up = health check)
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
compilados dentro dele) e o estágio final (`debian:bookworm-slim`) leva só o binário, roda como usuário
não-root e expõe a 8080. O `docker-entrypoint.sh` roda `migrate --force` e `db:seed --force` antes de
servir (use `SKIP_MIGRATIONS=1` para pular).
