/** Formatação de valores exibidos (pt-BR). Funções puras, testadas em format.test.ts. */

const numberFmt = new Intl.NumberFormat("pt-BR");
const compactFmt = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" });
const relativeFmt = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });

export function formatNumber(value: number): string {
  return numberFmt.format(value);
}

export function formatTokens(value: number): string {
  return value >= 10_000 ? compactFmt.format(value) : numberFmt.format(value);
}

/** Custo em dólar: runs baratos custam frações de centavo, então mostramos até 4 casas. */
export function formatCost(usd: number): string {
  if (usd === 0) return "US$ 0";
  if (usd < 0.0001) return "< US$ 0,0001";
  const digits = usd < 1 ? 4 : 2;
  return `US$ ${usd.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: digits })}`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} min ${Math.round(seconds % 60)} s`;
}

export function runDurationMs(startedAt: string | null, finishedAt: string | null): number | null {
  if (!startedAt || !finishedAt) return null;
  return new Date(finishedAt).getTime() - new Date(startedAt).getTime();
}

export function formatDateTime(iso: string): string {
  return dateTimeFmt.format(new Date(iso));
}

const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 30],
  ["month", 12],
  ["year", Number.POSITIVE_INFINITY],
];

export function formatRelative(iso: string, now: Date = new Date()): string {
  let delta = (new Date(iso).getTime() - now.getTime()) / 1000;
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(delta) < size) return relativeFmt.format(Math.round(delta), unit);
    delta /= size;
  }
  return formatDateTime(iso);
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** "openai/gpt-4o-mini" → { provider: "openai", name: "gpt-4o-mini" } para exibir o modelo em duas partes. */
export function splitModelId(id: string): { provider: string; name: string } {
  const slash = id.indexOf("/");
  if (slash === -1) return { provider: "", name: id };
  return { provider: id.slice(0, slash), name: id.slice(slash + 1) };
}
