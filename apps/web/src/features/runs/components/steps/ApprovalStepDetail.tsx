import type { StepPayloads } from "@colmeia/contracts";
import { ArrowUpRight, CircleCheck, CircleX, Hand, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { Badge } from "@/ui/Badge";
import type { Tone } from "@/ui/tone";
import { Meta, MetaList } from "./parts";

const DECISION_META: Record<StepPayloads["approval"]["decision"], { label: string; tone: Tone; icon: LucideIcon }> = {
  requested: { label: "pedida", tone: "lavender", icon: Hand },
  approved: { label: "aprovada", tone: "sage", icon: CircleCheck },
  denied: { label: "negada", tone: "ember", icon: CircleX },
};

/** `approval`: pedido de aprovação humana e a decisão (com motivo, se houver). */
export function ApprovalStepDetail({ payload }: { payload: StepPayloads["approval"] }) {
  const decision = DECISION_META[payload.decision];
  return (
    <MetaList label="Detalhes da aprovação">
      <Meta term="decisão" hideTerm>
        <Badge tone={decision.tone} icon={<decision.icon aria-hidden="true" className="size-3" strokeWidth={2} />}>
          {decision.label}
        </Badge>
      </Meta>
      <Meta term="tool" mono>{payload.tool}</Meta>
      {payload.reason ? <Meta term="motivo">“{payload.reason}”</Meta> : null}
      {payload.decision === "requested" ? (
        <Meta term="onde decidir" hideTerm>
          <Link to="/aprovacoes" className="inline-flex items-center gap-1 text-xs font-medium text-honey underline-offset-4 hover:underline">
            Abrir aprovações
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </Meta>
      ) : null}
    </MetaList>
  );
}
