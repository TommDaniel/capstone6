/**
 * Roteiro do "exemplo de uso" com MODELOS REAIS (docs/video/colmeia-uso-real.mp4).
 *
 * O QUE: dois pedidos reais gravados com a stack em LLM_PROVIDER=openrouter (capture.mjs, ONLY=uso-real):
 *   1. Operador abre um ticket → create_ticket é sensível → pausa → humano aprova → resposta.
 *   2. Maestro recebe uma conta → JEV confirma o roteamento → handoff ao Operador → Revisor em cadeia.
 * POR QUÊ dois pedidos e não um só: um filho de handoff que pausa para aprovação devolve erro ao pai
 *   (limitação registrada em docs/RELATORIO.md). Mostrar o HITL dentro da delegação seria mostrar
 *   um caminho que hoje não funciona; separados, os dois fluxos são verdadeiros.
 * COMO: os números (modelos, tokens, custo, confiança do JEV) vêm do manifesto, lidos da API no fim
 *   da gravação; nada aqui é digitado à mão. Esperas dos modelos são aceleradas e o selo na janela
 *   mostra a velocidade de cada trecho; as constantes abaixo também aparecem nas legendas.
 */
import manifest from "../../public/clips/manifest.json";
import { cut } from "../clips";
import { focus, type Demo } from "./demos";

export const USO_CHAPTERS = ["Aprovação", "Delegação", "Custo"] as const;

export const USO_FRAME = {
  chapters: USO_CHAPTERS,
  railLabel: "exemplo de uso · modelos reais",
  clipLabel: "localhost:3000 · LLM_PROVIDER=openrouter · modelos reais",
  showRate: true,
} as const;

/** Um run gravado, como a captura o guardou no manifesto. */
export interface RealRun {
  id: number;
  agent: string;
  trigger: string;
  model: string | null;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  routing?: { router: string; chosen: string; confidence: number; cost_usd: number };
  /** Primeira linha da resposta do Revisor (runs em cadeia). */
  verdict?: string;
}

const TICKET_RUNS: RealRun[] = manifest.clips["uso-ticket"].runs;
const DELEGATE_RUNS: RealRun[] = manifest.clips["uso-delegar"].runs;

/** Todos os runs da gravação, na ordem em que aparecem no vídeo. */
export const REAL_RUNS: RealRun[] = [...TICKET_RUNS, ...DELEGATE_RUNS];

function byAgent(runs: RealRun[], agent: string): RealRun {
  const run = runs.find((r) => r.agent === agent);
  if (!run) throw new Error(`run do agente ${agent} ausente no manifesto (rode ONLY=uso-real bun run capture)`);
  return run;
}

export const usd = (value: number, digits = 4) =>
  `US$ ${value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export const int = (value: number) => value.toLocaleString("pt-BR");

/** Nome do modelo sem o provedor ("deepseek/deepseek-v4.1-flash" → "deepseek-v4.1-flash"). */
const short = (model: string | null) => model?.split("/").pop() ?? "?";

const ticket = byAgent(TICKET_RUNS, "operador");
const maestro = byAgent(DELEGATE_RUNS, "maestro");
const reviewer = byAgent(DELEGATE_RUNS, "revisor");
const confidence = Math.round((maestro.routing?.confidence ?? 0) * 100);

/** Velocidades: digitação e espera dos modelos aceleradas; o resultado na tela em tempo real. */
const TYPE = 3;
const WAIT = 2;
const TREE_WAIT = 4;

export const USO_DEMOS: Demo[] = [
  {
    id: "uso-ticket",
    clip: "uso-ticket",
    chapter: "Aprovação",
    kicker: "pedido 1 · Operador · HITL",
    tone: "lavender",
    title: "Abrir um ticket, com aprovação",
    why: `Modelo real (${ticket.model}). A tool tem efeito no mundo, então o harness pede um humano.`,
    segments: cut("uso-ticket", [["inicio", TYPE], ["run", WAIT], ["pausa-0.3", 1], ["aprovar+0.8", WAIT], ["concluido", 1], ["fim"]]),
    captions: [
      ["inicio", `Pedido em texto livre ao Operador (digitação ${TYPE}×).`],
      ["run", `O modelo decide chamar create_ticket (espera ${WAIT}×).`],
      ["pausa-0.3", "Tool sensível: o run pausa com os argumentos que o modelo escreveu."],
      ["aprovar", "Aprovado: o harness retoma e abre o ticket."],
      ["resposta", "Resposta em markdown com o número do ticket."],
      ["custo", `Este run: ${int(ticket.tokens_in)} → ${int(ticket.tokens_out)} tokens, ${usd(ticket.cost_usd)}.`],
    ],
    camera: [
      ...focus("pausa-0.1", "aprovar+0.5", 1.25, 0.55, 0.42, "concluido"),
      ...focus("resposta", "custo-0.6", 1.4, 0.3, 0.5, "custo-0.1"),
      ...focus("custo", "fim-0.3", 1.35, 0.5, 0.18, "fim"),
    ],
  },
  {
    id: "uso-delegar",
    clip: "uso-delegar",
    chapter: "Delegação",
    kicker: "pedido 2 · Maestro · JEV + cadeia",
    tone: "honey",
    title: "Maestro delega, Revisor confere",
    why: "Um modelo por agente. O JEV confirma para quem delegar antes do handoff.",
    segments: cut("uso-delegar", [["inicio", TYPE], ["run", TREE_WAIT], ["concluido-0.3", 1], ["roteador+2.6", 1.4], ["revisor-0.4", 1], ["fim"]]),
    captions: [
      ["inicio", `Uma conta sobre o mesmo disco, ao Maestro (digitação ${TYPE}×).`],
      ["run", `Modelos reais trabalhando (espera ${TREE_WAIT}×).`],
      ["concluido-0.3", "351 GB. Operador por handoff, Revisor em cadeia."],
      ["modelo", `Maestro (${short(maestro.model)}) pede o handoff.`],
      ["roteador", `Step Roteamento: o JEV escolheu “${maestro.routing?.chosen ?? "?"}” (${confidence}%).`],
      ["revisor", `Revisor (${short(reviewer.model)}): “${reviewer.verdict ?? "?"}”.`],
    ],
    camera: [
      ...focus("concluido", "concluido+2.4", 1.3, 0.55, 0.55, "concluido+3"),
      ...focus("modelo", "modelo+2", 1.4, 0.35, 0.45, "modelo+2.6"),
      ...focus("roteador", "roteador+2.4", 1.4, 0.4, 0.5, "roteador+2.8"),
      ...focus("revisor", "fim-0.4", 1.3, 0.3, 0.5, "fim"),
    ],
  },
];
