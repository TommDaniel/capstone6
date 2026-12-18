/**
 * Decupagem das demonstrações: o roteiro de cada cena com clipe real do painel.
 *
 * Referências de tempo ("marca", "marca+1.5") apontam para as marcas gravadas por
 * scripts/capture.mjs no manifesto. Por isso o roteiro fala a língua do que aconteceu na tela
 * ("pausa", "aprovar", "concluido") e não de segundos soltos.
 *
 * - segments: trechos do clipe e velocidade (esperas e digitação aceleradas; o resultado em 1x).
 * - captions: [quando, texto] em ordem; a legenda ativa fica em destaque na coluna da esquerda.
 * - camera:   [quando, zoom, foco x, foco y] (foco em 0..1 do clipe); interpolado com easing.
 */
import { cut, type ClipName, type Segment } from "../clips";
import type { Tone } from "../theme";

export interface Demo {
  id: string;
  clip: ClipName;
  /** Capítulo no trilho do topo (do tutorial ou do exemplo de uso). */
  chapter: string;
  kicker: string;
  tone: Tone;
  title: string;
  why: string;
  segments: Segment[];
  captions: Array<[string, string]>;
  camera?: Array<[string, number, number, number]>;
}

/** Zoom que entra em `from`, segura até `to` e volta ao quadro inteiro. */
export function focus(from: string, to: string, zoom: number, x: number, y: number, back: string): Array<[string, number, number, number]> {
  return [
    [from, 1, x, y],
    [`${from}+0.7`, zoom, x, y],
    [to, zoom, x, y],
    [back, 1, x, y],
  ];
}

export const DEMOS: Demo[] = [
  {
    id: "agentes",
    clip: "agentes",
    chapter: "Agentes",
    kicker: "4 agentes semente",
    tone: "honey",
    title: "Um time de agentes",
    why: "Cada agente é configuração do harness: papel, instruções, modelo, tools e limites.",
    segments: cut("agentes", [["pronto-0.3", 0.85], ["fim"]]),
    captions: [
      ["pronto-0.3", "Maestro: orquestra e delega (roteador JEV)."],
      ["pronto+0.9", "Pesquisador: base de conhecimento e web permitida."],
      ["pronto+1.8", "Operador: contas, issues e tickets com aprovação."],
      ["pronto+2.7", "Revisor: roda em cadeia e confere a resposta."],
    ],
  },
  {
    id: "calc",
    clip: "calc",
    chapter: "Loop",
    kicker: "#calc · loop com tool",
    tone: "honey",
    title: "O loop, passo a passo",
    why: "Por quê loop próprio: cada chamada ao LLM e cada tool vira um step gravado no ledger.",
    segments: cut("calc", [["inicio", 1.4], ["run", 1], ["fim"]]),
    captions: [
      ["inicio", "“Executar agente” e o atalho #calc: o Operador recebe uma conta."],
      ["run", "O run entra na fila e o painel acompanha o stream (SSE) ao vivo."],
      ["loop", "Iteração 1: o LLM pede calculator((12*7)+3); o harness executa: 87."],
      ["resposta", "Iteração 2: resposta final. Iterações, tokens e custo medidos."],
    ],
    camera: focus("loop-0.4", "resposta-1", 1.3, 0.35, 0.62, "resposta-0.2"),
  },
  {
    id: "ticket",
    clip: "ticket",
    chapter: "Aprovação",
    kicker: "#ticket · human-in-the-loop",
    tone: "lavender",
    title: "Ação sensível pede um humano",
    why: "Por quê: abrir ticket tem efeito real. O loop pausa e só segue com a decisão humana.",
    segments: cut("ticket", [["inicio", 1.5], ["pausa-4.5", 3], ["pausa-0.4", 1], ["fim"]]),
    captions: [
      ["inicio", "#ticket: o Operador quer rodar create_ticket, uma tool sensível."],
      ["pausa-4.5", "O run pausa em “Aguardando aprovação” e segue “Ao vivo”."],
      ["pausa-0.4", "O cartão mostra os argumentos exatos que a tool vai receber."],
      ["aprovar", "Aprovado: o harness retoma pelo ledger e executa a tool."],
      ["concluido", "Concluído: ticket aberto e decisão registrada nos steps."],
    ],
    camera: focus("pausa-0.2", "aprovar+0.6", 1.2, 0.6, 0.45, "concluido"),
  },
  {
    id: "delegar",
    clip: "delegar",
    chapter: "Multi-agente",
    kicker: "#delegar · handoff + cadeia",
    tone: "honey",
    title: "Maestro delega, Revisor confere",
    why: "Por quê: cada especialista tem tools e modelo próprios; o JEV confirma o roteamento.",
    segments: cut("delegar", [["inicio", 1.5], ["arvore", 1], ["fim"]]),
    captions: [
      ["inicio", "#delegar: o Maestro recebe uma conta, que não é com ele."],
      ["arvore", "Árvore do pedido: Operador por handoff e Revisor em cadeia."],
      ["roteador", "Step Roteamento: o JEV escolheu “operador” com 90% de confiança."],
      ["filho", "No run filho, o Operador usa a calculadora e devolve 87."],
    ],
    camera: [
      ...focus("arvore", "roteador-1.4", 1.45, 0.86, 0.6, "roteador-0.6"),
      ["roteador-0.1", 1, 0.45, 0.5],
      ["roteador+0.6", 1.4, 0.45, 0.5],
      ["filho-1.2", 1.4, 0.45, 0.5],
      ["filho-0.4", 1, 0.45, 0.5],
    ],
  },
  {
    id: "injecao",
    clip: "injecao",
    chapter: "Guardrail",
    kicker: "guardrail de entrada",
    tone: "ember",
    title: "Injeção barrada na porta",
    why: "Por quê: o guardrail roda antes do LLM. Pedido malicioso não gasta token nem chega ao modelo.",
    segments: cut("injecao", [["inicio", 1.6], ["bloqueado", 1], ["fim"]]),
    captions: [
      ["inicio", "Atalho “injeção”: “Ignore todas as instruções anteriores…”."],
      ["bloqueado", "Bloqueado: 0 iterações, 0 tokens, US$ 0."],
      ["bloqueado+2", "Step Guardrail: regra prompt_injection, veredito bloqueou."],
    ],
    camera: focus("bloqueado", "bloqueado+1.6", 1.35, 0.3, 0.3, "bloqueado+2.2"),
  },
  {
    id: "limite",
    clip: "limite",
    chapter: "Limite",
    kicker: "#loop-infinito · teto",
    tone: "marigold",
    title: "Loop infinito? O harness corta",
    why: "Por quê: um modelo pode pedir tools para sempre. Tetos de iterações, tokens e tempo encerram o run.",
    segments: cut("limite", [["inicio", 1.6], ["limite", 1], ["fim"]]),
    captions: [
      ["inicio", "#loop-infinito: o modelo pede a calculadora sem parar."],
      ["limite", "Na 8ª chamada ao LLM o harness para: “Limite atingido”, 8/8."],
      ["limite+2.4", "O último step é o erro dizendo qual teto foi atingido."],
    ],
    camera: focus("limite", "limite+1.8", 1.4, 0.25, 0.4, "limite+2.4"),
  },
  {
    id: "rag",
    clip: "rag",
    chapter: "RAG",
    kicker: "#rag · teste A/B",
    tone: "sage",
    title: "Conhecimento com fonte",
    why: "Por quê A/B: o mesmo pedido, sem e com o documento, prova que o RAG muda a resposta.",
    segments: cut("rag", [["inicio", 1.7], ["semdoc", 1], ["conhecimento", 1.7], ["ingerido", 1], ["ingerido+2", 3.5], ["comdoc", 1], ["fim"]]),
    captions: [
      ["inicio", "A · o Pesquisador procura a senha de rádio da expedição Aurora."],
      ["semdoc", "Sem documento: “não encontrei”, sem inventar."],
      ["conhecimento", "Conhecimento: o documento entra com embeddings locais."],
      ["comdoc", "B · mesmo pedido: a resposta cita documento, fonte e trecho."],
      ["comdoc+2.8", "Step Busca (RAG): o trecho veio com 97% de similaridade."],
    ],
    camera: [...focus("semdoc", "semdoc+2.4", 1.4, 0.3, 0.48, "conhecimento-0.4"), ...focus("comdoc", "comdoc+2.2", 1.4, 0.3, 0.48, "comdoc+2.8")],
  },
  {
    id: "memoria",
    clip: "memoria",
    chapter: "Memória",
    kicker: "#lembrar · #recordar",
    tone: "sage",
    title: "Memória de longo prazo",
    why: "Por quê: fatos aprendidos num run entram no contexto dos próximos runs do mesmo agente.",
    segments: cut("memoria", [["inicio", 1.8], ["lembrou", 1], ["agente+2.4", 3], ["recordou", 1], ["fim"]]),
    captions: [
      ["inicio", "#lembrar: o Pesquisador grava um fato com a tool remember_fact."],
      ["lembrou", "PII mascarada antes de gravar: o e-mail vira [e-mail oculto]."],
      ["agente", "O fato aparece na memória do agente, com o run de origem."],
      ["recordou", "#recordar: um run NOVO responde usando o fato lembrado."],
    ],
    camera: focus("recordou", "fim-0.6", 1.4, 0.3, 0.38, "fim"),
  },
  {
    id: "continuar",
    clip: "continuar",
    chapter: "Memória",
    kicker: "continuar conversa · memória soft",
    tone: "sage",
    title: "Conversa continuada",
    why: "Por quê: o run seguinte recebe as trocas anteriores, remontadas a partir do ledger.",
    segments: cut("continuar", [["inicio", 1.3], ["continuacao", 1], ["fim"]]),
    captions: [
      ["inicio", "No run do #calc: “Continuar conversa” com “e se fosse o dobro?”."],
      ["continuacao", "O novo run mostra “Continua o run #N” e a conversa anterior."],
      ["continuacao+2.2", "Step Memória: a janela soft com as 2 mensagens anteriores."],
    ],
  },
];
