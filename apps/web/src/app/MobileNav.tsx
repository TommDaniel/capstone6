import { NavLink } from "react-router";
import { cn } from "@/ui/cn";
import { NAV_ITEMS } from "./nav";
import { usePendingCount } from "@/features/approvals/hooks/usePendingApprovals";
import { NavCount } from "./NavCount";

/** Barra inferior para telas pequenas: os 4 destinos sempre a um toque. */
export function MobileNav() {
  const pending = usePendingCount();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 border-t border-line-soft bg-rail/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="grid grid-cols-4">
        {NAV_ITEMS.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                cn("relative flex h-16 flex-col items-center justify-center gap-1 text-2xs font-medium", isActive ? "text-honey" : "text-ink-muted")
              }
            >
              <span className="relative">
                <item.icon aria-hidden="true" strokeWidth={1.75} className="size-5" />
              </span>
              {item.label}
              {item.to === "/aprovacoes" ? <NavCount count={pending} compact /> : null}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
