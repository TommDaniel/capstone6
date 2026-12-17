/** Tokeniza JSON já formatado em chaves, strings, números e literais para colorir. */
const TOKEN = /("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g;

const TOKEN_CLASS = ["text-borage", "text-sage", "text-honey", "text-lavender"] as const;

export interface JsonToken {
  text: string;
  className?: string;
}

export function tokenizeJson(source: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let last = 0;
  for (const match of source.matchAll(TOKEN)) {
    const index = match.index;
    if (index > last) tokens.push({ text: source.slice(last, index) });
    const group = match.slice(1).findIndex((value) => value !== undefined);
    tokens.push({ text: match[0], className: TOKEN_CLASS[group] });
    last = index + match[0].length;
  }
  if (last < source.length) tokens.push({ text: source.slice(last) });
  return tokens;
}
