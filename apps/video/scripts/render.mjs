#!/usr/bin/env node
/**
 * Renderiza os entregáveis do vídeo em docs/video/.
 *
 * O QUE: tutorial (padrão): colmeia-tutorial.mp4 (H.264, 1920x1080, 30 fps), poster.png (capa) e
 *        preview.gif (trecho curto da aprovação humana, para o README).
 *        uso-real: colmeia-uso-real.mp4 + uso-real-preview.gif (exemplo com modelos reais).
 * POR QUÊ um script: são três saídas com formatos diferentes; um comando só deixa a regeneração
 *        reproduzível (e é o que o `turbo run render` chama).
 * COMO:  `remotion render`/`remotion still` com as composições de src/Root.tsx; o GIF sai do MP4 da
 *        composição Preview com paleta própria do ffmpeg (palettegen/paletteuse), que fica muito
 *        menor e mais fiel às cores do que o encoder de GIF padrão.
 *
 * Pré-requisito: clipes em public/clips (bun run capture, com a stack de pé).
 * Uso: bun run render            (tutorial)
 *      bun run render:uso-real   (exemplo de uso com modelos reais)
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS = path.resolve(HERE, "../../docs/video");
const TMP = path.join(HERE, "out");
const MB = 1024 * 1024;

const run = (cmd, args) => execFileSync(cmd, args, { cwd: HERE, stdio: "inherit" });
const remotion = (...args) => run("bunx", ["remotion", ...args]);
const size = (file) => `${(statSync(file).size / MB).toFixed(2)} MB`;

mkdirSync(DOCS, { recursive: true });
mkdirSync(TMP, { recursive: true });

const gifFilter = ({ fps = 12, width = 960 } = {}) =>
  `fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;

/** MP4 de uma composição curta → GIF com paleta própria. */
function gifFrom(composition, gif, look) {
  const tmp = path.join(TMP, `${composition}.mp4`);
  remotion("render", "src/index.ts", composition, tmp);
  run("ffmpeg", ["-v", "error", "-y", "-i", tmp, "-vf", gifFilter(look), "-loop", "0", gif]);
  rmSync(tmp, { force: true });
}

/** Tutorial (modo scripted): MP4, capa e GIF da aprovação humana. */
function tutorial() {
  const mp4 = path.join(DOCS, "colmeia-tutorial.mp4");
  remotion("render", "src/index.ts", "ColmeiaTutorial", mp4);
  const poster = path.join(DOCS, "poster.png");
  remotion("still", "src/index.ts", "Poster", poster, "--frame=110");
  const gif = path.join(DOCS, "preview.gif");
  gifFrom("Preview", gif);
  return [mp4, poster, gif];
}

/** Exemplo de uso com modelos reais: MP4 + GIF (clipes de `ONLY=uso-real bun run capture`). */
function usoReal() {
  const mp4 = path.join(DOCS, "colmeia-uso-real.mp4");
  remotion("render", "src/index.ts", "UsoReal", mp4);
  const gif = path.join(DOCS, "uso-real-preview.gif");
  gifFrom("UsoRealPreview", gif, { fps: 10, width: 800 }); // mais longo que o do tutorial: 10 fps cabe em < 6 MB
  return [mp4, gif];
}

const TARGETS = { tutorial, "uso-real": usoReal };
const target = process.argv[2] ?? "tutorial";
if (!TARGETS[target]) throw new Error(`alvo desconhecido: ${target} (use: ${Object.keys(TARGETS).join(", ")})`);
const files = TARGETS[target]();
console.log(`\n${files.map((f) => `${path.relative(HERE, f)}: ${size(f)}`).join("\n")}`);
