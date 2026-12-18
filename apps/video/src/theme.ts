/**
 * Identidade visual "favo" do painel (apps/web/DESIGN.md · src/styles/tokens.css, tema escuro).
 * Por quê copiar os valores em vez de importar o CSS do web: o Remotion renderiza estilos inline em
 * cada frame; um objeto TS tipado evita depender do Tailwind dentro do vídeo. Os valores são os
 * MESMOS tokens OKLCH, então o vídeo e o app têm a mesma cor.
 */
export const C = {
  canvas: "oklch(0.165 0.012 65)",
  rail: "oklch(0.135 0.011 60)",
  surface: "oklch(0.205 0.014 65)",
  surface2: "oklch(0.245 0.016 68)",
  line: "oklch(0.315 0.018 70)",
  lineSoft: "oklch(0.265 0.015 68)",
  ink: "oklch(0.95 0.012 85)",
  inkMuted: "oklch(0.77 0.02 80)",
  inkFaint: "oklch(0.64 0.02 75)",
  honey: "oklch(0.8 0.145 75)",
  onHoney: "oklch(0.2 0.03 60)",
  lavender: "oklch(0.78 0.1 300)",
  sage: "oklch(0.79 0.1 150)",
  borage: "oklch(0.78 0.1 235)",
  wax: "oklch(0.86 0.03 85)",
  marigold: "oklch(0.79 0.14 55)",
  ember: "oklch(0.72 0.16 30)",
} as const;

export type Tone = "honey" | "lavender" | "sage" | "borage" | "wax" | "marigold" | "ember";

export const FONT = {
  display: "'Bricolage Grotesque', sans-serif",
  ui: "'Hanken Grotesk', sans-serif",
  mono: "'JetBrains Mono', monospace",
} as const;

/** Badge do design system: fundo 14% + borda 32% da cor do papel. */
export const tint = (color: string, pct: number) => `color-mix(in oklch, ${color} ${pct}%, transparent)`;

export const VIDEO = { width: 1920, height: 1080, fps: 30 } as const;
