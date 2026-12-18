#!/usr/bin/env node
/**
 * Renderiza os entregáveis do vídeo em docs/video/.
 *
 * O QUE: colmeia-tutorial.mp4 (H.264, 1920x1080, 30 fps), poster.png (capa) e preview.gif (trecho
 *        curto da aprovação humana, para o README).
 * POR QUÊ um script: são três saídas com formatos diferentes; um comando só deixa a regeneração
 *        reproduzível (e é o que o `turbo run render` chama).
 * COMO:  `remotion render`/`remotion still` com as composições de src/Root.tsx; o GIF sai do MP4 da
 *        composição Preview com paleta própria do ffmpeg (palettegen/paletteuse), que fica muito
 *        menor e mais fiel às cores do que o encoder de GIF padrão.
 *
 * Pré-requisito: clipes em public/clips (bun run capture, com a stack de pé). Uso: bun run render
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

const mp4 = path.join(DOCS, "colmeia-tutorial.mp4");
remotion("render", "src/index.ts", "ColmeiaTutorial", mp4);

const poster = path.join(DOCS, "poster.png");
remotion("still", "src/index.ts", "Poster", poster, "--frame=110");

const previewMp4 = path.join(TMP, "preview.mp4");
const gif = path.join(DOCS, "preview.gif");
remotion("render", "src/index.ts", "Preview", previewMp4);
const filter = "fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle";
run("ffmpeg", ["-v", "error", "-y", "-i", previewMp4, "-vf", filter, "-loop", "0", gif]);
rmSync(previewMp4, { force: true });

console.log(`\n${path.relative(HERE, mp4)}: ${size(mp4)}\n${path.relative(HERE, poster)}: ${size(poster)}\n${path.relative(HERE, gif)}: ${size(gif)}`);
