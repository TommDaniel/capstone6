import { Moon, Sun } from "lucide-react";
import { useTheme } from "./useTheme";

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Mudar para tema claro" : "Mudar para tema escuro"}
      title={isDark ? "Tema claro" : "Tema escuro"}
      className="grid size-8 place-items-center rounded-full border border-line bg-surface text-ink-muted transition-colors duration-(--duration-fast) hover:bg-surface-2 hover:text-ink"
    >
      {isDark ? <Sun aria-hidden="true" className="size-4" strokeWidth={1.75} /> : <Moon aria-hidden="true" className="size-4" strokeWidth={1.75} />}
    </button>
  );
}
