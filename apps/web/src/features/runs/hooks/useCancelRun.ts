import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cancelRun, runKeys } from "../api";

export function useCancelRun(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => cancelRun(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: runKeys.detail(id) }),
  });
}
