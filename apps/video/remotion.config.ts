/**
 * Configuração do Remotion (CLI e Studio).
 * Por quê estes valores: H.264 com CRF 23 deixa o tutorial (~3 min, 1080p, telas escuras) bem abaixo
 * de 25 MB sem artefato visível no texto; JPEG de alta qualidade nos frames intermediários evita
 * borrar letras pequenas das capturas do painel.
 */
import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
Config.setCodec("h264");
Config.setCrf(23);
Config.setPixelFormat("yuv420p");
Config.setOverwriteOutput(true);
Config.setConcurrency(4);
