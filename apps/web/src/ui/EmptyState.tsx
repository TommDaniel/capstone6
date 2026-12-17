import type { ReactNode } from "react";
import { HoneycombField } from "./HoneycombField";
import { cn } from "./cn";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
  headingLevel?: "h2" | "h3";
}

/** Estado vazio que ensina o próximo passo, com o favo ao fundo (DESIGN.md §6). */
export function EmptyState({ icon, title, children, action, className, headingLevel = "h2" }: EmptyStateProps) {
  const Heading = headingLevel;
  return (
    <div className={cn("relative isolate overflow-hidden rounded-lg border border-line bg-surface px-6 py-14 sm:py-20", className)}>
      <HoneycombField className="absolute inset-0 -z-10 h-full w-full opacity-70 [mask-image:radial-gradient(ellipse_at_center,transparent_22%,black_85%)]" />
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <div className="mb-5 grid size-14 place-items-center rounded-lg border border-honey/35 bg-canvas text-honey">{icon}</div>
        <Heading className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">{title}</Heading>
        <div className="mt-2 text-sm text-pretty text-ink-muted">{children}</div>
        {action ? <div className="mt-6">{action}</div> : null}
      </div>
    </div>
  );
}
