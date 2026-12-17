# Colmeia API (Laravel for Rust)

JSON-only API (REST + SSE) of the Colmeia agent platform. There is no Inertia/Vite frontend here:
the panel lives in `apps/web`. Project rules: `../../CLAUDE.md`, `../../docs/REGRAS.md`.

## Project Layout

- `src/app.rs` — Application configuration: migrations, API routing, health route `/up`.
- `src/routes/api.rs` — Every route (prefixed with `/api`).
- `src/http/handlers/` — Lean handlers organized by resource (`agents`, `runs`).
- `src/http/resources.rs` — JSON shapes that mirror `packages/contracts/src/index.ts`.
- `src/models/` — Models plus their domain enums (`RunStatus::can_transition_to`, `Effort`, ...).
- `src/config/cors.rs` — CORS (only the panel origin `http://localhost:3000`).
- `database/migrations/` — Forward-only migrations (pgvector columns use the schema builder).
- `database/seeders/` — Idempotent seeder of the four seed agents.
- `tests/` — HTTP feature tests (`#[laravel::test]`) against `colmeia_test`.

## Commands

- Run tests: `cargo test` (filter by name, e.g. `cargo test agents`)
- App commands: `cargo run -- <command>` (`migrate`, `db:seed`, `route:list`, `migrate:fresh --seed`)
- Lint: `cargo clippy --all-targets -- -D warnings` · Format: `cargo fmt`
- Complexity: `uvx lizard -l rust -C 10 -w src database`

## Conventions

- Check the installed framework docs first (skill `writing-laravel-rust-apps`). Never guess APIs.
- JSON fields are snake_case and must match `packages/contracts`.
- `run_steps` is an append-only ledger (a database trigger rejects UPDATE/DELETE).
- No `unwrap()`/`expect()` outside tests; cyclomatic complexity ≤ 10 per function.
- Tests never call OpenRouter.
