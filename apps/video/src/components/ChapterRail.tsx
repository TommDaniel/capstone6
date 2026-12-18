import { C, FONT } from "../theme";
import { Hex } from "./Hex";

export const CHAPTERS = [
  "Problema",
  "Arquitetura",
  "Agentes",
  "Loop",
  "Aprovação",
  "Multi-agente",
  "Guardrail",
  "Limite",
  "RAG",
  "Memória",
  "Qualidade",
  "Rodar",
] as const;

export type Chapter = (typeof CHAPTERS)[number];

interface ChapterRailProps {
  current: string;
  /** Capítulos do vídeo (padrão: os do tutorial). */
  chapters?: readonly string[];
  /** Rótulo ao lado da marca (padrão: "tutorial"). */
  label?: string;
}

/** Trilho de capítulos no topo: cada capítulo é uma célula; as já vistas ficam preenchidas de mel. */
export function ChapterRail({ current, chapters = CHAPTERS, label = "tutorial" }: ChapterRailProps) {
  const index = chapters.indexOf(current);
  return (
    <div style={{ position: "absolute", top: 44, left: 72, right: 56, display: "flex", alignItems: "center", gap: 18 }}>
      <Hex size={34} fill={C.honey} />
      <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 30, color: C.ink, letterSpacing: "-0.02em" }}>Colmeia</span>
      <span style={{ fontFamily: FONT.mono, fontSize: 20, color: C.inkFaint, marginLeft: 6 }}>{label}</span>
      <div style={{ flex: 1 }} />
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {chapters.map((name, i) => (
          <Hex key={name} size={22} fill={i <= index ? C.honey : "none"} stroke={i <= index ? C.honey : C.line} strokeWidth={1.5} />
        ))}
      </div>
      <span style={{ fontFamily: FONT.mono, fontSize: 20, color: C.honey, minWidth: 200 }}>
        {String(index + 1).padStart(2, "0")} · {current}
      </span>
    </div>
  );
}
