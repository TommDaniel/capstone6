import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { Backdrop } from "../components/Backdrop";
import { ChapterRail } from "../components/ChapterRail";
import { Hex } from "../components/Hex";
import { Reveal } from "../components/Reveal";
import { C, FONT, tint, type Tone } from "../theme";

/** Números das evidências da fase 3 (docs/evidencias/fase3-testes.md e complexidade/RESUMO.md). */
interface Stat {
  value: number;
  prefix?: string;
  label: string;
  detail: string;
  tone: Tone;
}

const STATS: Stat[] = [
  { value: 249, label: "testes E2E (Playwright)", detail: "API 61 · desktop 94 · mobile 94, com regressão visual e axe", tone: "honey" },
  { value: 195, label: "testes da API (cargo test)", detail: "harness, guardrails, aprovação, memória, RAG", tone: "borage" },
  { value: 154, label: "testes do front (Vitest)", detail: "componentes, hooks, stream SSE", tone: "sage" },
  { value: 10, prefix: "≤ ", label: "complexidade por função", detail: "Rust e TypeScript, medida com lizard + ESLint", tone: "lavender" },
];

function StatCard({ stat, index }: { stat: Stat; index: number }) {
  const frame = useCurrentFrame();
  const start = 20 + index * 12;
  const n = Math.round(interpolate(frame, [start, start + 40], [0, stat.value], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }));
  const color = C[stat.tone];
  return (
    <Reveal at={start} style={{ width: 400 }}>
      <div style={{ height: 380, borderRadius: 22, backgroundColor: C.surface, border: `1px solid ${C.line}`, padding: 34, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16 }}>
        <Hex size={44} fill={tint(color, 22)} stroke={color} strokeWidth={2.5} />
        <span style={{ fontFamily: FONT.mono, fontSize: 104, fontWeight: 700, color, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
          {stat.prefix ?? ""}
          {n}
        </span>
        <span style={{ fontFamily: FONT.display, fontSize: 32, fontWeight: 700, color: C.ink, lineHeight: 1.1 }}>{stat.label}</span>
        <span style={{ fontFamily: FONT.ui, fontSize: 23, color: C.inkMuted, lineHeight: 1.3 }}>{stat.detail}</span>
      </div>
    </Reveal>
  );
}

export function QualityScene() {
  return (
    <AbsoluteFill>
      <Backdrop glow="50% 30%" />
      <ChapterRail current="Qualidade" />
      <Reveal at={0} style={{ position: "absolute", left: 90, top: 150 }}>
        <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 72, letterSpacing: "-0.025em", color: C.ink }}>Pronto = teste passando + navegador</h1>
      </Reveal>
      <div style={{ position: "absolute", left: 90, right: 90, top: 300, display: "flex", justifyContent: "space-between" }}>
        {STATS.map((s, i) => (
          <StatCard key={s.label} stat={s} index={i} />
        ))}
      </div>
      <Reveal at={90} style={{ position: "absolute", left: 90, right: 90, top: 740, display: "flex", flexDirection: "column", gap: 18 }}>
        <p style={{ margin: 0, fontFamily: FONT.ui, fontSize: 34, color: C.ink }}>
          Testes nunca chamam o OpenRouter: o <b style={{ color: C.honey }}>ScriptedProvider</b> dá respostas determinísticas, sem custo e sem flakiness.
        </p>
        <p style={{ margin: 0, fontFamily: FONT.mono, fontSize: 26, color: C.inkMuted }}>evidências: docs/evidencias/ · JSON de cada run, prints do painel, relatórios de teste e de complexidade</p>
      </Reveal>
    </AbsoluteFill>
  );
}
