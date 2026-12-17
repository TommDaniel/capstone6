import type { GuardrailVerdict, StepPayloads } from "@colmeia/contracts";
import { EyeOff, ShieldCheck, ShieldX, type LucideIcon } from "lucide-react";
import { Badge } from "@/ui/Badge";
import type { Tone } from "@/ui/tone";
import { Meta, MetaList } from "./parts";

const VERDICT_META: Record<GuardrailVerdict, { label: string; tone: Tone; icon: LucideIcon }> = {
  pass: { label: "passou", tone: "sage", icon: ShieldCheck },
  mask: { label: "mascarou", tone: "marigold", icon: EyeOff },
  block: { label: "bloqueou", tone: "ember", icon: ShieldX },
};

const STAGE_LABEL: Record<StepPayloads["guardrail"]["stage"], string> = { input: "entrada", output: "saída" };

/** `guardrail`: estágio (entrada/saída), regra e veredito (pass / mask / block). */
export function GuardrailDetail({ payload }: { payload: StepPayloads["guardrail"] }) {
  const verdict = VERDICT_META[payload.verdict];
  return (
    <MetaList label="Detalhes do guardrail">
      <Meta term="veredito" hideTerm>
        <Badge tone={verdict.tone} icon={<verdict.icon aria-hidden="true" className="size-3" strokeWidth={2} />}>
          {verdict.label}
        </Badge>
      </Meta>
      <Meta term="estágio">{STAGE_LABEL[payload.stage]}</Meta>
      <Meta term="regra" mono>{payload.guardrail}</Meta>
      {payload.reason ? <Meta term="motivo">{payload.reason}</Meta> : null}
    </MetaList>
  );
}
