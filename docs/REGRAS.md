# Regras de engenharia — Colmeia

> Valem para humanos e para os agentes de IA que ajudam a desenvolver (ver `.claude/agents/`).
> Cada regra tem o **porquê**. Regra sem porquê vira burocracia.

## 1. Código (Clean Code)

| Regra | Por quê |
|---|---|
| Nomes do domínio (`Run`, `Step`, `Approval`), verbos para ações (`start_run`), `is_/has_/can_` para predicados | O código lê como o glossário de `CONTEXTO.md` |
| Funções pequenas, com **complexidade ciclomática ≤ 10** (meta ≤ 6) | Menos caminhos = menos bugs e testes mais simples. O build falha acima de 10 |
| *Early return* e `?` em vez de `if` aninhado | Caminho principal plano e legível |
| Sem "utils/helpers/common" genéricos; código mora no domínio dono | Evita gaveta de bagunça |
| Comentário só para **porquê** não óbvio, nunca para narrar o código | Nome bom dispensa comentário |
| Sem `unwrap()`/`expect()` em código de produção Rust (só em testes) | Erro vira `Result` tratado, não pânico |
| TypeScript `strict`, sem `any` | Tipos são documentação que o compilador verifica |
| Pattern só com ≥2 implementações reais ou extensão concreta (ver ARQUITETURA §3) | Abstração especulativa é custo sem retorno |

## 2. Estrutura

- `apps/api`: segue a estrutura do Laravel for Rust (`src/http/handlers`, `src/models`,
  `src/actions`, `src/services`, `src/support`…). O harness mora em `src/harness/` (domínio próprio).
- `apps/web`: `src/features/<feature>/` (agents, runs, approvals, knowledge) com `components/`,
  `hooks/`, `api.ts`. Componentes visuais genéricos em `src/ui/`.
- Contrato da API: `packages/contracts` é a fonte de verdade dos tipos no front.

## 3. Testes (todos rodam no CI e via `turbo`)

| Tipo | Ferramenta | O que garante |
|---|---|---|
| Unitário Rust | `cargo test` | guardrails, state machine, tools, ContextBuilder |
| HTTP/integração API | testes do Laravel for Rust + Postgres de teste | endpoints + ledger gravado certo |
| **Regressão de harness** | snapshots (`insta`) de runs "dourados" com `ScriptedProvider` | mudança no loop que altera os steps quebra o teste |
| Unitário front | Vitest + Testing Library | hooks e componentes |
| **E2E** | Playwright | fluxos reais: criar agente, rodar, aprovar, RAG, memória |
| **Regressão visual** | Playwright `toHaveScreenshot` | mudança visual não intencional quebra o teste |
| Acessibilidade | `@axe-core/playwright` | sem violações sérias |
| **Complexidade ciclomática** | `lizard` (Rust + TS) + ESLint `complexity` + Clippy | CCN ≤ 10 por função, relatório em `docs/evidencias/` |

**Regra de ouro:** nada é dado como "pronto" sem teste passando e verificação no navegador
(skill `verification-before-completion`). Bugs ganham primeiro um teste que reproduz o problema
(skill `systematic-debugging` / TDD).

## 4. LLM / harness

- Todo LLM passa pelo **OpenRouter** (`/api/v1/chat/completions`, formato OpenAI) por trás da
  interface `LlmProvider`. Nada de chamar o provedor direto: assim, trocar modelo é só configuração.
- Modelo, `reasoning.effort` e preferências de `provider` são **por agente** e editáveis. O harness só
  envia `effort` se o modelo aceitar aquele valor (`supported_efforts` do `/models`).
- Só modelos com `tools` em `supported_parameters` podem ser escolhidos para agentes com tools.
- Toda entrada de tool é validada contra o JSON Schema **no servidor**, mesmo com `strict`
  (nem todo provedor garante o `strict`). Os `arguments` vêm como string JSON: parse sempre.
- Tool results voltam em mensagens `role: "tool"` com o `tool_call_id`. Erro de tool volta como
  resultado de erro (o agente se adapta), nunca derruba o run.
- Checar `finish_reason` (`length`, `content_filter`, `error`) antes de executar tools.
- Gravar `usage` (tokens e `cost`) de cada chamada no ledger.
- Testes e CI **nunca** chamam o OpenRouter: usam `ScriptedProvider`/`HashingEmbedder` (`EMBEDDER=hashing`). A API real só
  roda nos runs de evidência.
- Chaves só por variável de ambiente (`.env`, nunca commitado).

## 5. Front / design

- Direção visual definida uma vez em `apps/web/DESIGN.md` (skill `impeccable`) e respeitada em tudo.
- Tailwind v4 com tokens de design. Animações com propósito (React Bits / Motion), respeitando
  `prefers-reduced-motion`.
- Acessível: foco visível, contraste AA, navegação por teclado.

## 6. Git

- Branch `main` protegida por convenção. Trabalho em branches `feat/...`, `fix/...`, `docs/...`.
- Commits pequenos no padrão *Conventional Commits* (`feat(api): ...`).
- Nunca commitar `.env`, chaves ou dumps.

## 7. Documentação

- README e `docs/RELATORIO.md` explicam **o que, por que e como** de cada parte (o professor valoriza).
- Decisão relevante = novo ADR em `docs/adr/` (contexto → decisão → consequências → alternativas).
- Limitações sempre honestas.
