import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import type { Run, StartRunInput } from "@colmeia/contracts";
import { runKeys, startRun } from "../api";

/** Dispara um run e leva o usuário direto para a tela "ao vivo" dele. */
export function useStartRun({ onStarted }: { onStarted?: (run: Run) => void } = {}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (input: StartRunInput) => startRun(input),
    onSuccess: (run) => {
      void client.invalidateQueries({ queryKey: ["runs", "list"] });
      onStarted?.(run);
      void navigate(`/runs/${run.id}`);
    },
  });
}

export { runKeys };
