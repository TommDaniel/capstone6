#!/usr/bin/env bash
# Complexidade ciclomática da Colmeia (REGRAS §1 e §3, ADR 0007).
#
# O QUE: mede o CCN (número de caminhos independentes) de cada função do backend Rust e do front
#        TypeScript/TSX com a MESMA ferramenta (lizard) e o MESMO limite (CCN <= 10).
# POR QUÊ: uma métrica só para as duas linguagens deixa o relatório comparável. Função com CCN alto
#          é difícil de testar (precisa de um caso por caminho) e de entender.
# COMO: `uvx lizard` (sem instalar nada no projeto) gera CSV + HTML por app em
#       docs/evidencias/complexidade/; um resumo em Markdown sai de lá. Sai com código 1 se alguma
#       função passar do limite (serve de gate no CI).
#
# Escopo e exclusões (justificativa):
#   - api:  apps/api/src + apps/api/database (migrations e seeders também são código que roda).
#           Fica de fora apps/api/target (build gerado) e apps/api/tests (testes de integração:
#           código de teste é linear por natureza e não é o alvo da regra).
#   - web:  apps/web/src em TS e TSX. Ficam de fora *.test.ts(x) e src/test/ (fixtures e helpers
#           de teste), pelo mesmo motivo. Os testes continuam passando pelo ESLint `complexity`.
#
# Uso: scripts/complexity.sh            (limite padrão 10)
#      CCN_LIMIT=8 scripts/complexity.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/docs/evidencias/complexidade"
LIMIT="${CCN_LIMIT:-10}"
LIZARD=(uvx --quiet --with jinja2 lizard) # jinja2: dependência opcional do --html

mkdir -p "$OUT"
cd "$ROOT"

run_lizard() { # $1 = nome do app; demais = argumentos do lizard
  local app="$1"; shift
  # O código de saída do lizard é ignorado aqui: o gate do limite é decidido no resumo abaixo,
  # a partir do CSV. Saída vazia, porém, é erro de execução e derruba o script.
  "${LIZARD[@]}" "$@" --csv >"$OUT/$app.csv" || true
  "${LIZARD[@]}" "$@" --html >"$OUT/$app.html" || true
  [[ -s "$OUT/$app.csv" && -s "$OUT/$app.html" ]] || { echo "lizard falhou para $app" >&2; exit 2; }
}

run_lizard api -l rust -C "$LIMIT" -x "*/target/*" apps/api/src apps/api/database
run_lizard web -l typescript -l tsx -C "$LIMIT" \
  -x "*.test.ts" -x "*.test.tsx" -x "*/src/test/*" apps/web/src

python3 - "$OUT" "$LIMIT" <<'PY'
import csv, datetime, pathlib, statistics, sys

out, limit = pathlib.Path(sys.argv[1]), int(sys.argv[2])
# Colunas do CSV do lizard: NLOC, CCN, tokens, params, length, location, file, function, long_name, start, end
apps = {}
for app in ("api", "web"):
    with open(out / f"{app}.csv", newline="") as fh:
        apps[app] = [
            {"nloc": int(r[0]), "ccn": int(r[1]), "file": r[6], "fn": r[7], "line": int(r[9])}
            for r in csv.reader(fh) if r and r[0].isdigit()
        ]

lines = [
    "# Complexidade ciclomática (lizard)",
    "",
    f"Gerado em {datetime.datetime.now():%Y-%m-%d %H:%M} por `scripts/complexity.sh` · limite: **CCN ≤ {limit}** por função.",
    "",
    "**O que é:** CCN = número de caminhos independentes numa função (1 + cada `if`, `match` arm, `&&`, `||`, `?:`, laço...).",
    "**Por quê:** cada caminho pede um caso de teste; acima de 10 a função fica difícil de testar e de ler (REGRAS §1).",
    "**Como:** `uvx lizard` com o mesmo critério para Rust e TypeScript. Detalhe por função em `api.html`/`web.html` e `*.csv`.",
    "",
    "| App | Funções | CCN médio | CCN máximo | Acima do limite | NLOC total |",
    "|---|---:|---:|---:|---:|---:|",
]
over_all = []
for app, fns in apps.items():
    ccns = [f["ccn"] for f in fns] or [0]
    over = [f for f in fns if f["ccn"] > limit]
    over_all += [(app, f) for f in over]
    lines.append(f"| {app} | {len(fns)} | {statistics.mean(ccns):.2f} | {max(ccns)} | {len(over)} | {sum(f['nloc'] for f in fns)} |")

for app, fns in apps.items():
    lines += ["", f"## Top 10 mais complexas: {app}", "", "| # | CCN | NLOC | Função | Arquivo:linha |", "|---:|---:|---:|---|---|"]
    top = sorted(fns, key=lambda f: (-f["ccn"], -f["nloc"]))[:10]
    for i, f in enumerate(top, 1):
        lines.append(f"| {i} | {f['ccn']} | {f['nloc']} | `{f['fn']}` | `{f['file']}:{f['line']}` |")

lines += ["", "## Resultado", ""]
if over_all:
    lines.append(f"**FALHOU:** {len(over_all)} função(ões) acima de CCN {limit}:")
    lines += [f"- {app}: `{f['fn']}` CCN {f['ccn']} em `{f['file']}:{f['line']}`" for app, f in over_all]
else:
    lines.append(f"**PASSOU:** nenhuma função acima de CCN {limit}.")

(out / "RESUMO.md").write_text("\n".join(lines) + "\n")
print("\n".join(lines))
sys.exit(1 if over_all else 0)
PY
