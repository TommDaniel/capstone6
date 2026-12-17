import type { Agent } from "@colmeia/contracts";
import { Skeleton, LoadingRegion } from "@/ui/Skeleton";
import { AgentCard } from "./AgentCard";

const GRID = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3";

export function AgentGrid({ agents, sensitiveTools }: { agents: Agent[]; sensitiveTools?: ReadonlySet<string> }) {
  return (
    <ul aria-label="Agentes" className={GRID}>
      {agents.map((agent) => (
        <li key={agent.slug}>
          <AgentCard agent={agent} sensitiveTools={sensitiveTools} />
        </li>
      ))}
    </ul>
  );
}

export function AgentGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <LoadingRegion label="Carregando agentes" className={GRID}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="rounded-lg border border-line bg-surface p-5">
          <div className="flex justify-between">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <Skeleton className="mt-5 h-6 w-36" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="mt-1.5 h-4 w-3/4" />
          <Skeleton className="mt-6 h-16 w-full" />
          <Skeleton className="mt-5 h-4 w-28" />
        </div>
      ))}
    </LoadingRegion>
  );
}
