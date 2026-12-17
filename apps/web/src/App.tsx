import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { RouterProvider, createBrowserRouter } from "react-router";
import { createQueryClient } from "@/lib/queryClient";
import { routes } from "./routes";

const router = createBrowserRouter(routes);

export function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      {/* reducedMotion="user": o Motion respeita prefers-reduced-motion em todas as animações. */}
      <MotionConfig reducedMotion="user">
        {/* LazyMotion + `m.*`: só as features de animação usadas entram no bundle. */}
        <LazyMotion features={domAnimation} strict>
          <RouterProvider router={router} />
        </LazyMotion>
      </MotionConfig>
    </QueryClientProvider>
  );
}
