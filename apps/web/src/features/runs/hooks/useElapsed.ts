import { useEffect, useState } from "react";
import { runDurationMs } from "@/lib/format";

/** Duração do run; enquanto ele está vivo, conta segundo a segundo a partir de `started_at`. */
export function useElapsed(startedAt: string | null, finishedAt: string | null, active: boolean): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active || !startedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [active, startedAt]);
  if (finishedAt || !active) return runDurationMs(startedAt, finishedAt);
  return startedAt ? Math.max(0, now - new Date(startedAt).getTime()) : null;
}
