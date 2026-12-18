import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { Backdrop } from "../components/Backdrop";
import { ChapterRail } from "../components/ChapterRail";
import { Hex } from "../components/Hex";
import { Reveal } from "../components/Reveal";
import { C, FONT, tint, type Tone } from "../theme";

const QUESTIONS = [
  "Quantas vezes ele chamou o modelo?",
  "Qual tool rodou, com quais argumentos?",
  "Quem autorizou a ação sensível?",
  "Quanto custou? Quando ele para?",
];

const STEPS: Array<[string, Tone]> = [
  ["Entrada", "wax"],
  ["Guardrail", "lavender"],
  ["Chamada ao LLM", "honey"],
  ["Chamada de tool", "borage"],
  ["Resultado da tool", "borage"],
  ["Chamada ao LLM", "honey"],
  ["Guardrail", "lavender"],
  ["Saída", "wax"],
];

const OPEN_AT = 180;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.65, 0, 0.35, 1) } as const;

function BlackBox() {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 1160, top: 300, width: 520, height: 520, opacity: interpolate(frame, [OPEN_AT, OPEN_AT + 20], [1, 0], clamp), scale: String(interpolate(frame, [OPEN_AT, OPEN_AT + 20], [1, 0.9], clamp)) }}>
      <div style={{ width: "100%", height: "100%", borderRadius: 28, backgroundColor: C.rail, border: `2px solid ${C.line}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, boxShadow: `0 50px 100px -40px black` }}>
        <span style={{ fontFamily: FONT.display, fontSize: 220, fontWeight: 800, color: C.line, lineHeight: 1 }}>?</span>
        <span style={{ fontFamily: FONT.mono, fontSize: 28, color: C.inkFaint }}>LLM + tools</span>
      </div>
    </div>
  );
}

function OpenedSteps() {
  return (
    <div style={{ position: "absolute", left: 1180, top: 230, display: "flex", flexDirection: "column", gap: 14 }}>
      {STEPS.map(([label, tone], i) => (
        <Reveal key={`${label}-${i}`} at={OPEN_AT + 14 + i * 6} distance={16}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <Hex size={52} fill={tint(C[tone], 18)} stroke={C[tone]} strokeWidth={2.5} />
            <span style={{ fontFamily: FONT.mono, fontSize: 22, color: C.inkFaint, width: 40 }}>#{i + 1}</span>
            <span style={{ fontFamily: FONT.ui, fontSize: 32, fontWeight: 600, color: C[tone] }}>{label}</span>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

/** O problema: sem harness, o agente é uma caixa-preta; com harness, cada passo é um registro. */
export function ProblemScene() {
  const frame = useCurrentFrame();
  const solved = frame >= OPEN_AT;
  return (
    <AbsoluteFill>
      <Backdrop />
      <ChapterRail current="Problema" />
      <div style={{ position: "absolute", left: 120, top: 220, width: 900, display: "flex", flexDirection: "column", gap: 34 }}>
        <Reveal at={0}>
          <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 84, lineHeight: 1.02, letterSpacing: "-0.03em", color: C.ink }}>
            {solved ? "A Colmeia abre a caixa." : "Agente sem harness é caixa-preta."}
          </h1>
        </Reveal>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 20, opacity: solved ? 0.35 : 1 }}>
          {QUESTIONS.map((q, i) => (
            <Reveal key={q} at={24 + i * 22}>
              <li style={{ fontFamily: FONT.ui, fontSize: 40, color: C.inkMuted, display: "flex", gap: 18, alignItems: "center" }}>
                <Hex size={30} stroke={C.ember} strokeWidth={2.5} />
                {q}
              </li>
            </Reveal>
          ))}
        </ul>
        {solved ? (
          <Reveal at={OPEN_AT + 10}>
            <p style={{ margin: 0, fontFamily: FONT.ui, fontSize: 40, lineHeight: 1.3, color: C.ink }}>
              Cada passo vira um <b style={{ color: C.honey }}>step</b> no ledger, com limites, guardrails e aprovação humana, visível <b style={{ color: C.honey }}>ao vivo</b> no painel.
            </p>
          </Reveal>
        ) : null}
      </div>
      <BlackBox />
      {solved ? <OpenedSteps /> : null}
    </AbsoluteFill>
  );
}
