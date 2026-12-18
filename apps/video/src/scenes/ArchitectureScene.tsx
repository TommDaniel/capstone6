import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop } from "../components/Backdrop";
import { ChapterRail } from "../components/ChapterRail";
import { Hex } from "../components/Hex";
import { C, FONT, tint, type Tone } from "../theme";

/**
 * Diagrama animado da arquitetura (docs/ARQUITETURA.md §1): cada caixa entra quando a legenda fala
 * dela e as setas "desenham" o caminho de um run, do clique no painel até o step voltar pelo SSE.
 */

interface Node {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  sub: string;
  tone: Tone;
  at: number; // segundos
}

const NODES: Node[] = [
  { id: "web", x: 90, y: 330, w: 330, h: 150, title: "Painel", sub: "React + Vite · :3000", tone: "wax", at: 0.3 },
  { id: "api", x: 560, y: 330, w: 330, h: 150, title: "API", sub: "Rust · Laravel for Rust · :8080", tone: "honey", at: 3.2 },
  { id: "db", x: 560, y: 640, w: 330, h: 170, title: "Postgres 17", sub: "pgvector · ledger · fila · memória", tone: "sage", at: 4.6 },
  { id: "worker", x: 1030, y: 250, w: 420, h: 310, title: "Worker · Harness", sub: "", tone: "honey", at: 7.2 },
  { id: "emb", x: 1030, y: 640, w: 420, h: 170, title: "Embeddings locais", sub: "fastembed · MiniLM · 384d", tone: "sage", at: 9.6 },
  { id: "or", x: 1560, y: 250, w: 290, h: 140, title: "OpenRouter", sub: "um modelo por agente", tone: "borage", at: 11.6 },
  { id: "jev", x: 1560, y: 420, w: 290, h: 140, title: "JEV", sub: "roteamento do Maestro", tone: "lavender", at: 12.6 },
];

interface Edge {
  d: string;
  at: number;
  tone: Tone;
  label?: [string, number, number];
  dashed?: boolean;
}

const EDGES: Edge[] = [
  { d: "M420 380 L560 380", at: 2.4, tone: "wax", label: ["REST", 445, 365] },
  { d: "M725 480 L725 640", at: 5.2, tone: "honey", label: ["enfileira o run", 740, 570] },
  { d: "M890 680 C960 680 960 420 1030 420", at: 7.8, tone: "honey", label: ["job", 912, 470] },
  { d: "M1450 320 L1560 320", at: 12.0, tone: "borage" },
  { d: "M1450 490 L1560 490", at: 13.0, tone: "lavender" },
  { d: "M1240 560 L1240 640", at: 10.0, tone: "sage" },
  { d: "M1030 520 C960 520 960 760 890 760", at: 14.6, tone: "sage", label: ["grava cada step", 1046, 612] },
  { d: "M560 440 L420 440", at: 16.0, tone: "honey", label: ["SSE ao vivo", 428, 518], dashed: true },
];

const LOOP: Array<[string, Tone]> = [
  ["guardrails", "lavender"],
  ["contexto: memória + RAG", "sage"],
  ["LLM", "honey"],
  ["tools", "borage"],
  ["aprovação humana", "lavender"],
  ["limites", "marigold"],
];

const CAPTIONS: Array<[number, string]> = [
  [0, "O painel (React) só fala com a API: REST para comandos, SSE para acompanhar."],
  [3.2, "A API em Rust grava o run e enfileira um job no Postgres: responde na hora."],
  [7.2, "O worker roda o harness: guardrails, contexto, LLM, tools, aprovação e limites."],
  [11.6, "LLM via OpenRouter, um modelo barato por agente; o JEV decide o roteamento."],
  [14.6, "Cada step vai para o ledger e volta pelo SSE: o painel mostra o run ao vivo."],
];

const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;

function NodeBox({ node, t }: { node: Node; t: number }) {
  const color = C[node.tone];
  const shown = interpolate(t, [node.at, node.at + 0.6], [0, 1], ease);
  return (
    <div style={{ position: "absolute", left: node.x, top: node.y, width: node.w, height: node.h, opacity: shown, scale: String(0.94 + shown * 0.06), borderRadius: 18, backgroundColor: C.surface, border: `2px solid ${tint(color, 55)}`, padding: "22px 26px", boxSizing: "border-box", boxShadow: `0 30px 60px -30px black` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <Hex size={30} fill={color} />
        <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 36, color: C.ink, letterSpacing: "-0.02em" }}>{node.title}</span>
      </div>
      {node.sub ? <p style={{ margin: "12px 0 0", fontFamily: FONT.mono, fontSize: 20, lineHeight: 1.35, color: C.inkMuted }}>{node.sub}</p> : null}
      {node.id === "worker" ? <LoopChips t={t - node.at} /> : null}
    </div>
  );
}

function LoopChips({ t }: { t: number }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
      {LOOP.map(([label, tone], i) => (
        <span key={label} style={{ opacity: interpolate(t, [0.4 + i * 0.25, 0.8 + i * 0.25], [0, 1], ease), padding: "6px 14px", borderRadius: 99, fontFamily: FONT.ui, fontSize: 22, color: C[tone], backgroundColor: tint(C[tone], 14), border: `1px solid ${tint(C[tone], 32)}` }}>
          {label}
        </span>
      ))}
    </div>
  );
}

function Edges({ t }: { t: number }) {
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }} aria-hidden>
      {EDGES.map((e) => {
        const p = interpolate(t, [e.at, e.at + 0.8], [0, 1], ease);
        return (
          <g key={e.d} opacity={p > 0 ? 1 : 0}>
            <path d={e.d} fill="none" stroke={C[e.tone]} strokeWidth={4} strokeLinecap="round" pathLength={1} strokeDasharray={e.dashed ? "0.03 0.025" : "1 1"} strokeDashoffset={e.dashed ? 0 : 1 - p} opacity={e.dashed ? p : 1} />
            {e.label ? (
              <text x={e.label[1]} y={e.label[2]} fill={C[e.tone]} opacity={p} style={{ fontFamily: FONT.mono, fontSize: 20 }}>
                {e.label[0]}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function Caption({ t }: { t: number }) {
  const current = CAPTIONS.filter(([start]) => t >= start).pop() ?? CAPTIONS[0];
  if (!current) return null;
  const [start, text] = current;
  return (
    <div style={{ position: "absolute", left: 90, right: 70, top: 880, display: "flex", gap: 18, alignItems: "center", opacity: interpolate(t, [start, start + 0.4], [0, 1], ease) }}>
      <Hex size={34} fill={C.honey} />
      <span style={{ fontFamily: FONT.ui, fontSize: 38, color: C.ink, fontWeight: 500 }}>{text}</span>
    </div>
  );
}

export function ArchitectureScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <AbsoluteFill>
      <Backdrop glow="60% 40%" />
      <ChapterRail current="Arquitetura" />
      <h1 style={{ position: "absolute", left: 90, top: 130, margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 64, letterSpacing: "-0.025em", color: C.ink }}>
        O caminho de um run
      </h1>
      <p style={{ position: "absolute", left: 90, top: 214, margin: 0, fontFamily: FONT.ui, fontSize: 28, color: C.inkMuted }}>
        Por quê fila + worker: o run pode demorar, pausar à espera de um humano e retomar sem prender a requisição.
      </p>
      <Edges t={t} />
      {NODES.map((n) => (
        <NodeBox key={n.id} node={n} t={t} />
      ))}
      <Caption t={t} />
    </AbsoluteFill>
  );
}
