import { useId, useMemo, useState, type KeyboardEvent } from "react";
import type { ModelInfo } from "@colmeia/contracts";
import { Check, ChevronsUpDown, Sparkles } from "lucide-react";
import { cn } from "@/ui/cn";
import { JEV_ROUTER_ID, filterModels, sortModels } from "../../form";
import { formatContext, formatPricePair, modelLabel } from "../../modelFormat";

const MAX_VISIBLE = 60;

export interface ModelComboboxProps {
  id: string;
  value: string;
  models: ModelInfo[];
  onChange: (id: string, model: ModelInfo | undefined) => void;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}

/**
 * Combobox pesquisável de modelos (padrão ARIA 1.2 "combobox + listbox"): digita para filtrar,
 * setas navegam, Enter escolhe, Esc fecha. "Automático (JEV Router)" fica sempre no topo.
 * Se o catálogo não carregar, Enter aceita o id digitado (o painel não trava sem o OpenRouter).
 */
export function ModelCombobox({ id, value, models, onChange, invalid = false, describedBy, disabled }: ModelComboboxProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const sorted = useMemo(() => sortModels(models), [models]);
  const results = useMemo(() => filterModels(sorted, query), [sorted, query]);
  const visible = results.slice(0, MAX_VISIBLE);
  const selected = models.find((model) => model.id === value);

  function choose(model: ModelInfo | undefined, fallbackId?: string) {
    const nextId = model?.id ?? fallbackId;
    if (nextId) onChange(nextId, model);
    setOpen(false);
    setQuery("");
  }

  /** Fechar sem escolher descarta a busca: ao reabrir, a lista volta completa. */
  function close() {
    setOpen(false);
    setQuery("");
  }

  function openList() {
    setOpen(true);
    setActive(Math.max(0, visible.findIndex((model) => model.id === value)));
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    const handlers: Record<string, () => void> = {
      ArrowDown: () => (open ? setActive((index) => Math.min(index + 1, visible.length - 1)) : openList()),
      ArrowUp: () => setActive((index) => Math.max(index - 1, 0)),
      Enter: () => choose(open ? visible[active] : undefined, query.trim() || undefined),
      Escape: close,
    };
    const handler = handlers[event.key];
    if (!handler || (event.key === "Enter" && !open && query === "")) return;
    event.preventDefault();
    handler();
  }

  return (
    <div className="relative">
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && visible[active] ? `${listId}-${active}` : undefined}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          value={open ? query : modelLabel(selected, value)}
          placeholder={open ? "Buscar por nome ou id (ex.: gpt, gemini, deepseek)" : undefined}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={openList}
          onClick={openList}
          onBlur={close}
          onKeyDown={handleKey}
          className="field-control pr-9 font-mono"
        />
        <ChevronsUpDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-faint" />
      </div>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Modelos"
          className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-80 overflow-y-auto rounded-md border border-line bg-surface p-1 shadow-float"
        >
          {visible.length === 0 ? (
            <li role="presentation" className="px-3 py-3 text-sm text-ink-faint">
              {models.length === 0 ? "Catálogo indisponível: digite o id do modelo e tecle Enter." : "Nenhum modelo com esse nome."}
            </li>
          ) : (
            visible.map((model, index) => (
              <ModelOption
                key={model.id}
                id={`${listId}-${index}`}
                model={model}
                active={index === active}
                selected={model.id === value}
                onHover={() => setActive(index)}
                onPick={() => choose(model)}
              />
            ))
          )}
          {results.length > MAX_VISIBLE ? (
            <li role="presentation" className="px-3 py-2 text-xs text-ink-faint">
              Mostrando {MAX_VISIBLE} de {results.length}. Refine a busca.
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

interface ModelOptionProps {
  id: string;
  model: ModelInfo;
  active: boolean;
  selected: boolean;
  onHover: () => void;
  onPick: () => void;
}

function ModelOption({ id, model, active, selected, onHover, onPick }: ModelOptionProps) {
  const auto = model.id === JEV_ROUTER_ID;
  return (
    <li
      id={id}
      role="option"
      aria-selected={selected}
      onMouseEnter={onHover}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
      className={cn(
        "flex cursor-pointer items-start gap-2.5 rounded-sm px-2.5 py-2",
        active && "bg-surface-2",
        auto && "mb-1 border border-honey/35 bg-honey/8",
      )}
    >
      <span className="mt-0.5 grid size-4 shrink-0 place-items-center">
        {selected ? <Check aria-hidden="true" className="size-4 text-honey" strokeWidth={2.25} /> : null}
        {!selected && auto ? <Sparkles aria-hidden="true" className="size-3.5 text-honey" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm", auto ? "font-semibold text-honey" : "text-ink")}>
          {auto ? "Automático (JEV Router)" : model.name}
        </span>
        <span className="block truncate font-mono text-2xs text-ink-faint">
          {auto ? "o JEV escolhe modelo e effort por pedido" : model.id}
        </span>
      </span>
      <span className="shrink-0 text-right font-mono text-2xs leading-4 text-ink-muted tabular-nums">
        <span className="block">{formatPricePair(model)}</span>
        <span className="block text-ink-faint">{formatContext(model.context_length)} ctx</span>
      </span>
    </li>
  );
}
