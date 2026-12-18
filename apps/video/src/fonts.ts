/**
 * Fontes do app (DESIGN.md §3), servidas de public/fonts (cópias dos arquivos variáveis do
 * Fontsource, licença OFL). `loadFont` segura o render até a fonte carregar: nenhum frame sai com a
 * fonte de fallback.
 */
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

const FILES = [
  { family: "Bricolage Grotesque", file: "fonts/bricolage-grotesque-latin-wght-normal.woff2", weight: "200 800" },
  { family: "Hanken Grotesk", file: "fonts/hanken-grotesk-latin-wght-normal.woff2", weight: "100 900" },
  { family: "JetBrains Mono", file: "fonts/jetbrains-mono-latin-wght-normal.woff2", weight: "100 800" },
];

export const loadAppFonts = () =>
  Promise.all(FILES.map((f) => loadFont({ family: f.family, url: staticFile(f.file), weight: f.weight, format: "woff2" })));
