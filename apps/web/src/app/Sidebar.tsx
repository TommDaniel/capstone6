import { NavLink } from "react-router";
import { cn } from "@/ui/cn";
import { BrandMark } from "./BrandMark";
import { NAV_ITEMS } from "./nav";
import { usePendingCount } from "@/features/approvals/hooks/usePendingApprovals";
import { NavCount } from "./NavCount";

/** Trilho lateral (desktop). Na tela pequena vira a barra inferior (MobileNav). */
export function Sidebar() {
  const pending = usePendingCount();
  return (
    <aside className="hidden w-60 shrink-0 border-r border-line-soft bg-rail lg:block">
      <div className="sticky top-0 flex h-dvh flex-col px-3 py-5">
      <NavLink to="/agentes" className="mb-8 flex items-center gap-2.5 rounded-md px-2 py-1">
        <BrandMark className="size-7" />
        <span className="font-display text-lg font-semibold tracking-[-0.02em] text-ink">Colmeia</span>
      </NavLink>
      <nav aria-label="Principal">
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "group flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors duration-(--duration-fast)",
                    isActive ? "bg-surface text-ink" : "text-ink-muted hover:bg-surface/60 hover:text-ink",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon aria-hidden="true" strokeWidth={1.75} className={cn("size-[18px]", isActive ? "text-honey" : "text-ink-faint group-hover:text-ink-muted")} />
                    <span className="flex-1">{item.label}</span>
                    {item.to === "/aprovacoes" ? <NavCount count={pending} /> : null}
                    {item.soon ? <span className="rounded-full border border-line px-1.5 text-2xs text-ink-faint">em breve</span> : null}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <p className="mt-auto px-3 text-2xs leading-relaxed text-ink-faint">
        Harness explícito: LLM, tools, loop, memória e aprovação humana.
      </p>
      </div>
    </aside>
  );
}
