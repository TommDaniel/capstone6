import type { ReactNode } from "react";
import { cn } from "@/ui/cn";
import { Markdown } from "@/ui/Markdown";

/** Linha de metadados de um step: pares termo/valor curtos, quebrando linha no mobile. */
export function MetaList({ children, label, className }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <dl aria-label={label} className={cn("mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs", className)}>
      {children}
    </dl>
  );
}

/** Par termo/valor. `hideTerm`: o valor já se explica (ex.: selo "passou"), o termo fica só para leitor de tela. */
export function Meta({ term, children, mono = false, hideTerm = false }: { term: string; children: ReactNode; mono?: boolean; hideTerm?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <dt className={hideTerm ? "sr-only" : "text-ink-faint"}>{term}</dt>
      <dd className={cn("min-w-0 truncate text-ink-muted", mono && "font-mono tabular-nums")}>{children}</dd>
    </div>
  );
}

/** Texto livre do step (pedido, resposta, tarefa delegada): citação com fio à esquerda. */
export function Quote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <blockquote className={cn("mt-2 max-w-[72ch] border-l-2 border-line pl-3 text-sm leading-relaxed whitespace-pre-wrap text-ink", className)}>
      {children}
    </blockquote>
  );
}

/** Texto escrito pelo modelo (resposta, conteúdo do LLM, tarefa delegada): mesma citação, com markdown seguro. */
export function MarkdownQuote({ children, className }: { children: string; className?: string }) {
  return (
    <blockquote className={cn("mt-2 max-w-[72ch] border-l-2 border-line pl-3 text-sm leading-relaxed text-ink", className)}>
      <Markdown variant="compact">{children}</Markdown>
    </blockquote>
  );
}

/** Chamada de função em mono (`calculator(expression: 1+1)`). */
export function CodeLine({ children, className }: { children: ReactNode; className?: string }) {
  return (
    // tabIndex: a linha rola na horizontal; sem foco, quem usa teclado não lê o fim (WCAG 2.1.1)...
    <code tabIndex={0} className={cn("block max-w-full overflow-x-auto rounded-sm border border-line-soft bg-canvas px-2.5 py-1.5 font-mono text-xs whitespace-pre text-ink", className)}>
      {children}
    </code>
  );
}
