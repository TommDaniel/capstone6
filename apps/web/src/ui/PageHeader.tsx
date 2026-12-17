import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}

/** Cabeçalho de página: título display (h1), descrição curta e ações à direita. */
export function PageHeader({ title, description, meta, actions, back }: PageHeaderProps) {
  return (
    <header className="mb-8 flex flex-col gap-5 sm:mb-10 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {back ? <div className="mb-4">{back}</div> : null}
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink sm:text-display">{title}</h1>
          {meta}
        </div>
        {description ? <div className="mt-2 max-w-[68ch] text-base text-pretty text-ink-muted">{description}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}
