import { Video } from "@remotion/media";
import { Easing, interpolate, Sequence, staticFile, useVideoConfig } from "remotion";
import { segmentFrames, type Segment } from "../clips";
import { C, FONT, tint } from "../theme";

/** Enquadramento num instante de origem: zoom e ponto focal (0..1 dentro do clipe). */
export interface CameraKey {
  t: number;
  zoom: number;
  x: number;
  y: number;
}

export const CLIP = { width: 1312, height: 738, chrome: 40 } as const;

const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.65, 0, 0.35, 1) } as const;

function lens(keys: CameraKey[], t: number) {
  if (keys.length < 2) return keys[0] ?? { t: 0, zoom: 1, x: 0.5, y: 0.5 };
  const times = keys.map((k) => k.t);
  return {
    t,
    zoom: interpolate(t, times, keys.map((k) => k.zoom), ease),
    x: interpolate(t, times, keys.map((k) => k.x), ease),
    y: interpolate(t, times, keys.map((k) => k.y), ease),
  };
}

/** Translação que centraliza o ponto focal sem mostrar borda vazia (clamp nos limites). */
function offset(size: number, zoom: number, focus: number) {
  const ideal = size / 2 - focus * size * zoom;
  return Math.min(0, Math.max(size - size * zoom, ideal));
}

/** Velocidade do trecho em exibição (1 = tempo real). */
function rateAt(segments: Segment[], t: number) {
  const current = segments.find((s) => t >= s.from && t < s.to) ?? segments[segments.length - 1];
  return current?.rate ?? 1;
}

/** Selo de velocidade: deixa explícito quando a espera dos modelos está acelerada. */
function RateBadge({ rate }: { rate: number }) {
  const fast = rate > 1;
  const color = fast ? C.marigold : C.sage;
  const text = fast ? `acelerado ${rate.toLocaleString("pt-BR")}×` : "tempo real 1×";
  return (
    <span style={{ marginLeft: "auto", padding: "3px 14px", borderRadius: 99, fontFamily: FONT.mono, fontSize: 17, fontWeight: 600, color, backgroundColor: tint(color, 14), border: `1px solid ${tint(color, 40)}` }}>
      {fast ? "▶▶ " : "▶ "}
      {text}
    </span>
  );
}

interface ChromeProps {
  label: string;
  rate?: number;
}

function BrowserChrome({ label, rate }: ChromeProps) {
  return (
    <div style={{ height: CLIP.chrome, display: "flex", alignItems: "center", gap: 9, padding: "0 16px", backgroundColor: C.rail, borderBottom: `1px solid ${C.lineSoft}` }}>
      {[C.ember, C.marigold, C.sage].map((color) => (
        <span key={color} style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: tint(color, 70) }} />
      ))}
      <span style={{ marginLeft: 18, padding: "4px 14px", borderRadius: 99, backgroundColor: C.surface, fontFamily: FONT.mono, fontSize: 16, color: C.inkMuted }}>
        {label}
      </span>
      {rate !== undefined && <RateBadge rate={rate} />}
    </div>
  );
}

interface ClipFrameProps {
  src: string;
  segments: Segment[];
  camera: CameraKey[];
  sourceT: number;
  /** Texto da barra de endereço. */
  label?: string;
  /** Mostra o selo de velocidade do trecho atual (vídeo de uso real). */
  showRate?: boolean;
}

/** Janela de navegador com os trechos do clipe real em sequência e a "câmera" (zoom suave). */
export function ClipFrame({ src, segments, camera, sourceT, label = "localhost:3000 · painel real, gravado com Playwright", showRate = false }: ClipFrameProps) {
  const { fps } = useVideoConfig();
  const view = lens(camera, sourceT);
  const starts = segments.map((_, i) => segments.slice(0, i).reduce((sum, s) => sum + segmentFrames(s, fps), 0));
  return (
    <div style={{ position: "absolute", right: 56, top: 168, width: CLIP.width, borderRadius: 16, overflow: "hidden", border: `1px solid ${C.line}`, boxShadow: `0 40px 80px -30px ${C.rail}, 0 0 0 6px ${tint(C.honey, 8)}` }}>
      <BrowserChrome label={label} rate={showRate ? rateAt(segments, sourceT) : undefined} />
      <div style={{ position: "relative", width: CLIP.width, height: CLIP.height, overflow: "hidden", backgroundColor: C.canvas }}>
        <div
          style={{
            position: "absolute",
            width: CLIP.width,
            height: CLIP.height,
            transformOrigin: "0 0",
            translate: `${offset(CLIP.width, view.zoom, view.x)}px ${offset(CLIP.height, view.zoom, view.y)}px`,
            scale: String(view.zoom),
          }}
        >
          {segments.map((s, i) => (
            <Sequence key={`${s.from}-${s.to}`} name={`Trecho ${i + 1} (${s.rate}x)`} from={starts[i]} durationInFrames={segmentFrames(s, fps)} layout="none">
              <Video src={staticFile(src)} trimBefore={Math.round(s.from * fps)} playbackRate={s.rate} muted style={{ width: CLIP.width, height: CLIP.height }} />
            </Sequence>
          ))}
        </div>
      </div>
    </div>
  );
}
