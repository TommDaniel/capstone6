import { Composition } from "remotion";
import { cut, totalFrames } from "./clips";
import { loadAppFonts } from "./fonts";
import { Poster } from "./Poster";
import { DemoScene } from "./scenes/DemoScene";
import { DEMOS, type Demo } from "./scenes/demos";
import { VIDEO } from "./theme";
import { Tutorial, tutorialDuration } from "./Tutorial";

loadAppFonts();

/** Trecho curto da aprovação humana (HITL) para o GIF de prévia do README. */
const ticket = DEMOS.find((d) => d.id === "ticket");
if (!ticket) throw new Error("demo ticket ausente");
const PREVIEW: Demo = { ...ticket, segments: cut("ticket", [["pausa-0.6", 1], ["concluido+0.8"]]) };
const PreviewScene = () => <DemoScene demo={PREVIEW} />;

/**
 * ColmeiaTutorial = o vídeo · Preview = trecho do GIF (docs/video/preview.gif) ·
 * Poster = capa para o README (docs/video/poster.png).
 */
export function RemotionRoot() {
  return (
    <>
      <Composition id="ColmeiaTutorial" component={Tutorial} durationInFrames={tutorialDuration()} {...VIDEO} />
      <Composition id="Preview" component={PreviewScene} durationInFrames={totalFrames(PREVIEW.segments, VIDEO.fps)} {...VIDEO} />
      <Composition id="Poster" component={Poster} durationInFrames={120} {...VIDEO} />
    </>
  );
}
