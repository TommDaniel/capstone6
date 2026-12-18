import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { at, clipSrc, sourceTime } from "../clips";
import { Backdrop } from "../components/Backdrop";
import { ChapterRail } from "../components/ChapterRail";
import { ClipFrame, type CameraKey } from "../components/ClipFrame";
import { SidePanel } from "../components/SidePanel";
import type { Demo } from "./demos";

/** Cena de demonstração: texto à esquerda, clipe real do painel à direita, ambos no mesmo relógio. */
export function DemoScene({ demo }: { demo: Demo }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = sourceTime(demo.segments, frame, fps);
  const captions = demo.captions.map(([ref, text]) => ({ t: at(demo.clip, ref), text }));
  const camera: CameraKey[] = (demo.camera ?? []).map(([ref, zoom, x, y]) => ({ t: at(demo.clip, ref), zoom, x, y }));
  return (
    <AbsoluteFill>
      <Backdrop />
      <ChapterRail current={demo.chapter} />
      <SidePanel kicker={demo.kicker} tone={demo.tone} title={demo.title} why={demo.why} captions={captions} sourceT={t} />
      <ClipFrame src={clipSrc(demo.clip)} segments={demo.segments} camera={camera} sourceT={t} />
    </AbsoluteFill>
  );
}
