/**
 * Ajustes no texto do modelo ANTES do parse de markdown.
 *
 * O que: `escapeMathAsterisks` escapa `*` de contas (`(12*7)+3`, `2**8`) para não virarem itálico/negrito.
 * Por quê: pelo CommonMark, `(12*7)+3 ... (12*7)` abre e fecha ênfase; o modelo responde contas com
 * frequência e a resposta aparecia sem os asteriscos e em itálico (pego no E2E do `#calc`).
 * Como: um `*`/`**` com dígito ou parêntese dos DOIS lados é operador, não ênfase (ênfase real encosta
 * em palavra de um lado e em espaço/pontuação do outro). Trechos de código (``` e `...`) ficam intactos,
 * senão a barra invertida apareceria dentro do código.
 */
const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/;
const MATH_STAR = /(?<=[\d)])\*{1,2}(?=[\d(])/g;

export function escapeMathAsterisks(text: string): string {
  return text
    .split(CODE)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(MATH_STAR, (stars) => stars.replace(/\*/g, "\\*"))))
    .join("");
}
