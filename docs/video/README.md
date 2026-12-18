# Vídeo tutorial da Colmeia

[![Assistir ao tutorial](./poster.png)](./colmeia-tutorial.mp4)

| Arquivo | O que é |
|---|---|
| [`colmeia-tutorial.mp4`](./colmeia-tutorial.mp4) | O tutorial completo: 1920x1080, 30 fps, H.264, ~2 min 50 s, sem áudio (textos na tela) |
| [`poster.png`](./poster.png) | Capa (frame da abertura com o selo "Assistir"), para o README linkar o vídeo |
| [`preview.gif`](./preview.gif) | Prévia de ~6 s: o run pausado para aprovação humana, o clique em Aprovar e o run concluído |
| [`colmeia-uso-real.mp4`](./colmeia-uso-real.mp4) | **Exemplo de uso com modelos reais** (OpenRouter + JEV): 1920x1080, 30 fps, H.264, 51 s, sem áudio. Ver [seção própria](#exemplo-de-uso-com-modelos-reais) |
| [`uso-real-preview.gif`](./uso-real-preview.gif) | Prévia de ~10 s do exemplo real: o cartão de aprovação, o clique e a resposta do modelo |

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
| 11 | Qualidade | 249 E2E, 195 testes da API, 154 testes do front, CCN ≤ 10; ScriptedProvider nos testes | Números de `docs/evidencias/fase3-testes.md`, conferidos de novo com `cargo test` e `bun run test` |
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
  scripts/capture.mjs   captura com Playwright (cenas, marcas, filtros de dados, limpeza; cenas uso-* reais)
  scripts/render.mjs    MP4 + capa + GIF em docs/video/ (`render` = tutorial, `render:uso-real` = exemplo real)
  public/clips/         clipes gravados + manifest.json (gerados pela captura)
  public/fonts/         fontes variáveis do app (OFL)
  src/scenes/demos.ts   a decupagem: cortes, velocidades, legendas e zoom de cada demonstração
  src/scenes/*.tsx      abertura, problema, arquitetura, demonstração, qualidade, como rodar
  src/scenes/usoReal.ts roteiro do exemplo com modelos reais (números lidos do manifesto)
  src/UsoReal.tsx       composição do exemplo real (abertura → 2 pedidos → custo)
  src/components/       favo de fundo, trilho de capítulos, janela do clipe, painel de legendas
```

## Limitações (honestas)

- **Modo roteirizado.** As respostas vêm do `ScriptedProvider`: são determinísticas e os runs
  terminam em milissegundos. O "ao vivo" é real (o painel recebe os steps pelo SSE), mas é rápido. Os
  nomes de modelo na tela (ex.: `openai/gpt-6-luna`) são a configuração do agente; nenhuma chamada
  paga foi feita. O modo OpenRouter real está no vídeo à parte,
  [exemplo de uso com modelos reais](#exemplo-de-uso-com-modelos-reais).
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

## Exemplo de uso com modelos reais

[![Exemplo de uso com modelos reais](./uso-real-preview.gif)](./colmeia-uso-real.mp4)

**O que é.** Um vídeo curto (51 s) com dois pedidos feitos pelo painel, como um usuário faria. Os modelos
são os de verdade, chamados pelo OpenRouter, e não o `ScriptedProvider`. Os pedidos são texto livre, sem
os atalhos `#calc`/`#ticket`.

**Por que existe.** O tutorial roda no modo roteirizado: é reproduzível e não custa nada, mas não prova que
o harness funciona com modelos reais. As evidências em
[`../evidencias/runs-reais/`](../evidencias/runs-reais/README.md) provam isso com JSON. Este vídeo mostra a
mesma coisa no painel, de ponta a ponta.

### Roteiro

| # | Cena | O que aparece | Velocidade |
|---:|---|---|---|
| 1 | Abertura | "Colmeia em uso": dois pedidos reais, OpenRouter + JEV, esperas aceleradas | — |
| 2 | Pedido 1 · Operador (`openai/gpt-6-luna`) | "Abra um ticket de prioridade alta: o servidor de build está sem espaço em disco desde hoje cedo." O modelo decide chamar `create_ticket`. A tool é sensível, então o run pausa, e o cartão mostra os argumentos que o **modelo** escreveu (título, descrição, `priority: high`). Uma pessoa clica em Aprovar, o harness retoma e a resposta sai em markdown com o número do ticket. No fim aparecem os tokens e o custo do run | digitação 3×, espera do modelo 2×, cartão e resultado 1× |
| 3 | Pedido 2 · Maestro (`deepseek/deepseek-v4.1-flash`) | "O disco do servidor de build tem 2.340 GB e precisamos liberar 15% dele. Quantos GB isso dá? Delegue ao especialista certo." A resposta é 351 GB. A árvore mostra o Operador por handoff e o Revisor (`anthropic/claude-haiku-5.5`) em cadeia. O step da chamada ao LLM mostra o modelo, e o step **Roteamento** mostra o JEV escolhendo "operador" com 100% de confiança. Por último, o run do Revisor com o veredito | digitação 3×, espera dos 3 agentes 4×, resultado 1× (rolagem final 1,4×) |
| 4 | Quanto custou | Tabela com os 4 runs: agente, modelo, tokens e `usage.cost` de cada um. Total **US$ 0,0011**, 6.796 tokens. O custo da decisão do JEV (US$ 0,000008) já está somado ao run do Maestro | — |

**Por que dois pedidos, e não um só.** O ideal seria o Maestro delegar ao Operador e o ticket pedir
aprovação dentro da delegação. Hoje isso não funciona: um filho de handoff que pausa para aprovação devolve
erro ao pai. A limitação está registrada em [`../RELATORIO.md`](../RELATORIO.md). Gravar esse caminho
mostraria um erro, e esconder o erro seria desonesto. Por isso a aprovação humana aparece num pedido
**direto** ao Operador, e a delegação (JEV, handoff e cadeia) num segundo pedido, sobre o mesmo disco.
Antes de gravar, os dois pedidos foram testados pela API (runs 3171 e 3172). Os dois seguiram o caminho
esperado na primeira tentativa.

**O que o Revisor disse, sem retoque.** No run gravado, o Revisor deu o veredito **"Precisa de ajustes"**.
A conta estava certa (351 GB), mas a resposta do Maestro não citava a delegação. Isso acontece porque o
Revisor recebe só o pedido e a resposta final, sem o ledger. Num teste anterior o veredito tinha sido
"Aprovada". O vídeo mostra o veredito que saiu na gravação: a legenda é montada a partir da resposta do
Revisor, lida da API.

### Como funciona

- **Captura** (`apps/video/scripts/capture.mjs`, cenas `uso-ticket` e `uso-delegar`). É o mesmo
  Playwright do tutorial: `recordVideo`, cursor desenhado, telas filtradas para mostrar só os agentes semente
  e o que a própria captura criou. As **marcas de tempo** (`run`, `pausa`, `aprovar`, `concluido`,
  `roteador`, `revisor`...) vão para `public/clips/manifest.json`. Junto com elas vão os **números reais**
  de cada run (modelo, tokens, `cost_usd`, confiança do JEV e veredito do Revisor), lidos de
  `GET /api/runs/{id}` no fim da gravação. Nenhum número do vídeo foi digitado à mão.
- **Trava de modo.** As cenas reais só rodam com `ONLY=uso-real`, e o script confere o modo dentro do
  contêiner (`docker compose exec api printenv LLM_PROVIDER`). Cenas reais exigem `openrouter`; as do
  tutorial exigem `scripted`. As duas não se misturam numa mesma execução, para o tutorial não gastar
  crédito por engano. O script lê só a variável de modo, nunca a chave.
- **Montagem** (`src/UsoReal.tsx`, `src/scenes/usoReal.ts`, `src/scenes/UsoRealScenes.tsx`). São as mesmas
  peças do tutorial (`DemoScene`, legendas à esquerda, clipe à direita, zoom ancorado nas marcas), com duas
  diferenças:
  - **Selo de velocidade.** Fica na barra da janela: "▶▶ acelerado 2×" ou "▶ tempo real 1×", conforme o
    trecho que está passando. As legendas também dizem a velocidade ("espera 2×"). Modelos reais levam
    alguns segundos e variam a cada execução. Cortar a espera esconderia que ela existe; acelerar e avisar
    mantém o vídeo curto sem mentir.
  - **Cena de custo.** A tabela é gerada do manifesto.

### Como regenerar

```bash
# 1. stack em modo real (na raiz; a chave vem do .env pelo compose, nada é editado)
LLM_PROVIDER=openrouter docker compose up -d api worker
docker compose exec -T api printenv LLM_PROVIDER     # openrouter

# 2. grava os 2 clipes (~1 min, ~US$ 0,001) e renderiza (~2 min)
cd apps/video
ONLY=uso-real bun run capture
bun run render:uso-real     # docs/video/colmeia-uso-real.mp4 + uso-real-preview.gif

# 3. volta para o modo roteirizado
cd ../.. && docker compose up -d api worker
docker compose exec -T api printenv LLM_PROVIDER     # scripted
```

### Custo da gravação

O gasto foi medido no campo `usage` de `GET https://openrouter.ai/api/v1/key`, antes e depois.

| O quê | US$ |
|---|---|
| Os 4 runs que aparecem no vídeo (#3175 Operador; #3179 Maestro, com o JEV; #3180 Operador; #3181 Revisor) | 0,0011 |
| Sessão inteira: 2 testes de roteiro pela API, a 1ª gravação dos dois clipes e a regravação do pedido 2 | **0,0025** |

A regravação foi necessária porque, na primeira, a árvore do painel ainda mostrava o Revisor "Executando"
no momento do corte. O orçamento combinado era US$ 0,20.

### Limitações (honestas)

- **O vídeo não é reproduzível ao pé da letra.** Outra gravação terá outras palavras, outros tokens, outro
  custo e talvez outro veredito do Revisor. O roteiro aguenta essa variação porque as legendas e a tabela
  leem os números do manifesto, mas o texto das respostas muda.
- **Esperas aceleradas.** A digitação está a 3× e a espera dos modelos a 2× ou 4×. Ao Aprovar, o run do
  ticket já tinha levado cerca de 2 s até a pausa. O pedido 2 levou cerca de 4,5 s no Maestro, mais
  1,7 s no Operador e 2,7 s no Revisor. A espera vista na tela é maior que isso, porque o painel recarrega a
  árvore para mostrar o filho concluído.
- **Aprovação humana e delegação estão em pedidos separados**, pela limitação do handoff com filho pausado
  (ver acima).
- **Os modelos são os de cada agente semente**, escolhidos por serem baratos (ADR 0008). Não foi testado
  se um modelo mais forte no Maestro mudaria o veredito do Revisor.
- **Os runs gravados ficam no ledger** (a API não apaga runs). O ticket criado (#197) fica no sistema de
  tickets simulado (uma tabela no Postgres); nada sai para sistemas externos.
- **O GIF é só uma prévia** (10 fps, 800 px) para caber em menos de 6 MB.

