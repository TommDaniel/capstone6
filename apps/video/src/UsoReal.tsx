import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { Fragment } from "react";
import { totalFrames } from "./clips";
import { dipFade } from "./components/DipFade";
import { DemoScene } from "./scenes/DemoScene";
import { USO_DEMOS, USO_FRAME } from "./scenes/usoReal";
import { UsoRealCost, UsoRealIntro } from "./scenes/UsoRealScenes";
import { VIDEO } from "./theme";

/**
 * Exemplo de uso com modelos reais (~50 s): abertura → pedido com aprovação humana → pedido com
 * delegação (JEV + handoff + cadeia) → custo real. Mesma montagem do tutorial (TransitionSeries com
 * mergulho), então a duração acompanha a captura sozinha.
 */
const FADE = 14;
const s = (seconds: number) => Math.round(seconds * VIDEO.fps);
const FIXED = { intro: s(4), cost: s(8) };

const demoFrames = (i: number) => totalFrames(USO_DEMOS[i]?.segments ?? [], VIDEO.fps);

export function usoRealDuration(): number {
  const demos = USO_DEMOS.reduce((sum, _, i) => sum + demoFrames(i), 0);
  const scenes = USO_DEMOS.length + Object.keys(FIXED).length;
  return demos + FIXED.intro + FIXED.cost - (scenes - 1) * FADE;
}

const transition = () => <TransitionSeries.Transition presentation={dipFade()} timing={linearTiming({ durationInFrames: FADE })} />;

export function UsoReal() {
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence name="Abertura" durationInFrames={FIXED.intro}>
        <UsoRealIntro />
      </TransitionSeries.Sequence>
      {USO_DEMOS.map((demo, i) => (
        <Fragment key={demo.id}>
          {transition()}
          <TransitionSeries.Sequence name={`Uso: ${demo.title}`} durationInFrames={demoFrames(i)}>
            <DemoScene demo={demo} frame={USO_FRAME} />
          </TransitionSeries.Sequence>
        </Fragment>
      ))}
      {transition()}
      <TransitionSeries.Sequence name="Custo" durationInFrames={FIXED.cost}>
        <UsoRealCost />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
}
