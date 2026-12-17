import { HexCell } from "@/ui/HexCell";
import { DEFAULT_SENSITIVE_TOOLS } from "../labels";

/** Uma célula por tool (assinatura do favo). Tool sensível (HITL) aparece em lavanda. */
export function ToolComb({ tools, sensitiveTools = DEFAULT_SENSITIVE_TOOLS }: { tools: string[]; sensitiveTools?: ReadonlySet<string> }) {
  const sensitive = tools.filter((tool) => sensitiveTools.has(tool)).length;
  const summary =
    tools.length === 0 ? "sem tools" : `${tools.length} ${tools.length === 1 ? "tool" : "tools"}${sensitive ? `, ${sensitive} com aprovação` : ""}`;
  return (
    <div className="flex items-center gap-2.5">
      <div aria-hidden="true" className="flex items-center gap-[2px]">
        {tools.length === 0 ? (
          <HexCell tone="faint" fill="empty" className="h-[15px] w-[13px]" />
        ) : (
          tools.map((tool) => (
            <HexCell
              key={tool}
              tone={sensitiveTools.has(tool) ? "lavender" : "borage"}
              fill="solid"
              className="h-[15px] w-[13px]"
            />
          ))
        )}
      </div>
      <span className="text-xs text-ink-muted">{summary}</span>
    </div>
  );
}
