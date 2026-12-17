import { cn } from "./cn";
import { TONE_TEXT, type Tone } from "./tone";

/** Hexágono "pointy-top" num viewBox 24×26: a célula de favo, unidade visual da Colmeia. */
export const HEX_PATH = "M12 1.2 22.6 7.3v12.4L12 25.8 1.4 19.7V7.3z";

export type HexFill = "solid" | "soft" | "empty";

interface HexCellProps {
  tone?: Tone;
  fill?: HexFill;
  live?: boolean;
  className?: string;
  title?: string;
}

const FILL_CLASS: Record<HexFill, string> = {
  solid: "fill-current stroke-current",
  soft: "fill-current/25 stroke-current",
  empty: "fill-transparent stroke-line",
};

export function HexCell({ tone = "honey", fill = "solid", live = false, className, title }: HexCellProps) {
  return (
    <svg
      viewBox="0 0 24 27"
      className={cn("shrink-0", TONE_TEXT[tone], className)}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
    >
      <path
        d={HEX_PATH}
        strokeWidth={1.6}
        strokeLinejoin="round"
        className={cn(FILL_CLASS[fill], live && "origin-center animate-cell-pulse [transform-box:fill-box]")}
      />
    </svg>
  );
}
