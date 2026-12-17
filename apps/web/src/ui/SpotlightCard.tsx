/*
 * Adaptado de "SpotlightCard" do React Bits (https://reactbits.dev, David Haz, MIT + Commons Clause).
 * Mudanças: versão enxuta (só variáveis CSS, sem rAF/ruído), cor de mel dos tokens da Colmeia,
 * borda do token `line`, e o brilho some com prefers-reduced-motion (classe motion-reduce:hidden).
 */
import { useRef, type HTMLAttributes, type PointerEvent } from "react";
import { cn } from "./cn";

export function SpotlightCard({ className, children, onPointerMove, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    onPointerMove?.(event);
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    node.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    node.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  }

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={cn(
        "group/spot relative isolate overflow-hidden rounded-lg border border-line bg-surface",
        "transition-[border-color,transform] duration-(--duration-base) ease-(--ease-out-expo)",
        "hover:border-honey/45 focus-within:border-honey/45",
        className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity duration-(--duration-base) group-hover/spot:opacity-100 motion-reduce:hidden"
        style={{
          background:
            "radial-gradient(280px circle at var(--spot-x, 50%) var(--spot-y, 0%), color-mix(in oklch, var(--c-honey-fill) 11%, transparent), transparent 70%)",
        }}
      />
      {children}
    </div>
  );
}
