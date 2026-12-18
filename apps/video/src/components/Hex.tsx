import type { CSSProperties } from "react";

/** Vértices de um hexágono "em pé" (pointy-top) de raio r centrado em (cx, cy). */
export function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
}

interface HexProps {
  size: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  style?: CSSProperties;
}

/** Célula de favo: no vídeo, como no app, o hexágono sempre carrega um dado (passo, capítulo, métrica). */
export function Hex({ size, fill = "none", stroke = "none", strokeWidth = 2, style }: HexProps) {
  const r = size / 2 - strokeWidth;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={style} aria-hidden>
      <polygon points={hexPoints(size / 2, size / 2, r)} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  );
}
