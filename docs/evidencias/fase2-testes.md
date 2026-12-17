# Evidências de testes · Fase 2 (harness: runs, SSE, HITL, multi-agente, guardrails)

**Data:** 2026-12-17 (19:46–19:48, horário de Brasília) · **Ambiente:** Linux (Fedora), Chromium do
Playwright 1.66, stack `docker compose ps` com db, api :8080, worker e web :3000 de pé,
`LLM_PROVIDER=scripted` (ADR 0011: nenhuma chamada ao OpenRouter).

**O que foi testado e por quê:** a fase 2 entrega o harness rodando de verdade (fila + worker, ADR 0010),
o SSE, a aprovação humana, o handoff Maestro → especialista e os guardrails. Cada critério do professor
ganhou **um teste com o nome do critério** (ex.: `critério HITL: #ticket negado com motivo…`), na API
(sequência exata de `kind` dos steps no ledger + campos-chave dos payloads) e na UI (desktop e mobile).
**Como:** os testes nunca dependem de contagens absolutas do banco de dev (que já tem runs e aprovações
de testes manuais): tudo é filtrado pelos ids que o próprio teste criou, e runs que podem ficar pausados
são cancelados no teardown (fixture `trackRun`). Detalhes em `e2e/README.md`.

## Comandos executados

```bash
cd e2e
bunx playwright test tests/visual --update-snapshots          # baselines novas (run concluído/aguardando)
PLAYWRIGHT_JSON_OUTPUT_NAME=run1.json bunx playwright test --reporter=dot,json   # execução 1
PLAYWRIGHT_JSON_OUTPUT_NAME=run2.json bunx playwright test --reporter=dot,json   # execução 2
bunx playwright test tests/visual tests/ui/runs.spec.ts --repeat-each=3          # estabilidade extra
cd .. && scripts/complexity.sh                                 # complexidade ciclomática
node scripts/evidencias.mjs                                    # evidências de runs (docs/evidencias/runs/)
```

## Resultado E2E (real)

| Projeto | Testes | Execução 1 (36,7 s) | Execução 2 (38,6 s) |
|---|---:|---|---|
| `api` | 44 | 44 passaram | 44 passaram |
| `desktop` | 65 | 59 passaram, **6 falharam** | 59 passaram, **6 falharam** |
| `mobile` | 65 | 58 passaram, **7 falharam** | 58 passaram, **7 falharam** |
| **Total** | **174** | **161 passaram, 13 falharam** | **161 passaram, 13 falharam** |

`--repeat-each=3` do visual + UI de runs: **66/66 passaram**. **Flakiness: nenhuma** (mesmas falhas,
mesmos nomes, nas duas execuções; nenhum teste "flaky").

Os 161 "passaram" incluem 2 execuções (desktop/mobile) de um teste marcado `test.fail` que **reproduz um
bug conhecido** do combobox de modelo (ver abaixo): ele "passa" porque o bug ainda existe; quando o bug
for corrigido, o Playwright avisa para tirar a marcação.

### As 13 falhas: violações reais de acessibilidade (axe, impacto `serious`)

Todas em `tests/a11y/a11y-fase2.spec.ts`. Não são flaky nem problema do teste: o axe roda depois das
animações terminarem (`document.getAnimations()` vazio e nenhuma opacidade < 1), então o que sobra é do app.

| Regra axe | Onde | Telas/temas que falham | Arquivo provável | Correção sugerida |
|---|---|---|---|---|
| `label-content-name-mismatch` | 7 atalhos de demo do diálogo: texto visível `#calc loop com calculadora`, nome acessível `Usar exemplo #calc: loop com calculadora` (o `:` quebra o "texto visível contido no nome", WCAG 2.5.3) | diálogo, 2 temas × 2 projetos (4) | `apps/web/src/features/runs/components/RunAgentForm.tsx:156` | `aria-label={\`Usar exemplo ${demo.trigger} ${demo.hint}\`}` (sem os dois-pontos) ou tirar o `aria-label` |
| `scrollable-region-focusable` | `<code class="block max-w-full overflow-x-auto">` com argumentos longos (ex.: `create_ticket(body: …)`) rola na horizontal, mas não recebe foco: quem usa teclado não lê o fim | run aguardando aprovação (2 temas × 2 projetos), `#delegar` no mobile (2 temas) | `apps/web/src/features/runs/components/steps/parts.tsx:35` | `tabIndex={0}` + `role="region"`/`aria-label` no bloco rolável (ou quebrar linha) |
| `color-contrast` | selo verde "Concluído" no tema **claro**: `#337344` sobre `#dee4d7` = **4,4:1** (mínimo 4,5:1 para 12 px) | run `#calc` e `#delegar`, tema claro, 2 projetos (4) | token `--c-sage` (claro) em `apps/web/src/styles/tokens.css:49` usado em `ui/tone.ts` | escurecer um pouco o sage claro (ex.: `oklch(0.46 0.1 150)`) |

Contagem: diálogo 4 + aguardando aprovação 4 + `#delegar` mobile escuro 1 + contraste 4 (o `#delegar`
mobile claro tem contraste **e** rolagem) = 13.

## Bugs encontrados no app (com reprodução)

1. **Combobox de modelo guarda a busca antiga** (baixa). `apps/web/src/features/agents/components/form/ModelCombobox.tsx`
   (linhas 52 e 84: `Escape`/`onBlur` só fazem `setOpen(false)`, o `query` fica).
   Passos: `/agentes/novo` → escolher "GPT-6 Luna" → digitar `gemini` → Esc (o campo volta a mostrar
   `openai/gpt-6-luna`, ok) → clicar no campo de novo. **Esperado:** lista completa (5 modelos).
   **Obtido:** o campo volta a mostrar `gemini` e a lista só com 1 modelo. Teste:
   `tests/ui/agent-form.spec.ts` › "combobox de modelo: reabrir depois do Esc…" (`test.fail`).
2. **single_shot forçado em cenário que só pede tools termina `succeeded` com resposta vazia** (baixa,
   comportamento a decidir). `POST /api/runs {agent_slug:"operador", input:"#loop-infinito", mode:"single_shot"}`
   → 2 chamadas ao LLM (correto), mas `status: succeeded` com `output: ""` (step `output` com texto vazio).
   **Esperado:** `failed`/mensagem explicando que o modelo não respondeu na chamada final. Provável:
   `apps/api/src/harness/engine.rs` (fim do single-shot, `is_final_single_shot`). O teste de API só
   garante o teto de 2 chamadas.
3. **A11y:** as 3 violações da tabela acima.

Observação (não é bug): um agente com run no ledger não pode ser apagado (409, ledger só de inserção).
O teste "formulário … → executa" deixa, por isso, um agente `QA Form …` no banco a cada execução.

## Regressão visual

Baselines novas (desktop e mobile, tema escuro): `run-concluido-calc`, `run-aguardando-aprovacao`, com
máscara para id do run (título), "iniciado há…", durações (`N ms`), datas e "pedido por … há N segundos";
contador da navegação estável porque `GET /api/approvals` é filtrado pelos runs do teste; runtime das
sementes fixado no de fábrica (outro teste edita o effort de uma semente e restaura).

Baselines antigas **atualizadas de propósito** (todas mudaram por entregas da fase 2):
`agentes` (botões "Novo agente"/"Executar agente" habilitados e contador de aprovações na navegação),
`agente-maestro` (botões "Editar"/"Executar Maestro" e instruções do Maestro que agora citam o roteador JEV),
`runs-vazio` (o ledger de dev tem runs: o teste filtra a lista para vazio; texto do estado vazio novo).

## Complexidade ciclomática

`scripts/complexity.sh` (lizard, limite CCN ≤ 10): **PASSOU**.

| App | Funções | CCN médio | CCN máximo | Acima do limite |
|---|---:|---:|---:|---:|
| api | 365 | 2,28 | 10 | 0 |
| web | 502 | 2,03 | 10 | 0 |

No limite (CCN 10): `handle_call`, `execute` (`harness/engine.rs`), `kind` (`harness/steps.rs`),
`ModelCombobox`, `StepItem`. Relatório completo em `docs/evidencias/complexidade/`.

## Evidências de runs

`docs/evidencias/runs/` (gerado por `node scripts/evidencias.mjs`): JSON completo + PNG de `#calc`,
`#ticket` aguardando/aprovado/negado, `#delegar` (Maestro + filho Operador + Revisor), `#loop-infinito`,
injeção bloqueada e `#vazar-pii`. Índice explicando cada critério em `docs/evidencias/runs/README.md`.

## Correções após o relatório do QA (17/12/2026)

| Problema encontrado | Causa | Correção (o que e por quê) |
|---|---|---|
| `label-content-name-mismatch` nos chips de demo | `aria-label` com ":" diferente do texto visível (WCAG 2.5.3) | removido o `aria-label`; o nome vem do texto visível + prefixo só para leitor de tela, então quem usa comando de voz fala o que vê |
| `scrollable-region-focusable` nos argumentos de tool | `<code>` com rolagem horizontal sem foco | `tabIndex={0}`: quem usa teclado consegue rolar e ler o fim |
| `color-contrast` 4,4:1 no selo "Concluído" (tema claro) | token `--c-sage` claro demais | `oklch(0.5 …)` → `oklch(0.46 …)` no token, corrigindo todos os usos |
| Combobox de modelo guardava a busca antiga | Esc/blur fechavam sem limpar `query` | função `close()` única; o teste que estava marcado `test.fail` agora é um teste normal |
| Single-shot terminava `succeeded` com resposta vazia | `succeed` aceitava texto vazio | run sem texto final agora termina `failed` com erro explicativo (teste no harness + E2E ajustado) |

**Resultado após as correções:** `bun run e2e` → **174 passed** em duas execuções seguidas (31,4 s e 31,1 s).
API: 134 testes Rust · Web: 85 testes Vitest.
