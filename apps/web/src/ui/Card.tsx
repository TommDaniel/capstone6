import type { HTMLAttributes } from "react";
import { cn } from "./cn";

/** Painel de cera: elevação só por borda (DESIGN.md §4). */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-line bg-surface", className)} {...rest} />;
}

interface SectionCardProps extends HTMLAttributes<HTMLElement> {
  heading: string;
  aside?: React.ReactNode;
}

/** Seção com título (h2) dentro de um painel: usada nas páginas de detalhe. */
export function SectionCard({ heading, aside, className, children, ...rest }: SectionCardProps) {
  const id = `sec-${heading.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={cn("rounded-lg border border-line bg-surface", className)} {...rest}>
      <header className="flex items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5">
        <h2 id={id} className="text-sm font-semibold tracking-wide text-ink">
          {heading}
        </h2>
        {aside}
      </header>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}
