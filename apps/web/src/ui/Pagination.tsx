import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

interface PaginationProps {
  page: number;
  perPage: number;
  total: number;
  onChange: (page: number) => void;
  label?: string;
}

function pageCount(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, perPage)));
}

/** Paginação anterior/próxima com indicação "página X de Y" (lista de runs). */
export function Pagination({ page, perPage, total, onChange, label = "Paginação" }: PaginationProps) {
  const pages = pageCount(total, perPage);
  if (pages <= 1) return null;
  return (
    <nav aria-label={label} className="mt-6 flex items-center justify-between gap-4">
      <p className="text-sm text-ink-faint">
        Página <span className="font-mono text-ink tabular-nums">{page}</span> de{" "}
        <span className="font-mono text-ink tabular-nums">{pages}</span>
      </p>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => onChange(page - 1)} disabled={page <= 1} icon={<ChevronLeft aria-hidden="true" className="size-4" />}>
          Anterior
        </Button>
        <Button size="sm" onClick={() => onChange(page + 1)} disabled={page >= pages}>
          Próxima
          <ChevronRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </nav>
  );
}
