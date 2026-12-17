/*
 * Geometria do favo inspirada no "ShapeGrid" (modo hexagon) do React Bits
 * (https://reactbits.dev, David Haz, MIT + Commons Clause). Aqui é um SVG estático e leve:
 * sem canvas, sem loop de animação; algumas células "respiram" via CSS e param em reduced-motion.
 */
import { HEX_PATH } from "./HexCell";
import { cn } from "./cn";

const COLS = 14;
const ROWS = 7;
const STEP_X = 24;
const STEP_Y = 27 * 0.75;
/** Células que respiram: escolhidas à mão para não formar padrão óbvio. */
const LIVE = new Set(["3-2", "6-4", "9-1", "11-5", "4-5", "12-2"]);

function cellPosition(col: number, row: number): { x: number; y: number } {
  return { x: col * STEP_X + (row % 2 === 1 ? STEP_X / 2 : 0), y: row * STEP_Y };
}

export function HoneycombField({ className }: { className?: string }) {
  const cells: { key: string; x: number; y: number; live: boolean; delay: number }[] = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const key = `${col}-${row}`;
      cells.push({ key, ...cellPosition(col, row), live: LIVE.has(key), delay: (col * 0.37 + row * 0.61) % 4 });
    }
  }
  return (
    <svg
      aria-hidden="true"
      viewBox={`-2 -2 ${COLS * STEP_X + 16} ${ROWS * STEP_Y + 12}`}
      preserveAspectRatio="xMidYMid slice"
      className={cn("pointer-events-none text-honey", className)}
    >
      {cells.map((cell) => (
        <path
          key={cell.key}
          d={HEX_PATH}
          transform={`translate(${cell.x} ${cell.y}) scale(0.92)`}
          strokeWidth={0.9}
          className={cn(
            "stroke-line",
            cell.live ? "fill-current animate-breathe" : "fill-transparent",
          )}
          style={cell.live ? { animationDelay: `${cell.delay}s`, opacity: 0.12 } : undefined}
        />
      ))}
    </svg>
  );
}
