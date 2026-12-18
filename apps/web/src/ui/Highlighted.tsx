import { useMemo } from "react";
import { highlight } from "@/lib/highlight";

/** Texto com os termos da consulta marcados (`<mark>`: leitores de tela anunciam o destaque). */
export function Highlighted({ text, query }: { text: string; query: string }) {
  const parts = useMemo(() => highlight(text, query), [text, query]);
  return (
    <>
      {parts.map((part, index) =>
        part.match ? (
          <mark key={index} className="rounded-[3px] bg-honey-fill/30 px-0.5 text-ink [box-decoration-break:clone]">
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
