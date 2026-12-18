import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop } from "../components/Backdrop";
import { Hex } from "../components/Hex";
import { Reveal } from "../components/Reveal";
import { C, FONT } from "../theme";

/** Abertura: marca e promessa do produto. */
export function TitleScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <Backdrop glow="50% 40%" />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 28 }}>
        <div style={{ scale: String(pop), rotate: `${interpolate(frame, [0, 40], [-30, 0], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) })}deg` }}>
          <Hex size={150} fill={C.honey} stroke={C.honey} />
        </div>
        <Reveal at={8}>
          <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 800, fontSize: 168, letterSpacing: "-0.035em", color: C.ink, lineHeight: 1 }}>Colmeia</h1>
        </Reveal>
        <Reveal at={20}>
          <p style={{ margin: 0, fontFamily: FONT.ui, fontSize: 46, color: C.inkMuted }}>Plataforma de agentes de IA com harness explícito</p>
        </Reveal>
        <Reveal at={34}>
          <p style={{ margin: "12px 0 0", fontFamily: FONT.mono, fontSize: 26, color: C.honey }}>tutorial · ~3 min · capturas reais do painel</p>
        </Reveal>
      </div>
    </AbsoluteFill>
  );
}
