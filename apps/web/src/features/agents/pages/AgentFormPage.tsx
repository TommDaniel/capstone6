import { useMemo, useState } from "react";
import type { Agent, AgentInput } from "@colmeia/contracts";
import { ArrowLeft, Bot } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError } from "@/lib/api";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorState } from "@/ui/ErrorState";
import { PageHeader } from "@/ui/PageHeader";
import { LoadingRegion, Skeleton } from "@/ui/Skeleton";
import { DeleteAgentZone } from "../components/DeleteAgentZone";
import { AgentForm } from "../components/form/AgentForm";
import { agentToInput, cleanProviderPrefs, diffAgent, emptyAgentInput, serverFieldErrors } from "../form";
import { useAgent } from "../hooks/useAgent";
import { useCreateAgent, useUpdateAgent } from "../hooks/useAgentMutations";
import { useAgentForm } from "../hooks/useAgentForm";
import { useAgents } from "../hooks/useAgents";
import { useModels, useTools } from "../hooks/useCatalog";

function backLink(to: string, label: string) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-sm text-ink-faint hover:text-ink">
      <ArrowLeft aria-hidden="true" className="size-4" />
      {label}
    </Link>
  );
}

/** Catálogos (tools, modelos, agentes) que os dois formulários usam. Falha em catálogo não trava o form. */
function useCatalogs() {
  const tools = useTools();
  const models = useModels();
  const agents = useAgents();
  return {
    agents: agents.data ?? [],
    tools: tools.data ?? [],
    toolsError: tools.error?.message,
    models: models.data ?? [],
    modelsError: models.error?.message,
  };
}

/** `/agentes/novo`: cria um agente dinâmico e abre o detalhe dele. */
export function AgentCreatePage() {
  const navigate = useNavigate();
  const [initial] = useState(emptyAgentInput);
  const form = useAgentForm(initial);
  const create = useCreateAgent();
  const catalogs = useCatalogs();

  function save(values: AgentInput) {
    create.mutate(
      { ...values, provider_prefs: cleanProviderPrefs(values.provider_prefs) },
      {
        onSuccess: (agent) => void navigate(`/agentes/${agent.slug}`),
        onError: (error) => error instanceof ApiError && form.setServerErrors(serverFieldErrors(error.errors)),
      },
    );
  }

  return (
    <>
      <PageHeader back={backLink("/agentes", "Agentes")} title="Novo agente" description="Um agente é uma configuração do harness: instruções, tools permitidas, limites do loop e o modelo que ele usa." />
      <AgentForm {...catalogs} form={form} submitting={create.isPending} submitLabel="Criar agente" error={create.error?.message} onSubmit={save} onCancel={() => void navigate("/agentes")} />
    </>
  );
}

/** `/agentes/:slug/editar`. */
export function AgentEditPage() {
  const { slug = "" } = useParams();
  const query = useAgent(slug);
  if (query.isPending) return <FormSkeleton />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.isNotFound) {
      return (
        <EmptyState icon={<Bot className="size-6" strokeWidth={1.75} aria-hidden="true" />} title={`Não existe agente "${slug}"`}>
          Ele pode ter sido removido.
        </EmptyState>
      );
    }
    return <ErrorState title="Não deu para carregar o agente" message={query.error.message} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  return <AgentEditor key={query.data.updated_at} agent={query.data} />;
}

function AgentEditor({ agent }: { agent: Agent }) {
  const navigate = useNavigate();
  const initial = useMemo(() => agentToInput(agent), [agent]);
  const form = useAgentForm(initial, agent.slug);
  const update = useUpdateAgent(agent.slug);
  const catalogs = useCatalogs();
  const detail = `/agentes/${agent.slug}`;

  function save(values: AgentInput) {
    const changes = diffAgent(initial, values);
    if (Object.keys(changes).length === 0) return void navigate(detail);
    if (changes.provider_prefs) changes.provider_prefs = cleanProviderPrefs(changes.provider_prefs);
    update.mutate(changes, {
      onSuccess: () => void navigate(detail),
      onError: (error) => error instanceof ApiError && form.setServerErrors(serverFieldErrors(error.errors)),
    });
  }

  return (
    <>
      <PageHeader back={backLink(detail, agent.name)} title={`Editar ${agent.name}`} />
      <AgentForm
        {...catalogs}
        form={form}
        ownSlug={agent.slug}
        isSeed={agent.is_seed}
        submitting={update.isPending}
        submitLabel="Salvar alterações"
        error={update.error?.message}
        onSubmit={save}
        onCancel={() => void navigate(detail)}
      >
        {agent.is_seed ? null : <DeleteAgentZone agent={agent} />}
      </AgentForm>
    </>
  );
}

function FormSkeleton() {
  return (
    <LoadingRegion label="Carregando agente">
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-6 h-10 w-64" />
      <Skeleton className="mt-10 h-64 w-full" />
      <Skeleton className="mt-6 h-64 w-full" />
    </LoadingRegion>
  );
}
