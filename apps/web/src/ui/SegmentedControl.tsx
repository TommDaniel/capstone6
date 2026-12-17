import { useId } from "react";
import { cn } from "./cn";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  note?: string;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Escolha única entre poucas opções (modo, effort). São radios nativos com cara de botões:
 * setas do teclado trocam a opção, e o leitor de tela anuncia "1 de 2".
 */
export function SegmentedControl<T extends string>({ legend, name, value, options, onChange, disabled, className }: SegmentedControlProps<T>) {
  const groupId = useId();
  return (
    <fieldset className={cn("flex min-w-0 flex-col gap-1.5", className)} disabled={disabled}>
      <legend className="mb-1.5 text-xs font-medium text-ink-muted">{legend}</legend>
      <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-md border border-line bg-canvas p-1">
        {options.map((option) => {
          const id = `${groupId}-${option.value}`;
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              htmlFor={id}
              className={cn(
                "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-sm transition-colors duration-(--duration-fast)",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-honey",
                checked ? "bg-surface-2 font-semibold text-ink shadow-[inset_0_0_0_1px_var(--c-line)]" : "text-ink-muted hover:text-ink",
                (option.disabled || disabled) && "cursor-not-allowed opacity-45",
              )}
            >
              <input
                id={id}
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {checked ? <span aria-hidden="true" className="size-1.5 rounded-full bg-honey" /> : null}
              {option.label}
              {option.note ? <span className="text-2xs font-normal text-ink-faint">{option.note}</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
