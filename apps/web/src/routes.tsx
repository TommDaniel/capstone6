import { Navigate, type RouteObject } from "react-router";
import { AppShell } from "@/app/AppShell";
import { NotFound, RouteError } from "@/app/RouteError";

/**
 * Rotas em português (o produto é PT-BR). Cada página é carregada sob demanda (`lazy`): o primeiro
 * carregamento baixa só o shell + a tela aberta. Exportadas para os testes usarem o memory router.
 */
export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="/agentes" replace /> },
      { path: "agentes", lazy: () => import("@/features/agents/pages/AgentsPage").then((m) => ({ Component: m.AgentsPage })) },
      { path: "agentes/novo", lazy: () => import("@/features/agents/pages/AgentFormPage").then((m) => ({ Component: m.AgentCreatePage })) },
      { path: "agentes/:slug/editar", lazy: () => import("@/features/agents/pages/AgentFormPage").then((m) => ({ Component: m.AgentEditPage })) },
      { path: "agentes/:slug", lazy: () => import("@/features/agents/pages/AgentDetailPage").then((m) => ({ Component: m.AgentDetailPage })) },
      { path: "runs", lazy: () => import("@/features/runs/pages/RunsPage").then((m) => ({ Component: m.RunsPage })) },
      { path: "runs/:id", lazy: () => import("@/features/runs/pages/RunDetailPage").then((m) => ({ Component: m.RunDetailPage })) },
      { path: "aprovacoes", lazy: () => import("@/features/approvals/pages/ApprovalsPage").then((m) => ({ Component: m.ApprovalsPage })) },
      { path: "conhecimento", lazy: () => import("@/features/knowledge/pages/KnowledgePage").then((m) => ({ Component: m.KnowledgePage })) },
      { path: "*", element: <NotFound /> },
    ],
  },
];
