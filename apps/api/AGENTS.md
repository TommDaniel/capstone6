# Colmeia API (Laravel for Rust)

JSON-only API (REST + SSE) of the Colmeia agent platform. There is no Inertia/Vite frontend here:
the panel lives in `apps/web`. Project rules: `../../CLAUDE.md`, `../../docs/REGRAS.md`.

## Project Layout

- `src/app.rs` — Application configuration: migrations, API routing, health route `/up`.
- `src/routes/api.rs` — Every route (prefixed with `/api`).
- `src/http/handlers/` — Lean handlers organized by resource (`agents`, `runs`).
- `src/http/resources.rs` — JSON shapes that mirror `packages/contracts/src/index.ts`.
- `src/models/` — Models plus their domain enums (`RunStatus::can_transition_to`, `Effort`, ...).
- `src/harness/` — The agent harness (own domain): `engine.rs` (loop, start/resume), `lifecycle.rs` (State),
  `llm/` (Strategy: OpenRouter | Scripted), `routing.rs` (JEV → LLM fallback | Scripted), `tools/` (Command +
  `REGISTRY`, the source of truth of tool names), `guardrails.rs` (Chain of Responsibility), `events.rs`
  (Observer: ledger writer + log), `context.rs` (Builder), `conversation.rs` (rebuild from ledger), `handoff.rs`,
  `recollection.rs` (automatic fact recall + soft memory window over `previous_run_id`), `llm/template.rs`
  (placeholders of scripted scenarios).
- `src/knowledge/` — Memory and RAG (ADR 0009, 0012): `Embedder` (Strategy: fastembed | hashing), chunker, hybrid
  search, hard memory. Tests always use `EMBEDDER=hashing`; `cargo test -- --ignored fastembed` hits the real model.
- `src/jobs/` — `ExecuteRun` and `ResumeRun` (queue `database`; worker = `cargo run -- queue:work`).
- `resources/scenarios/` — ScriptedProvider scenarios (ADR 0011); `resources/fixtures/` — offline tool fixtures.
- `src/config/cors.rs` — CORS (only the panel origin `http://localhost:3000`).
- `database/migrations/` — Forward-only migrations (pgvector columns use the schema builder).
- `database/seeders/` — Idempotent seeder of the four seed agents.
- `tests/` — HTTP feature tests (`#[laravel::test]`) against `colmeia_test`; `tests/harness.rs` = golden-run
  regression snapshots (`tests/snapshots/`, accept intended changes with `INSTA_UPDATE=always`).

## Commands

- Run tests: `cargo test` (filter by name, e.g. `cargo test agents`)
- Embedding model: `cargo run -- embeddings:warm` downloads/loads it (`FASTEMBED_CACHE_DIR`, default `.fastembed_cache/`)
- App commands: `cargo run -- <command>` (`migrate`, `db:seed`, `route:list`, `migrate:fresh --seed`)
- Lint: `cargo clippy --all-targets -- -D warnings` · Format: `cargo fmt`
- Complexity: `uvx lizard -l rust -C 10 -w src database`

## Conventions

- Check the installed framework docs first (skill `writing-laravel-rust-apps`). Never guess APIs.
- JSON fields are snake_case and must match `packages/contracts`.
- `run_steps` is an append-only ledger (a database trigger rejects UPDATE/DELETE).
- No `unwrap()`/`expect()` outside tests; cyclomatic complexity ≤ 10 per function.
- Tests never call OpenRouter: `LLM_PROVIDER=scripted` is forced in `src/testing.rs`; real strategies are tested with `client::fake()`.
- Every step payload must match `StepPayloads` in `packages/contracts` (add variants to `harness/steps.rs`), always with a Portuguese `summary`.
- New tool = struct implementing `Tool` + one line in `ToolRegistry::standard`; never special-case a tool in the loop.
- Any loop change needs its golden snapshot reviewed (`cargo test --test harness`).
