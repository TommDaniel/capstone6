import { Link, useLocation } from "react-router";
import { ApiStatus } from "./ApiStatus";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";
import { sectionFor } from "./nav";
import { useApiHealth } from "./useApiHealth";

export function Topbar() {
  const { pathname } = useLocation();
  const section = sectionFor(pathname);
  const health = useApiHealth();
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line-soft bg-canvas/90 px-4 backdrop-blur sm:px-8">
      <Link to="/agentes" className="flex items-center gap-2 lg:hidden" aria-label="Colmeia, início">
        <BrandMark className="size-6" />
      </Link>
      <p className="text-sm text-ink-faint">
        <span className="hidden sm:inline">Colmeia</span>
        {section ? (
          <>
            <span aria-hidden="true" className="mx-2 hidden text-line sm:inline">/</span>
            <span className="font-medium text-ink-muted">{section.label}</span>
          </>
        ) : null}
      </p>
      <div className="ml-auto flex items-center gap-2">
        <ApiStatus health={health} />
        <ThemeToggle />
      </div>
    </header>
  );
}
