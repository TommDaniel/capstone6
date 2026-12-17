import { useId, type ReactNode } from "react";
import { Lock } from "lucide-react";

/** Bloco do formulário: título, uma frase do porquê e os campos. */
export function FormSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-x-10 gap-y-4 border-t border-line-soft py-8 first:border-t-0 first:pt-0 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div>
        <h2 id={id} className="font-display text-lg font-semibold tracking-[-0.015em] text-ink">
          {title}
        </h2>
        {description ? <p className="mt-1 text-sm text-pretty text-ink-faint">{description}</p> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </section>
  );
}

/** Selo dos campos que, num agente semente, vêm do código (somente leitura). */
export function LockedBadge() {
  return (
    <span title="Agente semente: este campo é versionado no código" className="inline-flex items-center gap-1 rounded-full border border-lavender/32 bg-lavender/12 px-2 text-2xs font-medium text-lavender">
      <Lock aria-hidden="true" className="size-3" strokeWidth={2} />
      no código
    </span>
  );
}

/** Contador de caracteres que só chama atenção perto do limite. */
export function CharCount({ value, max }: { value: string; max: number }) {
  const near = value.length > max * 0.9;
  return (
    <span className={near ? "font-mono text-marigold tabular-nums" : "font-mono tabular-nums"}>
      {value.length.toLocaleString("pt-BR")}/{max.toLocaleString("pt-BR")}
    </span>
  );
}
