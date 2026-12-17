import { useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { cn } from "./cn";

interface TagInputProps {
  id: string;
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}

/**
 * Lista de textos curtos como etiquetas (ordem/ignorar provedores). Enter ou vírgula adiciona,
 * Backspace no campo vazio remove a última, cada etiqueta tem botão "Remover X".
 */
export function TagInput({ id, label, values, onChange, placeholder, invalid = false, describedBy, className }: TagInputProps) {
  const [draft, setDraft] = useState("");

  function commit() {
    const value = draft.trim().replace(/,$/, "");
    setDraft("");
    if (value !== "" && !values.includes(value)) onChange([...values, value]);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit();
      return;
    }
    if (event.key === "Backspace" && draft === "" && values.length > 0) onChange(values.slice(0, -1));
  }

  return (
    <div className={cn("field-control flex h-auto flex-wrap items-center gap-1.5 px-1.5 py-1.5 focus-within:border-honey focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-honey", invalid && "border-ember", className)}>
      {values.length > 0 ? (
        <ul aria-label={label} className="contents">
          {values.map((value, index) => (
            <li key={value} className="inline-flex h-7 items-center gap-1 rounded-sm border border-line bg-surface-2 pr-1 pl-2 font-mono text-xs text-ink">
              <span className="text-ink-faint">{index + 1}.</span>
              {value}
              <button
                type="button"
                onClick={() => onChange(values.filter((item) => item !== value))}
                aria-label={`Remover ${value}`}
                className="grid size-5 place-items-center rounded-sm text-ink-faint hover:bg-surface hover:text-ink"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        id={id}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKey}
        onBlur={commit}
        placeholder={values.length === 0 ? placeholder : "adicionar…"}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="h-7 min-w-[8ch] flex-1 bg-transparent px-1.5 text-sm text-ink outline-none placeholder:text-ink-faint"
      />
    </div>
  );
}
