/**
 * Destaque dos termos da consulta num trecho (laboratório de busca e step `retrieval`).
 * Por quê sem regex direto: a busca é semântica e o usuário digita "configuracao" esperando ver
 * "configuração" marcado. Comparamos numa versão "dobrada" (minúscula, sem acento) que tem o
 * MESMO comprimento do texto original, então os índices valem para os dois.
 */
export interface HighlightPart {
  text: string;
  match: boolean;
}

const MIN_TERM = 3;

function foldChar(char: string): string {
  const folded = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return folded.length === 1 ? folded : char.toLowerCase().slice(0, 1) || char;
}

/** Minúsculas e sem acento, preservando o comprimento (1 caractere → 1 caractere). */
export function fold(text: string): string {
  return text.split("").map(foldChar).join("");
}

/** Palavras da consulta que valem destacar (≥ 3 letras, sem repetição), maiores primeiro. */
export function queryTerms(query: string): string[] {
  const words = fold(query).split(/[^\p{L}\p{N}_-]+/u).filter((word) => word.length >= MIN_TERM);
  return [...new Set(words)].sort((a, b) => b.length - a.length);
}

function markRanges(haystack: string, terms: string[]): boolean[] {
  const marked: boolean[] = Array.from({ length: haystack.length }, () => false);
  for (const term of terms) {
    let from = haystack.indexOf(term);
    while (from !== -1) {
      marked.fill(true, from, from + term.length);
      from = haystack.indexOf(term, from + term.length);
    }
  }
  return marked;
}

/** Quebra `text` em partes marcadas/não marcadas. Sem termos válidos, devolve o texto inteiro. */
export function highlight(text: string, query: string): HighlightPart[] {
  const terms = queryTerms(query);
  if (terms.length === 0 || text.length === 0) return [{ text, match: false }];
  const chars = text.split(""); // unidades UTF-16, como o indexOf
  const marked = markRanges(fold(text), terms);
  const parts: HighlightPart[] = [];
  chars.forEach((char, index) => {
    const match = marked[index] ?? false;
    const last = parts.at(-1);
    if (last && last.match === match) last.text += char;
    else parts.push({ text: char, match });
  });
  return parts;
}
