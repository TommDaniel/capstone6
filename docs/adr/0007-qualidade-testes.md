# ADR 0007 — Qualidade: regressão, complexidade e E2E

**Decisão.**
- **Regressão de comportamento do harness:** "runs dourados" roteirizados pelo `ScriptedProvider`
  (respostas do LLM pré-definidas) com snapshot (`insta`) da sequência de steps. Se uma mudança
  altera o que o harness faz, o snapshot quebra e a diferença aparece no review.
- **Regressão visual:** Playwright `toHaveScreenshot` nas telas principais, com dados determinísticos.
- **Complexidade ciclomática:** `lizard` analisa Rust e TypeScript com o mesmo critério
  (CCN ≤ 10 por função, falha o build) e gera relatório HTML/CSV em `docs/evidencias/`.
  Reforçado por ESLint `complexity` (TS) e Clippy (`cognitive_complexity`).
- **E2E Playwright:** fluxos completos contra os containers Docker, com o provider roteirizado (CI)
  ou real (gravação das evidências).
- **TDD** em guardrails, state machine e tools (lógica pura e crítica).

**Por quê lizard?** Uma única ferramenta e uma única métrica para as duas linguagens deixa o
relatório comparável e fácil de explicar.
