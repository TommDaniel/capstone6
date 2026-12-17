import { Fragment } from "react";
import { cn } from "./cn";
import { tokenizeJson } from "./jsonTokens";

interface JsonViewProps {
  value: unknown;
  id?: string;
  className?: string;
  /** Nome acessível do bloco (padrão: "Payload em JSON"). */
  label?: string;
}

/** Bloco de JSON legível (mono, cores da paleta). */
export function JsonView({ value, id, className, label = "Payload em JSON" }: JsonViewProps) {
  const source = JSON.stringify(value, null, 2) ?? "null";
  return (
    <pre
      id={id}
      tabIndex={0}
      aria-label={label}
      className={cn(
        "max-h-96 overflow-auto rounded-md border border-line-soft bg-canvas p-4 font-mono text-xs leading-relaxed text-ink-muted",
        className,
      )}
    >
      <code>
        {tokenizeJson(source).map((token, index) => (
          <Fragment key={index}>{token.className ? <span className={token.className}>{token.text}</span> : token.text}</Fragment>
        ))}
      </code>
    </pre>
  );
}
