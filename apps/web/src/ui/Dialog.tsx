import { useEffect, useId, useRef, type MouseEvent, type ReactNode, type SyntheticEvent } from "react";
import { X } from "lucide-react";
import { cn } from "./cn";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Diálogo modal sobre o `<dialog>` nativo. Por quê nativo: `showModal()` já deixa o resto da página
 * inerte (o foco fica preso no diálogo), fecha com Esc, devolve o foco ao botão que abriu e entra na
 * "top layer" sem brigar com z-index. Aqui só controlamos abrir/fechar pelo estado do React.
 * O conteúdo só existe enquanto aberto: reabrir começa um formulário limpo. Marque o campo que
 * deve receber o foco inicial com `data-autofocus`.
 */
export function Dialog({ open, onClose, title, description, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // O React não escreve `autofocus` no DOM; o campo marcado com data-autofocus recebe o foco
      // (senão o navegador focaria o botão Fechar, o primeiro focável).
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function handleCancel(event: SyntheticEvent) {
    event.preventDefault(); // Esc: quem fecha é o estado do React, para não dessincronizar.
    onClose();
  }

  function handleBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={handleCancel}
      onClick={handleBackdrop}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink shadow-float",
        "backdrop:bg-[color-mix(in_oklch,var(--c-canvas)_72%,transparent)] backdrop:backdrop-blur-[2px] open:animate-dialog-in",
        className,
      )}
    >
      {open ? (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <header className="flex items-start gap-4 border-b border-line-soft px-5 py-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
                {title}
              </h2>
              {description ? (
                <div id={descriptionId} className="mt-1 text-sm text-ink-muted">
                  {description}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="-mr-1.5 grid size-9 shrink-0 place-items-center rounded-md text-ink-faint transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
