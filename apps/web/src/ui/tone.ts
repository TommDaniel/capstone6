/**
 * Tons semânticos da paleta de forrageio (DESIGN.md §2). Mapas com classes completas porque o
 * Tailwind só gera classes que aparecem literalmente no código.
 */
export type Tone = "honey" | "lavender" | "sage" | "borage" | "wax" | "marigold" | "ember" | "faint";

export const TONE_TEXT: Record<Tone, string> = {
  honey: "text-honey",
  lavender: "text-lavender",
  sage: "text-sage",
  borage: "text-borage",
  wax: "text-wax",
  marigold: "text-marigold",
  ember: "text-ember",
  faint: "text-ink-faint",
};

/** Fundo e borda tingidos (14% / 32%) + texto na própria cor, para badges e chips. */
export const TONE_CHIP: Record<Tone, string> = {
  honey: "text-honey bg-honey/14 border-honey/32",
  lavender: "text-lavender bg-lavender/14 border-lavender/32",
  sage: "text-sage bg-sage/14 border-sage/32",
  borage: "text-borage bg-borage/14 border-borage/32",
  wax: "text-wax bg-wax/12 border-wax/28",
  marigold: "text-marigold bg-marigold/14 border-marigold/32",
  ember: "text-ember bg-ember/14 border-ember/32",
  faint: "text-ink-faint bg-ink-faint/10 border-ink-faint/25",
};
