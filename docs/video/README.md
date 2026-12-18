# Vídeo tutorial da Colmeia

[![Assistir ao tutorial](./poster.png)](./colmeia-tutorial.mp4)

| Arquivo | O que é |
|---|---|
| [`colmeia-tutorial.mp4`](./colmeia-tutorial.mp4) | O tutorial completo: 1920x1080, 30 fps, H.264, ~2 min 50 s, sem áudio (textos na tela) |
| [`poster.png`](./poster.png) | Capa (frame da abertura com o selo "Assistir"), para o README linkar o vídeo |
| [`preview.gif`](./preview.gif) | Prévia de ~6 s: o run pausado para aprovação humana, o clique em Aprovar e o run concluído |

## O que o vídeo mostra (roteiro)

| # | Capítulo | Conteúdo | De onde vem |
|---:|---|---|---|
| 1 | Abertura e problema | Agente sem harness é caixa-preta (quantas chamadas? qual tool? quem autorizou? quanto custou?). A Colmeia abre a caixa: cada passo vira um step | Animação |
| 2 | Arquitetura | Diagrama animado: painel → API Rust → fila no Postgres → worker/harness → OpenRouter + JEV; embeddings locais; steps voltam pelo SSE | Animação (docs/ARQUITETURA.md §1) |
| 3 | Agentes | Os 4 agentes semente (Maestro, Pesquisador, Operador, Revisor) | Clipe real |
| 4 | Loop | `#calc`: run na fila, "Ao vivo", LLM pede `calculator`, tool devolve 87, resposta na 2ª iteração | Clipe real |
| 5 | Aprovação (HITL) | `#ticket`: `create_ticket` é sensível, o run pausa, o cartão mostra os argumentos, Aprovar retoma | Clipe real |
| 6 | Multi-agente | `#delegar`: árvore Maestro → Operador (handoff) → Revisor (cadeia), step Roteamento com a confiança do JEV, run filho | Clipe real |
| 7 | Guardrail | Prompt injection bloqueada antes do LLM (0 tokens) | Clipe real |
| 8 | Limite | `#loop-infinito`: o harness corta na 8ª iteração ("Limite atingido") | Clipe real |
| 9 | RAG | A/B: mesmo `#rag` sem documento ("não encontrei") → documento enviado pela tela Conhecimento → resposta citando documento, fonte e trecho | Clipe real |
| 10 | Memória | `#lembrar` (PII mascarada) → fato na memória do agente → `#recordar` num run novo; "Continuar conversa" (memória soft) | Clipes reais |
| 11 | Qualidade | 249 E2E, 189 testes da API, 119 testes do front, CCN ≤ 10; ScriptedProvider nos testes | Números de `docs/evidencias/fase3-testes.md` |
| 12 | Como rodar | `cp .env.example .env` + `docker compose up -d --build`, portas, modo scripted e modo OpenRouter | Animação |

## Por que Remotion

**O que é:** o Remotion descreve o vídeo como componentes React. Cada frame é uma página renderizada
por um Chromium e codificada com FFmpeg.

**Por que ele (e não gravar a tela e editar num editor de vídeo):**

- **Reproduzível.** O vídeo sai de código versionado (`apps/video`). Mudou a tela? Roda a captura e
  o render de novo; não há projeto de editor para refazer à mão.
- **Mesma identidade visual do app.** As cores são os mesmos tokens OKLCH de
  `apps/web/src/styles/tokens.css` e as fontes são as mesmas (Bricolage Grotesque, Hanken Grotesk,
  JetBrains Mono). O hexágono continua carregando um dado: passos do loop, capítulos do vídeo,
  métricas.
- **Mesma stack do monorepo.** É TypeScript/React, com o mesmo lint (complexidade ≤ 10) e typecheck
  dos outros workspaces.

**Alternativas consideradas:** OBS + editor (rápido na primeira vez, mas cada mudança na tela exige
regravar e reeditar à mão); um GIF/asciinema só do terminal (não mostra o painel, que é onde o harness
fica visível); narração por TTS (descartada: legendas na tela são mais fáceis de ler em velocidade
própria e não dependem de serviço externo).

## Como funciona

```
 stack Docker (scripted)          apps/video/scripts/capture.mjs              apps/video/src (Remotion)
 ┌─────────────────────┐  cliques, ┌──────────────────────────────┐  clips/*.mp4  ┌─────────────────────────┐
 │ web :3000  api :8080│◄─digitação│ Playwright + recordVideo     │──────────────►│ cenas + legendas +      │──► docs/video/
 │ worker   postgres   │  e rolagem│ 1 clipe por cena + MARCAS    │ manifest.json │ "câmera" (zoom suave)   │    mp4 · png · gif
 └─────────────────────┘           └──────────────────────────────┘               └─────────────────────────┘
```

1. **Captura (`bun run capture`).** Um Chromium do Playwright abre o painel em 1440x810 (16:9) e
   executa cada demonstração como um usuário: abre "Executar agente", usa os atalhos de demonstração,
   digita pedidos, aprova, envia documento. Cada cena vira um vídeo (`recordVideo`), convertido para
   H.264 30 fps em `apps/video/public/clips/`. Um cursor é desenhado na página porque o vídeo do
   Playwright não mostra o mouse.
   - **Marcas de tempo.** Enquanto grava, o script anota quando cada evento aconteceu (ex.: `pausa`
     = o cartão de aprovação apareceu; `aprovar` = o clique). Isso vai para `clips/manifest.json`.
     As legendas, os cortes e o zoom do vídeo são ancorados nessas marcas (`scenes/demos.ts`), então
     se o app ficar mais rápido ou mais lento basta capturar de novo: tudo se realinha sozinho.
   - **Dados limpos.** O banco de desenvolvimento tem resíduos de testes (agentes "QA Form",
     aprovações antigas). As telas recebem as respostas REAIS da API filtradas (só agentes semente e
     só o que a própria captura criou), a mesma técnica dos testes E2E (`e2e/support/page.ts`). O
     documento e o fato de memória criados na captura são apagados no fim.
   - **Sem custo e determinístico.** A stack roda com `LLM_PROVIDER=scripted` (ADR 0011): nenhuma
     chamada ao OpenRouter e nenhuma chave lida.
2. **Composição (`src/`).** `Tutorial.tsx` encadeia as cenas com `TransitionSeries` (as cenas ficam
   coladas mesmo quando a duração de um clipe muda). Cada demonstração (`DemoScene`) tem texto à
   esquerda (o que é, **por que** existe e a legenda do passo atual) e o clipe à direita numa janela de
   navegador. Esperas e digitação são aceleradas (1,3x a 3,5x); o resultado na tela fica em 1x. A
   transição entre cenas apaga a anterior antes de mostrar a próxima, para os textos nunca se
   sobreporem.
3. **Render (`bun run render`).** Gera o MP4 (H.264, CRF 23), a capa (`Poster`, frame 110) e o GIF
   (composição `Preview` → ffmpeg com paleta própria, 12 fps, 960 px).

## Como regenerar

```bash
# na raiz: a stack precisa estar de pé (modo scripted é o padrão do compose)
docker compose up -d --build

cd apps/video
bun run capture        # regrava os clipes e o manifesto (~3 min). ONLY=calc,ticket bun run capture = só alguns
bun run render         # docs/video/colmeia-tutorial.mp4, poster.png, preview.gif (~4 min)
bun run studio         # opcional: prévia interativa no Remotion Studio
```

Pela raiz também funciona: `bunx turbo run render --filter=@colmeia/video` (tarefa sem cache, porque
a saída fica fora do pacote e depende dos clipes).

Estrutura:

```
apps/video/
  scripts/capture.mjs   captura com Playwright (cenas, marcas, filtros de dados, limpeza)
  scripts/render.mjs    MP4 + capa + GIF em docs/video/
  public/clips/         clipes gravados + manifest.json (gerados pela captura)
  public/fonts/         fontes variáveis do app (OFL)
  src/scenes/demos.ts   a decupagem: cortes, velocidades, legendas e zoom de cada demonstração
  src/scenes/*.tsx      abertura, problema, arquitetura, demonstração, qualidade, como rodar
  src/components/       favo de fundo, trilho de capítulos, janela do clipe, painel de legendas
```

## Limitações (honestas)

- **Modo roteirizado.** As respostas vêm do `ScriptedProvider`: são determinísticas e os runs
  terminam em milissegundos. O "ao vivo" é real (o painel recebe os steps pelo SSE), mas é rápido. Os
  nomes de modelo na tela (ex.: `openai/gpt-6-luna`) são a configuração do agente; nenhuma chamada
  paga foi feita. O vídeo não mostra o modo OpenRouter real.
- **Cartão de aprovação aparece com atraso.** Quando o run pausa, o status muda na hora, mas o
  cartão de aprovação só aparece quando a lista de aprovações é consultada de novo (polling de alguns
  segundos). No vídeo essa espera está acelerada 3x.
- **Texto pequeno nos clipes.** O painel é gravado em 1440x810 e exibido a 91% para caber ao lado das
  legendas; nos momentos importantes há zoom. Em telas pequenas, assista em tela cheia.
- **Números da cena "Qualidade" são fixos** (evidências da fase 3). Se a contagem de testes mudar, é
  preciso editar `src/scenes/QualityScene.tsx`.
- **Runs criados pela captura ficam no ledger** (a API não apaga runs); documento e fato de memória
  são removidos no fim.
- **Sem áudio e sem narração.** Escolha deliberada (ver "Por que Remotion"), mas o vídeo exige leitura.
- **GIF é só uma prévia** (12 fps, 960 px, paleta de 128 cores).
- **Licença do Remotion:** gratuita para pessoas físicas e equipes pequenas; empresas maiores precisam
  de licença comercial (remotion.dev/license).
