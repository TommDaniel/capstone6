import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { dipFade } from "./components/DipFade";
import { Fragment } from "react";
import { totalFrames } from "./clips";
import { ArchitectureScene } from "./scenes/ArchitectureScene";
import { ClosingScene } from "./scenes/ClosingScene";
import { DemoScene } from "./scenes/DemoScene";
import { DEMOS } from "./scenes/demos";
import { ProblemScene } from "./scenes/ProblemScene";
import { QualityScene } from "./scenes/QualityScene";
import { TitleScene } from "./scenes/TitleScene";
import { VIDEO } from "./theme";

/**
 * Roteiro completo: abertura → problema → arquitetura → demonstrações reais → qualidade → como rodar.
 * Por quê TransitionSeries: as cenas ficam coladas mesmo quando a duração de um clipe muda (nova
 * captura), e o mergulho de 16 frames entre elas é descontado da duração total automaticamente.
 */
const FADE = 16;
const s = (seconds: number) => Math.round(seconds * VIDEO.fps);

export const FIXED = { title: s(5), problem: s(12.5), architecture: s(19), quality: s(12), closing: s(13) };

const demoFrames = (i: number) => totalFrames(DEMOS[i]?.segments ?? [], VIDEO.fps);

export function tutorialDuration(): number {
  const demos = DEMOS.reduce((sum, _, i) => sum + demoFrames(i), 0);
  const fixed = Object.values(FIXED).reduce((a, b) => a + b, 0);
  const scenes = DEMOS.length + Object.keys(FIXED).length;
  return demos + fixed - (scenes - 1) * FADE;
}

const transition = () => <TransitionSeries.Transition presentation={dipFade()} timing={linearTiming({ durationInFrames: FADE })} />;

export function Tutorial() {
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence name="Abertura" durationInFrames={FIXED.title}>
        <TitleScene />
      </TransitionSeries.Sequence>
      {transition()}
      <TransitionSeries.Sequence name="Problema" durationInFrames={FIXED.problem}>
        <ProblemScene />
      </TransitionSeries.Sequence>
      {transition()}
      <TransitionSeries.Sequence name="Arquitetura" durationInFrames={FIXED.architecture}>
        <ArchitectureScene />
      </TransitionSeries.Sequence>
      {DEMOS.map((demo, i) => (
        <Fragment key={demo.id}>
          {transition()}
          <TransitionSeries.Sequence name={`Demo: ${demo.title}`} durationInFrames={demoFrames(i)}>
            <DemoScene demo={demo} />
          </TransitionSeries.Sequence>
        </Fragment>
      ))}
      {transition()}
      <TransitionSeries.Sequence name="Qualidade" durationInFrames={FIXED.quality}>
        <QualityScene />
      </TransitionSeries.Sequence>
      {transition()}
      <TransitionSeries.Sequence name="Como rodar" durationInFrames={FIXED.closing}>
        <ClosingScene />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
}
