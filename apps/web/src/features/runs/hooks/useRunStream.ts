import { useEffect, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { RunEvent, RunWithSteps } from "@colmeia/contracts";
import { runEventsUrl, runKeys } from "../api";
import { applyRunEvent, toRunEvent } from "../stream";
import { isActiveStatus } from "../status";

/**
 * - `idle`: run parado ou terminado, nada para ouvir.
 * - `connecting` / `reconnecting`: abrindo (ou reabrindo) o SSE.
 * - `live`: conectado, os steps chegam na hora.
 * - `fallback`: o SSE falhou demais (ou o navegador não tem EventSource); o `useRun` volta ao polling.
 * - `closed`: o servidor mandou `done`.
 */
export type StreamState = "idle" | "connecting" | "live" | "reconnecting" | "fallback" | "closed";

export const MAX_RECONNECTS = 3;
const EVENT_TYPES = ["step", "status", "done"] as const;

function backoffMs(attempt: number): number {
  return Math.min(8_000, 500 * 2 ** attempt);
}

interface Connection {
  id: number;
  client: QueryClient;
  setState: (state: StreamState) => void;
}

function publish(connection: Connection, state: StreamState) {
  connection.client.setQueryData(runKeys.stream(connection.id), state);
  connection.setState(state);
}

/** Escreve o evento no cache do `useRun`: a tela re-renderiza sem saber de onde veio o dado. */
function applyToCache({ client, id }: Connection, event: RunEvent) {
  client.setQueryData<RunWithSteps>(runKeys.detail(id), (run) => (run ? applyRunEvent(run, event) : run));
  const spawnsChild = event.type === "step" && event.step.kind === "handoff";
  if (spawnsChild) void client.invalidateQueries({ queryKey: runKeys.detail(id) });
  // Pausa para HITL: busca o cartão de aprovação na hora, sem esperar o próximo ciclo de polling.
  const paused = event.type === "status" && event.status === "awaiting_approval";
  if (paused) void client.invalidateQueries({ queryKey: ["approvals"] });
}

/** Ao terminar: busca o run final (filhos, cadeia) e atualiza lista de runs e aprovações. */
function finish({ client, id }: Connection) {
  void client.invalidateQueries({ queryKey: runKeys.detail(id) });
  void client.invalidateQueries({ queryKey: ["runs", "list"] });
  void client.invalidateQueries({ queryKey: ["approvals"] });
}

/**
 * Abre o SSE de um run e mantém o cache do React Query em dia.
 *
 * Como: o servidor manda primeiro o replay do ledger e depois os steps novos (ADR 0006). Steps
 * repetidos são descartados por `seq` (`mergeStep`), então reconectar não duplica nada. Em erro,
 * reconecta com espera exponencial até `MAX_RECONNECTS` vezes; depois desiste e o `useRun` volta
 * ao polling de 2 s. Fecha sozinho no `done`.
 */
export function useRunStream(id: number | undefined, { enabled }: { enabled: boolean }): StreamState {
  const client = useQueryClient();
  const [state, setState] = useState<StreamState>("idle");

  useEffect(() => {
    if (!enabled || id === undefined) return;
    const connection: Connection = { id, client, setState };
    if (typeof EventSource === "undefined") {
      publish(connection, "fallback");
      return;
    }
    let source: EventSource | null = null;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const onEvent = (message: MessageEvent<string>) => {
      const event = toRunEvent(message.type, message.data);
      if (!event) return;
      applyToCache(connection, event);
      // Status final: a página desliga o SSE ao re-renderizar e o `done` (que vem logo depois) pode se
      // perder. Buscar o run final já aqui garante a resposta e os números oficiais na tela.
      if (event.type === "status" && !isActiveStatus(event.status)) finish(connection);
      if (event.type !== "done") return;
      source?.close();
      publish(connection, "closed");
      finish(connection);
    };

    const onError = () => {
      source?.close();
      attempts += 1;
      if (attempts > MAX_RECONNECTS) {
        publish(connection, "fallback");
        return;
      }
      publish(connection, "reconnecting");
      timer = setTimeout(connect, backoffMs(attempts));
    };

    function connect() {
      source = new EventSource(runEventsUrl(connection.id));
      source.onopen = () => {
        attempts = 0;
        publish(connection, "live");
      };
      source.onerror = onError;
      for (const type of EVENT_TYPES) source.addEventListener(type, onEvent);
    }

    publish(connection, "connecting");
    connect();
    return () => {
      clearTimeout(timer);
      source?.close();
      client.removeQueries({ queryKey: runKeys.stream(id) });
    };
  }, [client, enabled, id]);

  return enabled ? state : "idle";
}
