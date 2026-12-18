import type { CSSProperties, ReactNode } from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";

interface RevealProps {
  at: number;
  children: ReactNode;
  style?: CSSProperties;
  distance?: number;
}

/** Entra com fade + leve subida a partir do frame `at` (relativo à cena). */
export function Reveal({ at, children, style, distance = 24 }: RevealProps) {
  const frame = useCurrentFrame();
  const opts = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;
  return (
    <div
      style={{
        ...style,
        opacity: interpolate(frame, [at, at + 18], [0, 1], opts),
        translate: interpolate(frame, [at, at + 24], [`0px ${distance}px`, "0px 0px"], opts),
      }}
    >
      {children}
    </div>
  );
}
