/**
 * Filtro de URL para texto vindo do modelo (não confiável).
 *
 * O que: devolve a URL só se ela for absoluta e `http:`/`https:`; qualquer outra coisa vira `""`.
 * Por quê: lista de permissão (e não de bloqueio) fecha `javascript:`, `data:`, `vbscript:`, `file:`,
 * variações com maiúsculas/espaços/entidades e caminhos relativos que apontariam para dentro do painel.
 * Como: o `URL` do navegador normaliza o esquema (remove espaços/controle, caixa baixa) antes da checagem.
 */
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

export function safeUrl(url: string | null | undefined): string {
  if (!url) return "";
  try {
    const parsed = new URL(url.trim());
    return ALLOWED_PROTOCOLS.has(parsed.protocol) ? parsed.href : "";
  } catch {
    return "";
  }
}
