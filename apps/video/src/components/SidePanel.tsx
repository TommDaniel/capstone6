import { Easing, interpolate, useCurrentFrame } from "remotion";
import { C, FONT, tint, type Tone } from "../theme";
import { Hex } from "./Hex";

export interface CaptionAt {
  t: number;
  text: string;
}

interface SidePanelProps {
  kicker: string;
  tone: Tone;
  title: string;
  why: string;
  captions: CaptionAt[];
  sourceT: number;
}

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;

function activeIndex(captions: CaptionAt[], t: number) {
  let index = 0;
  captions.forEach((c, i) => {
    if (t >= c.t) index = i;
  });
  return index;
}

function Caption({ text, state }: { text: string; state: "done" | "active" | "next" }) {
  const color = state === "active" ? C.ink : C.inkFaint;
  return (
    <li style={{ display: "flex", gap: 14, alignItems: "flex-start", opacity: state === "next" ? 0 : 1 }}>
      <Hex size={26} fill={state === "active" ? C.honey : tint(C.honey, 25)} style={{ flexShrink: 0, marginTop: 4 }} />
      <span style={{ fontFamily: FONT.ui, fontSize: 27, lineHeight: 1.32, color, fontWeight: state === "active" ? 600 : 400 }}>{text}</span>
    </li>
  );
}

/** Coluna de texto: capítulo, título, o PORQUÊ da funcionalidade e as legendas passo a passo. */
export function SidePanel({ kicker, tone, title, why, captions, sourceT }: SidePanelProps) {
  const frame = useCurrentFrame();
  const current = activeIndex(captions, sourceT);
  const color = C[tone];
  return (
    <div style={{ position: "absolute", left: 72, top: 168, width: 452, display: "flex", flexDirection: "column", gap: 22, opacity: interpolate(frame, [0, 14], [0, 1], clamp) }}>
      <span style={{ alignSelf: "flex-start", padding: "6px 14px", borderRadius: 99, fontFamily: FONT.mono, fontSize: 20, color, backgroundColor: tint(color, 14), border: `1px solid ${tint(color, 32)}` }}>
        {kicker}
      </span>
      <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 56, lineHeight: 1.04, letterSpacing: "-0.025em", color: C.ink }}>{title}</h1>
      <p style={{ margin: 0, fontFamily: FONT.ui, fontSize: 25, lineHeight: 1.36, color: C.inkMuted, borderLeft: `3px solid ${tint(color, 60)}`, paddingLeft: 16 }}>{why}</p>
      <ol style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 18 }}>
        {captions.map((c, i) => (
          <Caption key={c.text} text={c.text} state={i < current ? "done" : i === current ? "active" : "next"} />
        ))}
      </ol>
    </div>
  );
}
