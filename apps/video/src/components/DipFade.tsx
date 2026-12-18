import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import { AbsoluteFill } from "remotion";
import { C } from "../theme";

/**
 * Transição "mergulho no fundo": a cena que sai some na 1ª metade e a que entra aparece na 2ª.
 * Por quê (e não o crossfade padrão): as cenas são cheias de texto; no crossfade os dois textos
 * ficariam sobrepostos por alguns frames.
 */
function DipFadeComponent({ children, presentationDirection, presentationProgress }: TransitionPresentationComponentProps<Record<string, never>>) {
  const exiting = presentationDirection === "exiting";
  const opacity = exiting ? Math.max(0, 1 - presentationProgress * 2) : Math.max(0, presentationProgress * 2 - 1);
  return (
    <AbsoluteFill style={{ backgroundColor: exiting ? C.canvas : "transparent" }}>
      <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
}

export const dipFade = (): TransitionPresentation<Record<string, never>> => ({ component: DipFadeComponent, props: {} });
