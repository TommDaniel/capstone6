# ADR 0008 — OpenRouter, um modelo por agente e JEV no roteamento

**Contexto.** O usuário decidiu: **sem chave da Anthropic**. Usar o **OpenRouter**, com um modelo
**barato e adequado para cada agente**, e o usuário pode trocar **modelo, effort e provedor**.
Também pediu o **JEV** (TypeSafe AI, visto em aula) para orquestrar os agentes.

**Pesquisa (17/12/2026).**
- OpenRouter: uma chave e uma API (`POST /api/v1/chat/completions`, formato OpenAI) para centenas de
  modelos. Suporta `tools`/`tool_calls`, `reasoning: { effort }` (valores `none`…`max`, conforme o
  modelo), `response_format` com `json_schema`, o objeto `provider` (escolher/ordenar/ignorar
  provedores, `sort: price|latency|throughput`, `data_collection`) e devolve `usage.cost`.
  `GET /api/v1/models` diz, por modelo, preço, contexto, `supported_parameters` e os `supported_efforts`.
- **JEV está no OpenRouter**: `~typesafe/jev-latest` (modelo de *decisão*: responde `choice`,
  `score` ou sim/não com probabilidade, em 70–500 ms, ~US$0,02 por milhão de tokens de entrada,
  saída grátis) e `typesafe/jev-router` (escolhe sozinho o melhor modelo e effort para cada pedido).
  Assim, **a mesma chave do OpenRouter serve para o JEV**.

**Decisão.**
1. `LlmProvider` (Strategy) com `OpenRouterProvider` (real) e `ScriptedProvider` (testes/demo).
   Cada agente guarda `model`, `effort` e `provider_prefs` (objeto `provider` do OpenRouter), todos
   editáveis no painel. O painel lista os modelos que suportam `tools` (vindos de `/models`, com
   cache) e mostra preço e efforts aceitos. Isso evita escolher um modelo incompatível.
2. **Modelos iniciais (baratos, com tool calling, de provedores diferentes de propósito):**

   | Agente | Modelo | US$/1M (entrada/saída) | Effort | Por quê |
   |---|---|---|---|---|
   | Maestro (síntese/plano) | `deepseek/deepseek-v4.1-flash` | 0,05 / 0,48 | low | bom raciocínio por preço baixo para planejar e juntar respostas |
   | Maestro (roteamento) | `~typesafe/jev-latest` (`choice`) | ~US$ 0,000008 por decisão | — | decisão tipada e rápida: "qual especialista?" |
   | Pesquisador | `google/gemini-3.5-flash-lite` | 0,30 / 2,50 | low | contexto grande e bom em ler trechos do RAG e citar |
   | Operador | `openai/gpt-6-luna` | 0,10 / 0,50 | low | muito barato e confiável em tool calling estruturado |
   | Revisor | `anthropic/claude-haiku-5.5` | 0,10 / 0,50 | low | revisão crítica criteriosa, outro "olhar" (outra família de modelo) |

   Preços, contexto e efforts lidos de `GET /api/v1/models` em 17/12/2026, já com a chave real. Os
   preços podem mudar, e o painel sempre mostra o atual. A primeira versão desta tabela trazia preços
   estimados e o Maestro em `medium`. O catálogo real mostrou que o DeepSeek V4.1 Flash só aceita
   `none/low/high/max`. Como o harness só envia um effort aceito, o `medium` era descartado e o modelo
   usava o padrão `high`, que é mais caro. Por isso a semente passou para `low`. Os quatro modelos listam
   `tools` em `supported_parameters`. O catálogo fixo do modo `scripted` (`catalog::scripted_models`)
   copia esses valores.
3. **JEV no orquestrador (Strategy `AgentRouter`):** antes de delegar, o Maestro pergunta ao JEV um
   `choice` entre os agentes delegáveis (critérios = descrição de cada agente). Se a confiança for
   baixa ou o JEV falhar, o roteamento cai para o próprio LLM do Maestro (tool `delegate_to_agent`).
   A decisão do JEV (opção + probabilidade) vira um step `routing` no ledger.
4. Opção **"Automático (JEV Router)"** no seletor de modelo de qualquer agente: usa
   `typesafe/jev-router` como modelo, e o JEV escolhe modelo e effort por pedido.

**Por quê JEV no roteamento e não em tudo?** Roteamento é uma decisão de múltipla escolha, que é
exatamente o que o JEV faz bem (rápido, barato, saída tipada e com probabilidade). Gerar texto e
usar tools continua com modelos de chat. Isso também gera uma comparação interessante para o
relatório: JEV × LLM no roteamento (acerto, latência, custo).

**Consequências.** (+) Uma chave só (`OPENROUTER_API_KEY`). Custo por run baixíssimo e registrado
(`usage.cost`). Trocar modelo/provedor sem deploy. (−) Modelos diferentes se comportam diferente
com tools: por isso o painel só oferece modelos com `tools` e o harness valida toda entrada de tool.
(−) Os parâmetros de effort variam por modelo: o harness só envia `reasoning.effort` se o modelo
aceitar aquele valor. (−) O `typesafe/jev-router` ("Automático") escolhe modelos mais caros: no run real, escolheu
`google/gemini-4-neon` e o pedido custou ~43× o mesmo pedido no GPT-6 Luna. É uma opção, não o padrão.

**Confirmado com a chave real (17/12/2026)** (evidência em `docs/evidencias/runs-reais/`).
- **O que:** o JEV é um modelo de *decisões* e **não** usa `/chat/completions`. Nesse endpoint, o OpenRouter
  responde 400 "Use the /api/v1/decisions endpoint instead". O formato certo é
  `POST {base}/decisions` com
  `{"model":"~typesafe/jev-latest","state":"<tarefa>","questions":{"agent":{"type":"choice","instructions":"Qual agente deve executar esta tarefa?","criteria":{"<slug>":"<descrição>"}}}}`.
  A resposta traz `answers.agent = {type:"choice", choice, probabilities:{slug: p}, confidence}`, ou então
  `{type:"refusal"}`, além de `usage = {input_tokens, output_tokens, cost}`. O modelo servido foi
  `typesafe/jev-1.16-20261216`, pelo provedor `TypeSafe`.
- **Custo real:** de US$ 0,0000072 a 0,0000095 por decisão (≈ 345–390 tokens de entrada), ou seja, menos
  de 3% do custo de uma chamada do Maestro.
- **Como o código usa:** `jev_request` monta o corpo e `read_jev_choice` lê `answers.agent`. A probabilidade
  é `probabilities[choice]`, ou `confidence` se faltar. Recusa, erro HTTP (a mensagem vai junto no
  motivo), opção inválida ou confiança abaixo de `JEV_MIN_CONFIDENCE` → fallback para o LLM do Maestro.
  A `usage` do JEV (e a da pergunta extra ao LLM, quando houver) é **somada ao run pai sem contar
  iteração** e aparece no step `routing` (`cost_usd`).
- **Por que assim:** o custo do roteamento faz parte do custo do pedido. Deixá-lo de fora escondia
  justamente a comparação JEV × LLM que este ADR propõe. Contar o roteamento como iteração mudaria o
  sentido do limite do loop, que conta voltas do agente, não decisões auxiliares.

**Alternativas.** API da Anthropic direta (descartada pelo usuário), LiteLLM self-hosted (mais um
serviço), um único modelo para todos (não atende o pedido de modelos por agente).
