import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Backdrop } from "../components/Backdrop";
import { ChapterRail } from "../components/ChapterRail";
import { Hex } from "../components/Hex";
import { Reveal } from "../components/Reveal";
import { C, FONT } from "../theme";

const LINES: Array<{ at: number; prompt: boolean; text: string; note?: string }> = [
  { at: 15, prompt: true, text: "cp .env.example .env", note: "# defina APP_KEY" },
  { at: 50, prompt: true, text: "docker compose up -d --build" },
  { at: 95, prompt: false, text: "✓ db   ✓ api :8080   ✓ worker   ✓ web :3000" },
];

const CHARS_PER_FRAME = 1.4;

function TerminalLine({ line }: { line: (typeof LINES)[number] }) {
  const frame = useCurrentFrame();
  const typed = line.prompt ? Math.max(0, Math.floor((frame - line.at) * CHARS_PER_FRAME)) : frame >= line.at ? line.text.length : 0;
  const done = typed >= line.text.length;
  if (frame < line.at) return null;
  return (
    <div style={{ fontFamily: FONT.mono, fontSize: 34, lineHeight: 1.6, color: line.prompt ? C.ink : C.sage, whiteSpace: "pre" }}>
      {line.prompt ? <span style={{ color: C.honey }}>$ </span> : null}
      {line.text.slice(0, typed)}
      {done && line.note ? <span style={{ color: C.inkFaint }}>   {line.note}</span> : null}
    </div>
  );
}

function EndCard() {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", backgroundColor: C.canvas, opacity: interpolate(frame, [285, 305], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
      <Backdrop glow="50% 45%" />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
        <Hex size={110} fill={C.honey} />
        <span style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 120, letterSpacing: "-0.035em", color: C.ink }}>Colmeia</span>
        <span style={{ fontFamily: FONT.ui, fontSize: 40, color: C.inkMuted }}>Harness explícito: LLM, tools, loop, memória e aprovação humana.</span>
      </div>
    </AbsoluteFill>
  );
}

export function ClosingScene() {
  return (
    <AbsoluteFill>
      <Backdrop />
      <ChapterRail current="Rodar" />
      <Reveal at={0} style={{ position: "absolute", left: 90, top: 150 }}>
        <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 72, letterSpacing: "-0.025em", color: C.ink }}>Rode na sua máquina</h1>
      </Reveal>
      <div style={{ position: "absolute", left: 90, top: 270, width: 1740, height: 250, borderRadius: 20, backgroundColor: C.rail, border: `1px solid ${C.line}`, padding: "30px 40px", boxSizing: "border-box" }}>
        {LINES.map((l) => (
          <TerminalLine key={l.text} line={l} />
        ))}
      </div>
      <Reveal at={110} style={{ position: "absolute", left: 90, top: 570, width: 1740, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "28px 60px" }}>
        <Item label="Painel" value="http://localhost:3000" />
        <Item label="API" value="http://localhost:8080" />
        <Item label="Sem chave" value="LLM_PROVIDER=scripted: demo determinística, custo zero" />
        <Item label="Com OPENROUTER_API_KEY" value="modelos reais por agente + JEV no roteamento" />
      </Reveal>
      <Reveal at={150} style={{ position: "absolute", left: 90, top: 840, width: 1740 }}>
        <p style={{ margin: 0, fontFamily: FONT.ui, fontSize: 34, color: C.inkMuted, lineHeight: 1.4 }}>
          Abra o painel, clique em <b style={{ color: C.honey }}>Executar agente</b> e use os atalhos de demonstração: #calc, #ticket, #delegar, #loop-infinito, injeção.
        </p>
      </Reveal>
      <EndCard />
    </AbsoluteFill>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontFamily: FONT.mono, fontSize: 22, color: C.honey }}>{label}</span>
      <span style={{ fontFamily: FONT.ui, fontSize: 30, color: C.ink, lineHeight: 1.3 }}>{value}</span>
    </div>
  );
}
