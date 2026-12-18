# Colmeia · direção visual

> **O que é:** o contrato visual do painel (`apps/web`). Todo componente novo segue isto.
> **Por que existe:** o usuário pediu um visual marcante e não genérico. Sem um documento único, cada
> tela inventa a sua cor e o resultado vira "template". Aqui as decisões ficam escritas com o porquê.
> **Como usar:** os valores abaixo existem como tokens em `src/styles/tokens.css` (`@theme` do
> Tailwind v4). Nunca use cor ou fonte "solta" em componente: use a classe do token (`bg-surface`,
> `text-ink-muted`, `font-display`, `text-honey`…).

## 1. Ideia central: "um run é um favo sendo preenchido"

O produto mostra o *harness* de agentes de IA. Em vez da estética padrão de painéis de IA
(quase-preto neutro + um neon brilhante + cards iguais), a Colmeia usa o mundo da própria colmeia de
forma **funcional**, não decorativa:

- **Célula hexagonal = unidade contável.** Tools de um agente, iterações usadas de um run (de um
  máximo) e cada passo (step) da linha do tempo são desenhados como células de favo.
  Isso é o *movimento-assinatura*: o hexágono sempre carrega um dado, nunca é enfeite.
- **Própolis e cera como materiais.** O fundo escuro é marrom-quase-preto quente (própolis), os
  painéis são um tom acima (cera escura), o texto é branco-cera. Nada de preto/cinza neutro frio.
- **Mel como único acento.** Âmbar (tirado do índice Pfund de cor do mel) marca ação primária,
  seleção atual e o que está "vivo" (run em execução).

**Por que escuro como padrão:** o usuário é developer, usa o painel ao lado do editor e do terminal,
muitas vezes à noite. Tema claro ("cera") existe e é escolhido no topo; a escolha fica salva.

## 2. Cor

Estratégia: **Restrita com papéis** (neutros quentes + mel como acento + paleta de forrageio só
para estados e tipos de step). Valores em OKLCH (perceptualmente uniformes, facilitam o contraste).

### Neutros (tema escuro · tema claro)

| Token | Papel | Escuro | Claro |
|---|---|---|---|
| `canvas` | fundo da área de trabalho | `oklch(0.165 0.012 65)` | `oklch(0.975 0.010 85)` |
| `rail` | trilho lateral, barra inferior mobile | `oklch(0.135 0.011 60)` | `oklch(0.94 0.018 82)` |
| `surface` | cards, painéis | `oklch(0.205 0.014 65)` | `oklch(0.995 0.004 85)` |
| `surface-2` | hover, blocos de código, skeleton | `oklch(0.245 0.016 68)` | `oklch(0.955 0.014 82)` |
| `line` | bordas | `oklch(0.315 0.018 70)` | `oklch(0.86 0.02 80)` |
| `line-soft` | divisórias internas | `oklch(0.265 0.015 68)` | `oklch(0.91 0.016 82)` |
| `ink` | texto principal | `oklch(0.95 0.012 85)` | `oklch(0.22 0.02 60)` |
| `ink-muted` | texto secundário | `oklch(0.77 0.02 80)` | `oklch(0.42 0.02 65)` |
| `ink-faint` | metadados (≥ 4.5:1 sobre `surface`) | `oklch(0.64 0.02 75)` | `oklch(0.50 0.02 65)` |

### Paleta de forrageio (estados e famílias de step)

Flores que as abelhas visitam viraram as famílias semânticas. No tema claro cada cor desce para
L≈0.50 para manter contraste AA como texto.

| Token | Família | Usado em |
|---|---|---|
| `honey` | pensar / vivo | `llm_call`, `routing`, `handoff`; status `running`; ação primária |
| `lavender` | controle humano/regras | `guardrail`, `approval`; status `awaiting_approval` |
| `sage` | conhecimento / sucesso | `retrieval`, `memory`; status `succeeded` |
| `borage` | ação | `tool_call`, `tool_result` |
| `wax` | entrada e saída | `input`, `output`; status `queued` |
| `marigold` | limite | status `limit_reached` |
| `ember` | erro / bloqueio | `error`; status `failed`, `blocked` |

Badges = fundo `color-mix(cor 14%, transparente)` + borda `cor 32%` + texto na própria cor.
**Status nunca depende só de cor:** todo badge tem ícone e rótulo em português.

## 3. Tipografia

| Papel | Fonte | Por quê |
|---|---|---|
| Display (títulos de página, nome de agente) | **Bricolage Grotesque** (variável, self-host via Fontsource) | Grotesca com eixo óptico e personalidade calorosa; dá identidade sem virar "fonte de marketing" |
| UI e texto | **Hanken Grotesk** (variável) | Sans de trabalho, legível em tamanho pequeno, números bons |
| Dados, IDs, modelos, JSON | **JetBrains Mono** (variável) | Monoespaçada só onde o dado é código/medida (nunca como "fantasia técnica") |

Escala fixa em rem (produto não usa tipo fluido), razão ≈1.2:
`2xs .6875` · `xs .75` · `sm .8125` · `base .9375` · `lg 1.125` · `xl 1.375` · `2xl 1.75` · `display 2.25`.
Números de métricas usam `tabular-nums`. Tracking de títulos `-0.02em` (nunca abaixo de `-0.04em`).

## 4. Espaço, raio, elevação

- Espaçamento base 4px (escala padrão do Tailwind). Grupos apertados (8–12px), seções separadas
  (32–48px), mais espaço acima de um título do que abaixo.
- Raio: `sm 6px` (chips), `md 10px` (botões, inputs), `lg 14px` (cards), `full` (pílulas).
- Elevação declarada **uma vez**: cards usam só borda `line`; só elementos flutuantes (menus,
  toasts) têm sombra `shadow-float` (offset + blur suave, sem halo colorido).

## 5. Movimento

| Token | Valor | Uso |
|---|---|---|
| `--ease-out-expo` | `cubic-bezier(0.16, 1, 0.3, 1)` | toda entrada/expansão |
| `--duration-fast` | 150ms | hover, foco |
| `--duration-base` | 220ms | expandir payload, troca de tema |
| `--duration-slow` | 320ms | entrada da linha do tempo (stagger curto) |

Movimento só comunica estado: célula "viva" pulsando num run `running`, payload expandindo,
skeleton com brilho, spotlight de mel seguindo o cursor nos cards de agente (feedback de alvo).
Sem coreografia de carregamento de página. **`prefers-reduced-motion: reduce` desliga pulsos,
brilhos e spotlight**, e as expansões viram troca instantânea.

## 6. Componentes-base (`src/ui/`)

`HexCell` / `CombMeter` (assinatura), `Badge`, `StatusBadge`, `Button`, `Card`, `SpotlightCard`,
`Skeleton`, `EmptyState`, `ErrorState`, `HoneycombField`, `JsonView`, `PageHeader`.
Fase 2: `Dialog` (`<dialog>` nativo, entrada `animate-dialog-in`), `Field`/`FieldError`, `SegmentedControl`
(radios nativos), `Checkbox`, `TagInput` e o utilitário `field-control` (`index.css`) para todo input,
select e textarea. Botão ganhou a variante `danger` (ember) para ações destrutivas. A confiança do JEV é
uma barra de mel com o número ao lado (`meter`), nunca só a barra.
Fase 3: `ScoreMeter` (similaridade de um trecho do RAG: barra de **sálvia** + número, `meter` de verdade) e
`Highlighted` (termos da consulta em `<mark>` com fundo de mel 30%, comparação sem acento). Itens recém-criados
(documento ingerido, fato lembrado) usam `animate-fresh` (acende em mel e apaga em 2,4 s; em reduced-motion some
na hora, e o selo "novo"/o aviso de status continuam dizendo o que mudou). No documento, a célula de favo carrega
o **número de trechos**; na memória, cada fato é uma célula pequena de sálvia. A conversa encadeada usa borda
**tracejada** (o que veio antes, não é este run) ligada ao "Pedido" por um fio tracejado.
Markdown do modelo: `Markdown` (`variant` `prose` na Resposta, `compact` nos steps e na conversa anterior), estilos
em `.md-favo`. Herda tamanho, entrelinha e cor do contêiner; `strong` sobe para `ink` (a ênfase aparece até em
texto `ink-muted`); títulos em Bricolage com tracking `-0.02em`; código inline e em bloco em JetBrains Mono sobre
`canvas` com borda `line-soft`; marcadores de lista em `ink-faint`; citação com fio de mel 45%; links em mel
sublinhados; tabela com cabeçalho `surface-2`. Nada de HTML cru: links só http/https, imagens viram link
(ver README, "Markdown das respostas").
Todo controle interativo tem: padrão, hover, foco visível (anel de mel 2px com offset), ativo,
desabilitado e, quando aplica, carregando.

## 7. Acessibilidade

- Contraste AA conferido nos dois temas (texto ≥ 4.5:1, texto grande e ícones ≥ 3:1).
- Foco sempre visível (`:focus-visible`), ordem de tabulação natural, link "Pular para o conteúdo".
- Roles semânticos estáveis para os testes E2E: `navigation` "Principal", `main`, `heading` por
  página, `list`/`listitem` nas listas, `button` com nome acessível, `status` no ping da API.

## 8. Créditos de terceiros

| Componente | Origem | Adaptação |
|---|---|---|
| `SpotlightCard` | React Bits (reactbits.dev, MIT + Commons Clause) | reescrito enxuto com variáveis CSS, cor de mel dos tokens, desligado em reduced-motion |
| `HoneycombField` | geometria hexagonal do `ShapeGrid` do React Bits | SVG estático com algumas células "respirando" via CSS; sem canvas |
| Ícones | lucide-react (ISC) | traço 1.75 em todo o app |
| `Markdown` | react-markdown + remark-gfm + remark-breaks (MIT) | sem `rehype-raw`; link/imagem/tabela/código próprios; tipografia `.md-favo` com os tokens |
