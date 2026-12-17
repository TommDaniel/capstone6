import { useCallback, useState } from "react";

export type Theme = "dark" | "light";
const STORAGE_KEY = "colmeia-theme";

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/** Tema escuro é o padrão (DESIGN.md §1); a escolha do usuário fica no localStorage. */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const [theme, setTheme] = useState<Theme>(readTheme);

  const toggle = useCallback(() => {
    const next: Theme = readTheme() === "dark" ? "light" : "dark";
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.dataset.theme = next;
    window.setTimeout(() => root.classList.remove("theme-switching"), 260);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // modo privado sem storage: o tema só não persiste
    }
    setTheme(next);
  }, []);

  return { theme, toggle };
}
