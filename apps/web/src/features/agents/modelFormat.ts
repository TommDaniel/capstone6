import type { ModelInfo } from "@colmeia/contracts";
import { formatNumber } from "@/lib/format";
import { JEV_ROUTER_ID } from "./form";

/** "US$ 0,11 / 0,34": preço por 1M tokens de entrada / saída. */
export function formatPricePair(model: ModelInfo): string {
  const fmt = (value: number) => value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  return `US$ ${fmt(model.price_in_per_m)} / ${fmt(model.price_out_per_m)}`;
}

export function formatContext(tokens: number): string {
  return tokens >= 1000 ? `${formatNumber(Math.round(tokens / 1000))}k` : formatNumber(tokens);
}

export function modelLabel(model: ModelInfo | undefined, id: string): string {
  if (id === JEV_ROUTER_ID) return "Automático (JEV Router)";
  return model?.id ?? id;
}
