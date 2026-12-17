import { useId, type ReactNode } from "react";
import { CircleExclamationPoint } from "lucide-react";
import { cn } from "./cn";

/** Mensagem de erro de campo (validação local ou 422 da API). Ícone + texto: nunca só cor. */
export function FieldError({ id, messages }: { id?: string; messages?: string[] }) {
  if (!messages || messages.length === 0) return null;
  return (
    <p id={id} className="flex items-start gap-1.5 text-xs text-ember">
      <CircleExclamationPoint aria-hidden="true" className="mt-px size-3.5 shrink-0" strokeWidth={2} />
      {messages.join(" ")}
    </p>
  );
}

export interface FieldControlProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  errors?: string[];
  /** Selo ao lado do rótulo (ex.: "controlado pelo código"). */
  badge?: ReactNode;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * Rótulo + controle + dica + erro, com os `id`/`aria-*` ligados. O controle vem por render prop
 * para servir a input, textarea, select ou um controle próprio sem o Field saber qual é.
 */
export function Field({ label, hint, errors, badge, className, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-dica`;
  const errorId = `${id}-erro`;
  const invalid = Boolean(errors?.length);
  const describedBy = [hint ? hintId : null, invalid ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-xs font-medium text-ink-muted">
          {label}
        </label>
        {badge}
      </div>
      {children({ id, "aria-invalid": invalid, "aria-describedby": describedBy })}
      {hint ? (
        <p id={hintId} className="text-xs text-ink-faint">
          {hint}
        </p>
      ) : null}
      <FieldError id={errorId} messages={errors} />
    </div>
  );
}
