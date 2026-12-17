# Colmeia — Capstone Módulo 6 (plataforma de agentes de IA)

Leia primeiro: `docs/CONTEXTO.md` (o quê/por quê), `docs/ARQUITETURA.md` (como), `docs/REGRAS.md` (regras), `docs/adr/`.
Enunciado original e transcrição da aula: `contexto_capstone.txt`.

## Stack e portas
Turborepo (bun workspaces) · `apps/api` Laravel for Rust (Rust, **não PHP**) :8080 · `apps/web` React+Vite+Tailwind v4 :3000 ·
PostgreSQL 17 + pgvector · OpenRouter (LLMs + JEV) · `apps/video` Remotion · `e2e/` Playwright · tudo sobe com Docker Compose.

## Agentes especialistas (`.claude/agents/`): delegue por área
- `rust-backend-engineer`: API, banco, endpoints, Docker da API
- `agent-harness-engineer`: loop, OpenRouter + JEV, tools, guardrails, HITL, memória, RAG, multi-agente
- `frontend-ui-engineer`: telas, design system, animações, a11y
- `qa-playwright-engineer`: E2E, regressão (visual e de harness), complexidade ciclomática, validação final
- `docs-video-producer`: README, relatório, ADRs, vídeo Remotion

## Regras que não se negociam
- Documentação sempre com **o que, por que e como** (o professor valoriza isso).
- Complexidade ciclomática ≤ 10 por função. Clean Code. Pattern só com ≥2 implementações reais.
- Testes nunca chamam o OpenRouter (`ScriptedProvider`). Chaves só em `.env`.
- Nada é "pronto" sem teste passando + verificação no navegador com Playwright.
- LLM via **OpenRouter** (um modelo barato por agente, trocável: modelo/effort/provedor) + **JEV** (`~typesafe/jev-latest`) no roteamento do Maestro. Ver ADR 0008.
- Embeddings locais `paraphrase-multilingual-MiniLM-L12-v2` (384d) via fastembed. Ver ADR 0009.

## Skills instaladas (`.claude/skills/`, lock em `skills-lock.json`; restaurar com `npx skills install`)
Backend: writing-laravel-rust-apps, testing-laravel-rust-apps, rust-best-practices ·
Monorepo/infra: turborepo, docker-compose-patterns, multi-stage-dockerfile ·
Front/design: impeccable, web-design-guidelines, vercel-react-best-practices, vercel-composition-patterns,
tailwind-design-system, react-bits, 21st-registry ·
Testes/qualidade: playwright-best-practices, webapp-testing, test-driven-development, verification-before-completion,
systematic-debugging, clean-code · Vídeo: remotion-best-practices, remotion-create, remotion-render
