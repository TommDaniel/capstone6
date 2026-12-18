import type { StepPayloads } from "@colmeia/contracts";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router";
import { TRIGGER_LABEL } from "../../status";
import { MarkdownQuote } from "./parts";

/** `handoff`: para quem a tarefa foi passada, a tarefa e o link para o run filho. */
export function HandoffDetail({ payload }: { payload: StepPayloads["handoff"] }) {
  return (
    <div className="mt-2 flex flex-col items-start gap-2">
      <p className="text-xs text-ink-faint">
        {TRIGGER_LABEL[payload.trigger]} para{" "}
        <Link to={`/agentes/${payload.to_agent}`} className="font-semibold text-honey underline-offset-4 hover:underline">
          {payload.to_agent}
        </Link>
      </p>
      {payload.task ? <MarkdownQuote>{payload.task}</MarkdownQuote> : null}
      <Link
        to={`/runs/${payload.child_run_id}`}
        className="inline-flex items-center gap-1.5 rounded-md border border-honey/35 px-2.5 py-1 text-xs font-medium text-honey transition-colors hover:bg-honey/10"
      >
        Abrir run filho #{payload.child_run_id}
        <ArrowUpRight aria-hidden="true" className="size-3.5" />
      </Link>
    </div>
  );
}
