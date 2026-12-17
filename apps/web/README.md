# `@colmeia/web` · painel da Colmeia

> **O que é:** o painel (SPA) onde o developer vê os agentes, os runs e cada passo do harness.
> **Por que um app separado:** o enunciado pede front na porta 3000 e back na 8080, e a API precisa
> ser testável sozinha (ver `docs/adr/0001`). O front só conversa com a API por HTTP, usando os tipos
> de `packages/contracts`.
> **Como:** React 19 + Vite + TypeScript strict + Tailwind v4 + React Router + TanStack Query.

## Rodando

```bash
bun install                 # na raiz do monorepo
cd apps/web
bun run dev                 # http://localhost:3000 (API esperada em http://localhost:8080)
VITE_API_URL=http://outra:8080 bun run dev   # outra API
```

| Script | O que faz | Por quê |
|---|---|---|
| `dev` | Vite na porta 3000 (`--host`) | porta combinada no projeto |
| `build` | `tsc -b` + `vite build` → `dist/` | build falha se o tipo quebrar |
| `lint` | ESLint com `complexity: 10` e sem `any` | REGRAS §1 |
| `typecheck` | `tsc -b --noEmit` | strict + `noUncheckedIndexedAccess` |
| `test` | Vitest + Testing Library (jsdom), `fetch` mockado | nunca depende da API real |
| `complexity` | `lizard` em `.ts` e `.tsx`, falha acima de CCN 10 | relatório de complexidade ciclomática |

### Docker

```bash
# da RAIZ do repo (o build precisa de packages/contracts e do bun.lock)
docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=http://localhost:8080 -t colmeia-web .
docker run -p 3000:3000 colmeia-web
```

Multi-stage: Bun compila, Nginx serve `dist/` na 3000 com fallback de SPA (`/runs/42` abre direto),
cache longo para `/assets/*` e `/healthz` para o health check do Compose. A imagem final não tem
Bun, `node_modules` nem código-fonte. `VITE_API_URL` é *build arg* porque o Vite embute o valor no JS.

## Estrutura (e por quê)

```
src/
  app/            shell: trilho lateral, barra inferior (mobile), topo com status da API e tema
  features/
    agents/       api.ts · hooks/ (useAgents, useAgent) · components/ (presentational) · pages/ (containers)
    runs/         api.ts · hooks/ (useRuns, useRun, useRunFilters) · components/ · pages/ · status.ts · steps.ts
    approvals/    placeholder (fase 2)
    knowledge/    placeholder (fase 3)
  lib/            api.ts (cliente HTTP tipado + ApiError), format.ts (pt-BR), queryClient.ts
  ui/             componentes genéricos sem regra de negócio (HexCell, CombMeter, Badge, Button…)
  styles/         tokens.css (tokens do DESIGN.md no @theme do Tailwind v4)
  test/           setup, fixtures SINTÉTICAS e helpers (renderRoute, mockFetch)
```

- **Container/Presentational:** páginas (`pages/`) chamam os hooks e escolhem o estado
  (carregando → skeleton, erro → alerta com "Tentar de novo", vazio → estado que ensina, sucesso).
  Componentes em `components/` só recebem props, o que deixa teste e regressão visual simples.
- **Tipos da API** vêm de `@colmeia/contracts`; nenhum tipo de resposta é redeclarado aqui.
- **Erros:** toda falha HTTP vira `ApiError` (`status`, `message`, `errors`). `status 0` = API fora.
  Erros 4xx não são repetidos automaticamente; rede/5xx tentam 1 vez.
- **Filtros na URL** (`/runs?status=failed&agent=operador&page=2`): link compartilhável e botão voltar funcionando.
- **Run ativo atualiza sozinho** (polling de 2 s enquanto `queued/running/awaiting_approval`).
  Na fase 2 isso troca por SSE.
- **Rotas carregadas sob demanda** (`lazy` do React Router) e Motion com `LazyMotion`: o primeiro
  carregamento baixa só o shell e a tela aberta.
- **Fase 1 é honesta:** "Executar" aparece desabilitado com "Disponível na fase 2" (não existe
  `POST /api/runs` ainda). Aprovações e Conhecimento explicam o que vai existir.

## Direção visual

Ver [`DESIGN.md`](./DESIGN.md): "um run é um favo sendo preenchido". Fundo própolis, acento mel,
paleta de forrageio para famílias de step, Bricolage Grotesque + Hanken Grotesk + JetBrains Mono.
O hexágono sempre carrega um dado (tools do agente, iterações usadas/limite, nós da linha do tempo).
Tema escuro padrão, claro opcional (botão no topo, salvo no `localStorage`).

## Acessibilidade

Foco visível (anel mel), "Pular para o conteúdo", navegação por teclado, contraste AA nos dois temas,
`prefers-reduced-motion` desliga pulsos/brilhos/spotlight e o Motion usa `reducedMotion="user"`.
Roles estáveis para o E2E: `navigation "Principal"`, `list "Agentes"`, `list "Runs"`,
`list "Linha do tempo dos steps"`, `meter` de iterações, `status` da API, `alert` de erro,
botões `Ver payload do step N` com `aria-expanded`.

## Testes

42 testes Vitest: helpers (`format`, `api`, `jsonTokens`, `steps`, `labels`), hook `useAgents` e as
páginas montadas com o roteador real (`renderRoute`) e `fetch` mockado por rota. Fixtures em
`src/test/fixtures.ts` são dados sintéticos.

Screenshots de verificação (Playwright, API mockada, desktop 1440×900 e mobile 390×844, escuro e
claro) ficam em `screenshots/` (fora do git).

## Créditos de terceiros

| Item | Origem | Licença | Como foi adaptado |
|---|---|---|---|
| `src/ui/SpotlightCard.tsx` | [React Bits · SpotlightCard](https://reactbits.dev) (David Haz) | MIT + Commons Clause | versão enxuta com variáveis CSS, cor mel dos tokens, some em reduced-motion |
| `src/ui/HoneycombField.tsx` | geometria hexagonal do [React Bits · ShapeGrid](https://reactbits.dev) | MIT + Commons Clause | SVG estático leve no lugar do canvas; células "respiram" via CSS |
| Ícones | [lucide-react](https://lucide.dev) | ISC | traço 1.75 |
| Fontes | Bricolage Grotesque, Hanken Grotesk, JetBrains Mono via [Fontsource](https://fontsource.org) | OFL | self-hosted (funciona offline no Docker) |
| Animação | [Motion](https://motion.dev) | MIT | entrada da linha do tempo e expansão do payload |
