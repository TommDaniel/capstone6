import { formatNumber } from "@/lib/format";

export const MEMORY_MIN = 5;
export const MEMORY_MAX = 1000;

/** Mesmas regras da API (`MemoryInput.content`: 5..1000 caracteres). */
export function validateMemory(content: string): string | null {
  const length = content.trim().length;
  if (length < MEMORY_MIN) return `Escreva o fato com pelo menos ${MEMORY_MIN} caracteres.`;
  if (length > MEMORY_MAX) return `Use até ${formatNumber(MEMORY_MAX)} caracteres.`;
  return null;
}
