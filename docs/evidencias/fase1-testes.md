# Evidências de testes · Fase 1

**Data:** 2026-12-17 (18:28–18:29, horário de Brasília) · **Ambiente:** Linux (Fedora), Chromium do
Playwright 1.66, stack `docker compose up -d --build` (db, api, web "healthy").

**O que foi testado e por quê:** a fase 1 entrega o CRUD de agentes, a leitura do ledger de runs e o
painel. As suítes provam o contrato HTTP (API), os fluxos do painel (UI), a integração ponta a ponta
(agente criado na API aparece no painel), a regressão visual e a acessibilidade. Detalhes em
`e2e/README.md`.

## Comandos executados

```bash
cd e2e
npx playwright test --update-snapshots tests/visual tests/a11y   # gera as 6 baselines visuais
npx playwright test                                              # execução 1 (suíte completa)
npx playwright test                                              # execução 2 (suíte completa)
npx playwright test --repeat-each=3 tests/visual                 # estabilidade extra do visual
cd .. && scripts/complexity.sh                                   # complexidade ciclomática
```

## Resultado E2E (real)

| Projeto | Testes | Execução 1 | Execução 2 |
|---|---:|---|---|
| `api` | 18 | 18 passaram | 18 passaram |
| `desktop` | 36 | 35 passaram, **1 falhou** | 35 passaram, **1 falhou** |
| `mobile` | 36 | 35 passaram, **1 falhou** | 35 passaram, **1 falhou** |
| **Total** | **90** | **88 passaram, 2 falharam** (14,7 s) | **88 passaram, 2 falharam** (12,6 s) |

Regressão visual com `--repeat-each=3`: **18/18 passaram** (6 snapshots × 3). Nenhum teste flaky:
as duas execuções deram exatamente o mesmo resultado.

### Falha (real, não escondida): contraste no tema claro

Teste: `tests/a11y/a11y.spec.ts › tema light › /agentes/maestro sem violações sérias`
(desktop e mobile). Saída do axe:

```
color-contrast (serious): Element has insufficient color contrast of 4.34
(foreground color: #975800, background color: #ece0ce, font size: 9.0pt (12px), font weight: normal).
Expected contrast ratio of 4.5:1
  - .rounded-sm                                 (selo de papel "Orquestrador" ao lado do título)
  - span[title="Agente semente: vem no código"] (chip "semente")
```

- **Onde:** `/agentes/maestro` no tema **claro**; o tema escuro e as outras 5 telas passam.
- **Reprodução:** abrir http://localhost:3000/agentes/maestro, clicar em "Mudar para tema claro".
- **Esperado × obtido:** texto de 12px precisa de 4,5:1 (WCAG 1.4.3 AA); obtido 4,34:1.
- **Encaminhamento:** correção é do front (token de cor `honey` sobre `honey/14` no tema claro).
  O teste continua vermelho de propósito até a correção.

## Acessibilidade (axe, WCAG 2.0/2.1/2.2 A+AA + best-practice)

6 telas × 2 temas × 2 viewports = 24 verificações. Violações encontradas (todas as severidades):

| Tela | Tema | Regra | Impacto | Nós |
|---|---|---|---|---|
| `/agentes/maestro` | claro | `color-contrast` | serious | 2 |

Nenhuma outra violação (nem `minor`/`moderate`) nas demais combinações.

## Complexidade ciclomática (lizard, CCN ≤ 10)

Relatórios: `docs/evidencias/complexidade/RESUMO.md`, `api.html`, `web.html`, `api.csv`, `web.csv`.

| App | Funções | CCN médio | CCN máximo | Acima de 10 |
|---|---:|---:|---:|---:|
| api (Rust: `src` + `database`) | 46 | 1,91 | 6 (`destroy`, handlers/agents.rs) | 0 |
| web (TS/TSX, sem testes) | 189 | 2,06 | 9 (`StepItem`, StepTimeline.tsx) | 0 |

**Resultado: PASSOU** (código de saída 0). O gate foi conferido rodando com `CCN_LIMIT=5`, que
falha com código 1 listando 6 funções, provando que o script reprova quando deve.

## Correção e nova execução (17/12/2026)

**O que estava errado:** o axe acusou contraste 4,34:1 (mínimo AA 4,5:1) no selo "Orquestrador" e no
chip "semente" do tema claro, em `/agentes/maestro`. Além disso, na página 404 o h2 vinha antes do h1.

**Como foi corrigido:**
- O token `--c-honey` do tema claro foi escurecido (`oklch(0.52 0.12 65)` → `oklch(0.48 0.115 65)`)
  em `apps/web/src/styles/tokens.css`. Isso corrige todos os usos de uma vez, sem remendo por componente.
- O h1 (só para leitor de tela) das páginas 404 e de erro passou a vir antes do bloco visual.

**Por quê deixar o teste vermelho até corrigir o app:** teste que falha por um problema real é
evidência, não ruído. Ajustar o teste para passar esconderia o bug.

**Resultado:** `bun run e2e` → **90 passed** (api 18, desktop 36, mobile 36), em 11,5 s.
