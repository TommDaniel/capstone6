import { Composition } from "remotion";
import { cut, totalFrames } from "./clips";
import { loadAppFonts } from "./fonts";
import { Poster } from "./Poster";
import { DemoScene } from "./scenes/DemoScene";
import { DEMOS, type Demo } from "./scenes/demos";
import { USO_DEMOS, USO_FRAME } from "./scenes/usoReal";
import { VIDEO } from "./theme";
import { Tutorial, tutorialDuration } from "./Tutorial";
import { UsoReal, usoRealDuration } from "./UsoReal";

loadAppFonts();

/** Trecho curto da aprovação humana (HITL) para o GIF de prévia do README. */
const ticket = DEMOS.find((d) => d.id === "ticket");
if (!ticket) throw new Error("demo ticket ausente");
const PREVIEW: Demo = { ...ticket, segments: cut("ticket", [["pausa-0.6", 1], ["concluido+0.8"]]) };
const PreviewScene = () => <DemoScene demo={PREVIEW} />;

/** GIF do exemplo de uso: a pausa para aprovação, o clique e a resposta do modelo real. */
const usoTicket = USO_DEMOS[0];
if (!usoTicket) throw new Error("demo uso-ticket ausente");
const USO_PREVIEW: Demo = { ...usoTicket, segments: cut("uso-ticket", [["pausa-0.3", 1], ["aprovar+0.8", 2], ["concluido", 1], ["resposta+2.6"]]) };
const UsoRealPreviewScene = () => <DemoScene demo={USO_PREVIEW} frame={USO_FRAME} />;

/**
 * ColmeiaTutorial = o vídeo · Preview = trecho do GIF (docs/video/preview.gif) ·
 * Poster = capa para o README (docs/video/poster.png) ·
 * UsoReal = exemplo de uso com modelos reais (docs/video/colmeia-uso-real.mp4) ·
 * UsoRealPreview = trecho do GIF dele (docs/video/uso-real-preview.gif).
 */
export function RemotionRoot() {
  return (
    <>
      <Composition id="ColmeiaTutorial" component={Tutorial} durationInFrames={tutorialDuration()} {...VIDEO} />
      <Composition id="Preview" component={PreviewScene} durationInFrames={totalFrames(PREVIEW.segments, VIDEO.fps)} {...VIDEO} />
      <Composition id="UsoReal" component={UsoReal} durationInFrames={usoRealDuration()} {...VIDEO} />
      <Composition id="UsoRealPreview" component={UsoRealPreviewScene} durationInFrames={totalFrames(USO_PREVIEW.segments, VIDEO.fps)} {...VIDEO} />
      <Composition id="Poster" component={Poster} durationInFrames={120} {...VIDEO} />
    </>
  );
}
