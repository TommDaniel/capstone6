import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop } from "../components/Backdrop";
import { ChapterRail } from "../components/ChapterRail";
import { Hex } from "../components/Hex";
import { Reveal } from "../components/Reveal";
import { C, FONT, tint } from "../theme";
import { int, REAL_RUNS, usd, USO_FRAME, type RealRun } from "./usoReal";

/** Abertura curta: o que é este vídeo e a promessa de honestidade (modelos reais, esperas aceleradas). */
export function UsoRealIntro() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <Backdrop glow="50% 40%" />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
        <div style={{ scale: String(pop) }}>
          <Hex size={110} fill={C.honey} />
        </div>
        <Reveal at={6}>
          <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 800, fontSize: 120, letterSpacing: "-0.035em", color: C.ink, lineHeight: 1 }}>Colmeia em uso</h1>
        </Reveal>
        <Reveal at={16}>
          <p style={{ margin: 0, fontFamily: FONT.ui, fontSize: 44, color: C.inkMuted }}>Dois pedidos reais, com modelos de verdade via OpenRouter + JEV</p>
        </Reveal>
        <Reveal at={28}>
          <p style={{ margin: "10px 0 0", fontFamily: FONT.mono, fontSize: 26, color: C.honey }}>
            painel gravado com Playwright · esperas aceleradas (velocidade sempre indicada na tela)
          </p>
        </Reveal>
      </div>
    </AbsoluteFill>
  );
}

const COLS = "120px 290px 1fr 260px 220px";

function Row({ run, index }: { run: RealRun; index: number }) {
  const trigger = run.trigger === "manual" ? "pedido" : run.trigger === "handoff" ? "handoff" : "cadeia";
  return (
    <Reveal at={24 + index * 8} distance={14}>
      <div style={{ display: "grid", gridTemplateColumns: COLS, alignItems: "center", padding: "16px 28px", borderTop: `1px solid ${C.lineSoft}`, fontSize: 28 }}>
        <span style={{ fontFamily: FONT.mono, color: C.inkFaint }}>#{run.id}</span>
        <span style={{ fontFamily: FONT.ui, fontWeight: 600, color: C.ink }}>
          {run.agent} <span style={{ fontWeight: 400, fontSize: 22, color: C.inkFaint }}>{trigger}</span>
        </span>
        <span style={{ fontFamily: FONT.mono, fontSize: 24, color: C.inkMuted }}>{run.model}</span>
        <span style={{ fontFamily: FONT.mono, color: C.inkMuted, textAlign: "right" }}>
          {int(run.tokens_in)} / {int(run.tokens_out)}
        </span>
        <span style={{ fontFamily: FONT.mono, color: C.honey, textAlign: "right" }}>{usd(run.cost_usd, 6)}</span>
      </div>
    </Reveal>
  );
}

function Header() {
  const cells = ["run", "agente", "modelo (OpenRouter)", "tokens ent./saída", "custo"];
  return (
    <div style={{ display: "grid", gridTemplateColumns: COLS, padding: "14px 28px", fontFamily: FONT.mono, fontSize: 21, color: C.inkFaint }}>
      {cells.map((c, i) => (
        <span key={c} style={{ textAlign: i >= 3 ? "right" : "left" }}>
          {c}
        </span>
      ))}
    </div>
  );
}

/** Fechamento: custo e tokens REAIS de cada run da gravação (lidos da API pela captura). */
export function UsoRealCost() {
  const total = REAL_RUNS.reduce((sum, r) => sum + r.cost_usd, 0);
  const tokens = REAL_RUNS.reduce((sum, r) => sum + r.tokens_in + r.tokens_out, 0);
  const jev = REAL_RUNS.find((r) => r.routing)?.routing;
  return (
    <AbsoluteFill>
      <Backdrop glow="50% 30%" />
      <ChapterRail current="Custo" chapters={USO_FRAME.chapters} label={USO_FRAME.railLabel} />
      <Reveal at={0} style={{ position: "absolute", left: 90, top: 150, display: "flex", alignItems: "baseline", gap: 36 }}>
        <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 72, letterSpacing: "-0.025em", color: C.ink }}>Quanto custou</h1>
        <span style={{ fontFamily: FONT.mono, fontSize: 64, fontWeight: 700, color: C.honey }}>{usd(total)}</span>
        <span style={{ fontFamily: FONT.ui, fontSize: 32, color: C.inkMuted }}>
          {REAL_RUNS.length} runs · {int(tokens)} tokens
        </span>
      </Reveal>
      <div style={{ position: "absolute", left: 90, right: 90, top: 290, borderRadius: 20, backgroundColor: C.surface, border: `1px solid ${C.line}`, overflow: "hidden" }}>
        <Header />
        {REAL_RUNS.map((r, i) => (
          <Row key={r.id} run={r} index={i} />
        ))}
      </div>
      <Reveal at={70} style={{ position: "absolute", left: 90, right: 90, top: 680, display: "flex", flexDirection: "column", gap: 16 }}>
        <p style={{ margin: 0, fontFamily: FONT.ui, fontSize: 30, color: C.ink, lineHeight: 1.4 }}>
          A decisão do JEV ({jev ? usd(jev.cost_usd, 6) : "—"}) já está somada ao run do Maestro. Cada valor é o <b style={{ color: C.honey }}>usage.cost</b> que o OpenRouter devolveu, gravado no ledger.
        </p>
        <p style={{ margin: 0, padding: "10px 18px", alignSelf: "flex-start", borderRadius: 12, fontFamily: FONT.mono, fontSize: 23, color: C.inkMuted, backgroundColor: tint(C.honey, 8) }}>
          valores lidos de GET /api/runs/&#123;id&#125; no fim da gravação · modelos variam a cada execução
        </p>
      </Reveal>
    </AbsoluteFill>
  );
}
