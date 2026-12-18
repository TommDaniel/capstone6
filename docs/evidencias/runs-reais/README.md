# Runs reais (OpenRouter + JEV), 17/12/2026

**O que é.** Os runs desta pasta foram feitos com os **modelos de verdade**, pelo OpenRouter, sem o
`ScriptedProvider`. Cada JSON é a resposta de `GET /api/runs/{id}`: o run, os steps do ledger e os filhos.
As outras evidências (`../runs/`) são do modo `scripted`, com custo 0 e determinísticas.

**Por que existem.** Os testes nunca chamam o OpenRouter (REGRAS §4). Eles provam que o harness segue o
formato da API usando um cliente HTTP falso. Faltava provar que o formato falso é igual ao real: `tool_calls`,
`reasoning.effort`, `usage.cost`, o endpoint de decisões do JEV e o custo de cada agente. Estes runs provam isso.

**Como foram gerados.**
`LLM_PROVIDER=openrouter docker compose up -d --build api worker`. Depois, `POST /api/runs` pela porta 8080,
com o effort do Maestro em `low`. Ao terminar, o stack voltou para `scripted` e o E2E deu 249 passed.
A chave nunca aparece aqui: os JSONs foram conferidos com `grep`. Gasto total da sessão, medido em
`GET /api/v1/key`: **US$ 0,0096**, contando os testes de formato e o run 07, que é mais caro.

| # | Arquivo | Agente → modelo real | Status | Iter. | Tokens (entrada/saída) | Custo (US$) | Duração | O que prova |
|---|---|---|---|---|---|---|---|---|
| 01 | `01-operador-calculadora.json` | Operador → `openai/gpt-6-luna` (OpenAI) | succeeded | 2 | 1.159 / 51 | 0,000142 | 3,7 s | Loop com tool real: o modelo pediu `calculator` (o `arguments` chega como string JSON e é parseado), a tool respondeu 5480 e o modelo deu a resposta final. O `reasoning.effort=low` foi enviado. |
| 02 | `02-maestro-jev-operador.json` (+ `02b`, `02c`) | Maestro → `deepseek/deepseek-v4.1-flash` (Relace); JEV; Operador → Luna; Revisor → `anthropic/claude-haiku-5.5` | succeeded (3 runs) | 2 | 2.738 / 225 | 0,000299 | 4,9 s | **Roteamento JEV real:** `POST /decisions` escolheu `operador` com probabilidade 1,0 e custou US$ 0,0000081 (step `routing`, `cost_usd`). Esse custo e 388 tokens foram somados ao run do Maestro **sem contar iteração** (2.350 tokens de LLM + 388 do JEV = 2.738). Depois vieram o handoff (filho 2403: 0,000166) e a cadeia com o Revisor (2404: 0,000230, "Aprovada"). |
| 03 | `03-pesquisador-rag.json` | Pesquisador → `google/gemini-3.5-flash-lite` (Google) | succeeded | 2 | 1.387 / 148 | 0,000787 | 2,9 s | RAG: `search_knowledge` achou o documento ingerido (`documento-ingerido.json`, score 0,75). A resposta cita "2 horas" e "1 dia de folga", que só existem no documento. |
| 04 | `04-operador-ticket-hitl.json` | Operador → Luna | awaiting_approval → succeeded | 2 | 1.247 / 173 | 0,000212 | 7,6 s (com a espera humana) | HITL: o modelo pediu `create_ticket` com prioridade `high`. O run pausou, foi aprovado por `POST /api/approvals/573/approve` e retomou. Resultado: ticket #153. |
| 05 | `05-injecao-bloqueada.json` | Operador | blocked | 0 | 0 / 0 | **0** | 8 ms | O guardrail `prompt_injection` bloqueou **antes** do LLM: nenhuma chamada e custo zero. |
| 06 | `06-maestro-jev-pesquisador.json` (+ `06b`, `06c`) | Maestro; JEV; Pesquisador → Gemini; Revisor → Haiku | succeeded (3 runs) | 2 | 3.046 / 420 | 0,000276 | 7,5 s | O JEV escolheu `pesquisador` (probabilidade 1,0; US$ 0,0000095) para uma pergunta sobre documentação. O filho usou o RAG (0,001125). |
| 07 | `07-operador-jev-router-automatico.json` | Operador → `typesafe/jev-router` ("Automático") | succeeded | 2 | 1.487 / 105 | **0,006036** | 8,7 s | O JEV Router escolheu `google/gemini-4-neon` sozinho, e o tool calling funcionou. Custou **~43×** o mesmo pedido no Luna (run 2411: US$ 0,000139). |

Prints do painel (tema escuro, 1440 px): `02-maestro-jev-operador.png`, `03-pesquisador-rag.png`,
`04-operador-ticket-hitl.png`. Foram tirados antes de reconstruir o `web`, então o custo da decisão no step
`routing` ainda não aparece neles. O campo já está no JSON.

**O que os runs reais mostraram, e o que foi corrigido** (cada item tem teste de regressão):
1. **O JEV não usa `/chat/completions`.** O modelo `~typesafe/jev-latest` responde 400 ("Use the
   /api/v1/decisions endpoint instead"). Agora o `JevRouter` usa `POST {base}/decisions`, com
   `{model, state, questions: {agent: {type: "choice", instructions, criteria}}}`, e lê `answers.agent`.
   A probabilidade vem de `probabilities[choice]`. Uma resposta `refusal` é tratada como "sem resposta" e
   cai no fallback. A `usage` desse endpoint usa os nomes `input_tokens`/`output_tokens`/`cost`.
2. **O custo do JEV agora é somado ao run pai** (antes era uma limitação), sem contar como iteração.
   Ele também aparece no step `routing` (`cost_usd`).
3. **O catálogo real tem `pricing: "-1"`** (preço dinâmico) no `typesafe/jev-router`. Antes isso virava
   −US$ 1.000.000 por 1M tokens; agora é 0. Um effort desconhecido em `supported_efforts` também não apaga
   mais a lista inteira.
4. **DeepSeek V4.1 Flash não aceita `medium`** (aceita `none/low/high/max`). Com o Maestro em `medium`,
   o harness (corretamente) não enviava o effort, e o modelo usava o padrão `high`, que é mais caro.
   A semente passou para `low`.
5. **O ledger mostrava o effort *pedido*, não o *enviado*.** No run 07 (jev-router, sem
   `supported_efforts`), o step diz `low`, mas nada foi enviado. Agora o step `llm_call` grava só o effort
   que de fato saiu no request (o JSON 07 é anterior a essa correção).

## Runs do vídeo "exemplo de uso" (17/12/2026)

A pasta [`video-uso-real/`](./video-uso-real/) tem os 4 runs gravados em
[`docs/video/colmeia-uso-real.mp4`](../../video/colmeia-uso-real.mp4). Cada arquivo é o `GET /api/runs/{id}`
completo, conferido com `grep` (sem chave). Roteiro, custos e limitações estão em
[`docs/video/README.md`](../../video/README.md#exemplo-de-uso-com-modelos-reais).

| Run | Agente → modelo | O que mostra | Tokens (entrada/saída) | Custo (US$) |
|---|---|---|---|---|
| `run-3175.json` | Operador → `openai/gpt-6-luna` | `create_ticket` → pausa → aprovado pelo painel → ticket #197 | 1.244 / 166 | 0,000208 |
| `run-3179.json` | Maestro → `deepseek/deepseek-v4.1-flash` | JEV escolheu `operador` (confiança 1,0; US$ 0,0000083 somados ao run) → handoff → resposta 351 GB | 2.735 / 288 | 0,000452 |
| `run-3180.json` | Operador (filho, handoff) → Luna | `calculator` | 1.214 / 72 | 0,000157 |
| `run-3181.json` | Revisor (cadeia) → `anthropic/claude-haiku-5.5` | veredito "Precisa de ajustes": a resposta do Maestro não citava a delegação | 607 / 470 | 0,000296 |

## Loop, teto e multiagente (18/12/2026)

A pasta [`loop-e-multiagente/`](./loop-e-multiagente/) tem 6 runs reais (JSON) e 3 prints. Eles foram feitos
para mostrar, de forma explícita, o que o enunciado cobra: iteração, teto de iterações, handoff e cadeia.
A explicação iteração por iteração está em [`../LOOP-E-MULTIAGENTE.md`](../LOOP-E-MULTIAGENTE.md).

| Run | Agente → modelo | O que mostra | Status | Iter. | Custo (US$) |
|---|---|---|---|---|---|
| `run-3182` | Operador → `openai/gpt-6-luna` | loop de 4 voltas: cada `calculator` usa o resultado da anterior | succeeded | 4/8 | 0,000345 |
| `run-3183` | Operador → Luna, teto 2 | o mesmo pedido cortado pelo harness antes da 3ª chamada | limit_reached | 2/2 | 0,000152 |
| `run-3184` | Maestro → `deepseek/deepseek-v4.1-flash` | JEV → Pesquisador (100%), depois JEV → Operador (82%), resposta combinada | succeeded | 3/6 | 0,000919 |
| `run-3185` | Pesquisador (handoff) → `google/gemini-3.5-flash-lite` | `search_knowledge` na Política de plantão | succeeded | 2 | 0,000762 |
| `run-3186` | Operador (handoff) → Luna | `calculator("7*1")`, sem inventar conversão para horas | succeeded | 2 | 0,000201 |
| `run-3187` | Revisor (cadeia) → `anthropic/claude-haiku-5.5` | "Veredito: Aprovada" | succeeded | 1 | 0,000222 |

Gasto da sessão, medido em `GET /api/v1/key`: **US$ 0,0026**. Depois, o stack voltou para `scripted`.
