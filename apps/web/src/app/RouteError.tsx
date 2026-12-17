import { CircleExclamationPoint, Compass } from "lucide-react";
import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { EmptyState } from "@/ui/EmptyState";
import { buttonClass } from "@/ui/buttonClass";

/** Página "não encontrada" (rota inexistente). */
export function NotFound() {
  return (
    <>
      <h1 className="sr-only">Página não encontrada</h1>
      <EmptyState icon={<Compass className="size-6" strokeWidth={1.75} aria-hidden="true" />} title="Essa célula está vazia" headingLevel="h2">
        A página que você procurou não existe no painel.
        <div className="mt-6">
          <Link to="/agentes" className={buttonClass("primary")}>Voltar para os agentes</Link>
        </div>
      </EmptyState>
    </>
  );
}

/** Erro inesperado de renderização em qualquer rota. */
export function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error) ? `${error.status} · ${error.statusText}` : "Algo quebrou ao montar esta tela.";
  return (
    <div className="mx-auto max-w-xl p-8">
      <h1 className="sr-only">Erro</h1>
      <EmptyState icon={<CircleExclamationPoint className="size-6" strokeWidth={1.75} aria-hidden="true" />} title="Erro inesperado">
        {message}
        <div className="mt-6">
          <Link to="/agentes" className={buttonClass("primary")}>Recarregar o painel</Link>
        </div>
      </EmptyState>
    </div>
  );
}
