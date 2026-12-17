# ADR 0001 — Stack e monorepo

**Contexto.** O usuário definiu a stack: TurboRepo, Laravel com Rust, React e Tailwind, Docker,
front na porta 3000 e back na 8080.

**Descoberta importante.** O "Laravel for Rust" (laravel.com/rust, beta) **não é PHP**: é um
framework web completo escrito em Rust (sobre Axum e Tokio), com a ergonomia do Laravel: rotas,
models, migrations, validação, filas, scheduler e testes HTTP. Crate: `laravel-rust`. Requer
Rust ≥ 1.99 (temos 1.100).

**Decisão.**
- Monorepo **Turborepo** com `apps/api` (Laravel for Rust), `apps/web` (React + Vite + Tailwind v4),
  `apps/video` (Remotion), `packages/contracts` (tipos) e `e2e/` (Playwright).
- Gerenciador de pacotes JS: **bun** (workspaces). Já está instalado na máquina e o Turborepo
  suporta. O pnpm/corepack não está disponível.
- Front como **SPA separada** (não Inertia), falando com a API por REST + SSE.
- O `turbo` orquestra também o app Rust via `package.json` "casca" em `apps/api` (scripts que
  chamam `cargo`), para que `turbo run test` rode tudo.

**Por quê.** Portas separadas pedidas no enunciado. API testável isoladamente (é o harness que o
professor avalia). Cache do Turborepo acelera lint/test/build.

**Consequências.** (+) fronteiras claras, cada app com seu Dockerfile. (−) CORS e contrato de tipos
precisam ser mantidos (resolvido com `packages/contracts`). (−) Laravel for Rust é **beta**: a API
do framework pode mudar, então fixamos a versão no `Cargo.lock`.

**Alternativas.** Inertia + React dentro do Laravel for Rust (menos peças, mas mistura front e back
e foge das portas pedidas). Laravel PHP (não é o pedido). NestJS/Fastify (usados na aula, mas o
usuário escolheu Rust).
