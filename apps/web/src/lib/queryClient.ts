import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api";

/** Não repete 4xx (não vai mudar sozinho); repete 1x falhas de rede/5xx. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 1;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 15_000, retry: shouldRetry, refetchOnWindowFocus: false },
    },
  });
}
