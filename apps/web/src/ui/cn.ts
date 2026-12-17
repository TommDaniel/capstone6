/** Junta classes condicionais. Pequeno o bastante para não justificar dependência (clsx). */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
