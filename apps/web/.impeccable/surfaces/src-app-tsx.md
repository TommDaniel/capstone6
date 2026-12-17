---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

Scope: app shell + Agentes (lista, detalhe) + Runs (lista, detalhe com linha do tempo) + placeholders Aprovações/Conhecimento.
Mode: Operate. Audience: developers de engenharia/ops (ver PRODUCT.md). Job: entender agentes e auditar runs passo a passo.
Constraints: fase 1 sem POST de run (botão desabilitado com dica), PT-BR, AA, reduced-motion, roles estáveis para E2E.

## Direction contract

THESIS: Um run é um favo sendo preenchido: cada step é uma célula, cada limite é um quadro com N células. Recusa o padrão da categoria (quase-preto neutro + um neon brilhante + grade de cards iguais).

OWN-WORLD: Chão de própolis (marrom-quase-preto quente), painéis de cera um tom acima, trilho lateral mais escuro. Acento mel (âmbar do índice Pfund). Paleta de forrageio para famílias de step: mel (pensar), lavanda (controle), sálvia (conhecimento), borragem (ação), cera (entrada/saída), brasa (erro). Bordas finas, sem brilho, sem vidro. Tipos: Bricolage Grotesque nos títulos e nomes de agentes, Hanken Grotesk na UI, JetBrains Mono em IDs, modelos, números e JSON.

STORY: O developer vê os quatro agentes semente com papel, modelo e tools legíveis, abre um agente e entende instruções e limites; vai em Runs, filtra por status, abre um run e lê a linha do tempo do harness até a saída ou o erro, expandindo o payload que precisar.

FIRST VIEWPORT: Trilho lateral com marca hexagonal e 4 destinos; topo com título da página, pílula de status da API e alternador de tema; área de trabalho com cabeçalho (título display + contagem + ação primária desabilitada "Executar · fase 2") e grade de cards de agentes 3 col desktop / 1 col mobile, cada card com o medidor de favo das tools.

FORM: Shell de produto padrão (side rail + top bar) com o movimento-assinatura "medidor de favo": células hexagonais que quantificam tools, iterações usadas/máximo e nós da linha do tempo. seed: none (unavailable) — concept-seed pediu consentimento de telemetria que só o usuário pode dar; subagente headless sem canal de pergunta.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
