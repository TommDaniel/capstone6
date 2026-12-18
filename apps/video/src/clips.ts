/**
 * Clipes reais do painel gravados por scripts/capture.mjs e o mapeamento de tempo das cenas.
 *
 * Vocabulário: tempo de ORIGEM = segundos dentro do clipe gravado; tempo de SAÍDA = frames da cena.
 * Uma cena é uma lista de trechos (`Segment`) do clipe, cada um com sua velocidade. Legendas e
 * câmera são ancoradas em tempo de origem (as marcas do manifesto), então continuam sincronizadas
 * quando a captura é regenerada e os tempos mudam.
 */
import manifest from "../public/clips/manifest.json";

export type ClipName = keyof typeof manifest.clips;

export interface Segment {
  from: number;
  to: number;
  rate: number;
}

/** Instante (s) de uma marca gravada na captura. Marca inexistente = erro de roteiro, falha cedo. */
export function mark(clip: ClipName, key: string): number {
  const marks: Record<string, number> = manifest.clips[clip].marks;
  const value = marks[key];
  if (value === undefined) throw new Error(`marca "${key}" não existe no clipe ${clip}`);
  return value;
}

export const clipSrc = (clip: ClipName) => manifest.clips[clip].file;

export const segmentFrames = (s: Segment, fps: number) => Math.round(((s.to - s.from) / s.rate) * fps);

export const totalFrames = (segments: Segment[], fps: number) =>
  segments.reduce((sum, s) => sum + segmentFrames(s, fps), 0);

/** Converte um frame de saída da cena no tempo de origem do clipe. */
export function sourceTime(segments: Segment[], frame: number, fps: number): number {
  let start = 0;
  for (const s of segments) {
    const len = segmentFrames(s, fps);
    if (frame < start + len) return s.from + ((frame - start) / fps) * s.rate;
    start += len;
  }
  const last = segments[segments.length - 1];
  return last ? last.to : 0;
}

/**
 * Instante a partir de uma referência de roteiro: "marca", "marca+1.5" ou "marca-0.5" (segundos).
 * Por quê texto: o roteiro (scenes/demos.ts) fica legível como uma decupagem.
 */
export function at(clip: ClipName, spec: string): number {
  const match = /^([a-z]+)((?:[+-]\d+(?:\.\d+)?)*)$/.exec(spec);
  if (!match?.[1]) throw new Error(`referência inválida: ${spec}`);
  const offsets = match[2]?.match(/[+-]\d+(?:\.\d+)?/g) ?? [];
  return offsets.reduce((sum, o) => sum + Number(o), mark(clip, match[1]));
}

/** Monta trechos consecutivos: [[ref, velocidade], ..., [refFinal]]. */
export function cut(clip: ClipName, steps: Array<[string, number?]>): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < steps.length - 1; i++) {
    const [fromRef, rate] = steps[i] ?? ["inicio"];
    const [toRef] = steps[i + 1] ?? ["fim"];
    out.push({ from: at(clip, fromRef), to: at(clip, toRef), rate: rate ?? 1 });
  }
  return out;
}
