import { AbsoluteFill } from "remotion";
import { TitleScene } from "./scenes/TitleScene";
import { C, FONT, tint } from "./theme";

/** Capa para o README: a abertura + selo de "assistir" (o link leva ao MP4). Exportada no frame 110, já assentada. */
export function Poster() {
  return (
    <AbsoluteFill>
      <TitleScene />
      <div style={{ position: "absolute", left: "50%", bottom: 110, translate: "-50% 0", display: "flex", alignItems: "center", gap: 18, padding: "16px 34px 16px 22px", borderRadius: 99, backgroundColor: tint(C.honey, 16), border: `2px solid ${tint(C.honey, 50)}` }}>
        <svg width={44} height={44} viewBox="0 0 44 44" aria-hidden>
          <circle cx={22} cy={22} r={21} fill={C.honey} />
          <path d="M17 13 L32 22 L17 31 Z" fill={C.onHoney} />
        </svg>
        <span style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: 34, color: C.ink }}>Assistir ao tutorial</span>
      </div>
    </AbsoluteFill>
  );
}
