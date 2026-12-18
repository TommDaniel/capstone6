# ADRs — Registros de Decisão de Arquitetura

Cada ADR responde: **contexto** (qual problema), **decisão** (o que escolhemos), **por quê**,
**consequências** (o que ganhamos e o que perdemos) e **alternativas** consideradas.

| # | Decisão | Status |
|---|---|---|
| [0001](0001-stack-e-monorepo.md) | Turborepo + Laravel for Rust (API) + React/Vite/Tailwind (web), apps separados | Aceita |
| [0002](0002-banco-postgres-pgvector.md) | PostgreSQL + pgvector para ledger, memória e RAG | Aceita |
| [0003](0003-harness-loop-manual.md) | Harness com loop manual (revisado: LLM via OpenRouter) | Aceita |
| [0004](0004-agentes-mistos.md) | Agentes mistos: 4 sementes no código + agentes dinâmicos no banco | Aceita |
| [0005](0005-governanca-guardrails-hitl.md) | Guardrails em cadeia + HITL para tools sensíveis + limites rígidos | Aceita |
| [0006](0006-streaming-sse.md) | Eventos do run ao vivo via SSE | Aceita |
| [0007](0007-qualidade-testes.md) | Estratégia de testes: regressão, complexidade ciclomática e E2E | Aceita |
| [0008](0008-openrouter-jev-multi-modelo.md) | OpenRouter, um modelo barato por agente (trocável) e JEV no roteamento | Aceita |
| [0009](0009-embeddings-locais.md) | Embeddings locais: paraphrase-multilingual-MiniLM-L12-v2 (384d) | Aceita |
| [0010](0010-execucao-em-fila.md) | Runs em fila (worker), pausa/retomada HITL reconstruindo do ledger, SSE por polling | Aceita |
| [0011](0011-provider-roteirizado.md) | ScriptedProvider: cenários JSON determinísticos para testes e demo | Aceita |
| [0012](0012-memoria-e-rag.md) | Memória hard/soft e RAG: recall automático, conversa continuada por `previous_run_id`, guardrail na ingestão | Aceita |
