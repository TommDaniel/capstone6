import { AbsoluteFill, useCurrentFrame } from "remotion";
import { C, tint } from "../theme";
import { hexPoints } from "./Hex";

const R = 46;
const W = Math.sqrt(3) * R;

/** Fundo própolis com favo bem sutil que desliza devagar e um brilho de mel no canto. */
export function Backdrop({ glow = "18% 12%" }: { glow?: string }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: C.canvas }}>
      <AbsoluteFill style={{ background: `radial-gradient(1100px 700px at ${glow}, ${tint(C.honey, 9)}, transparent 70%)` }} />
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, opacity: 0.07 }} aria-hidden>
        <defs>
          <pattern id="favo" width={W} height={R * 3} patternUnits="userSpaceOnUse" patternTransform={`translate(${frame * 0.25} ${frame * 0.12})`}>
            <polygon points={hexPoints(W / 2, R, R - 1)} fill="none" stroke={C.wax} strokeWidth={1.5} />
            <polygon points={hexPoints(0, R * 2.5, R - 1)} fill="none" stroke={C.wax} strokeWidth={1.5} />
            <polygon points={hexPoints(W, R * 2.5, R - 1)} fill="none" stroke={C.wax} strokeWidth={1.5} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#favo)" />
      </svg>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, transparent 55%, ${C.rail} 100%)` }} />
    </AbsoluteFill>
  );
}
