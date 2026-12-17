# Product

<!-- impeccable:product-schema 1 -->

> Escrito sem entrevista direta (subagente headless). Fatos vêm de `docs/CONTEXTO.md`, `docs/ARQUITETURA.md`,
> `docs/API.md` e do briefing do coordenador. Itens marcados *(inferido)* devem ser confirmados.

## Platform

web

## Users

Developers de um time de engenharia/ops que criam, configuram, disparam e auditam agentes de IA internos.
Uso em sessões de trabalho no notebook/monitor externo, muitas vezes ao lado do editor e do terminal,
em ambiente de escritório ou home office à noite *(inferido)*. Avaliador secundário: o professor do
Capstone, que inspeciona se o harness é explícito (runs, steps, limites, aprovações).

## Product Purpose

Colmeia é um painel privado para gerir agentes de IA com harness explícito: LLM + tools + loop +
memória/RAG, multi-agente (Maestro delega; Revisor em cadeia) e aprovação humana para tools sensíveis.
Sucesso = o developer entende em segundos o que cada agente pode fazer e, para cada Run, consegue
reconstruir passo a passo o que aconteceu (ledger de steps), por que parou e quanto custou.

## Positioning

Não é um chatbot: cada execução é um Run com ledger imutável de steps (input, guardrail, retrieval,
memória, chamada ao LLM, tool, aprovação, handoff, saída). A interface mostra o harness, não esconde.

## Operating Context

Desenvolvimento local via Docker Compose (web :3000, API :8080). Modelos via OpenRouter, um por agente,
trocáveis. Usado junto com docs internas, issues do GitHub e um sistema de tickets simulado.

## Capabilities and Constraints

- Fase 1: listar/detalhar agentes, listar/detalhar runs com steps. Sem POST de run ainda (fase 2).
- Fase 2: iniciar run, SSE ao vivo, aprovações, cancelamento, tools e modelos.
- Fase 3: ingestão de documentos (RAG) e memória hard.
- 4 agentes semente (Maestro, Pesquisador, Operador, Revisor) + agentes criados pelo usuário.
- Teto rígido de 12 iterações por run; status: queued, running, awaiting_approval, succeeded, failed,
  blocked, limit_reached, cancelled.
- Textos da UI em português.

## Brand Commitments

- Nome: Colmeia. Tema colmeia/hexágonos é bem-vindo se usado com elegância (pedido do usuário).
- Visual bonito e marcante, nada de template genérico (pedido do usuário).
- Modo escuro como padrão; claro opcional (pedido do coordenador).

## Evidence on Hand

Nenhum dado real de uso. Dados de demonstração nos testes são sintéticos e assim rotulados.
Não inventar métricas de custo, clientes ou benchmarks.

## Product Principles

1. Mostrar o harness: todo passo visível e auditável.
2. Estado antes de decoração: status, limites e custo legíveis à primeira vista.
3. Humano no controle: ações sensíveis sempre pedem aprovação explícita.
4. Honestidade: o que ainda não existe aparece como "em breve", nunca como botão falso.

## Accessibility & Inclusion

WCAG AA de contraste, foco visível, navegação completa por teclado, `prefers-reduced-motion` respeitado,
roles semânticos estáveis (usados pelos testes E2E com `getByRole`).
