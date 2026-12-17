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
   | Maestro (síntese/plano) | `deepseek/deepseek-v4.1-flash` | 0,11 / 0,34 | medium | bom raciocínio por preço baixo para planejar e juntar respostas |
   | Maestro (roteamento) | `~typesafe/jev-latest` (`choice`) | ~0,02 / 0 | — | decisão tipada e rápida: "qual especialista?" |
   | Pesquisador | `google/gemini-3.5-flash-lite` | 0,15 / 1,25 | low | contexto grande e bom em ler trechos do RAG e citar |
   | Operador | `openai/gpt-6-luna` | 0,05 / 0,25 | low | muito barato e confiável em tool calling estruturado |
   | Revisor | `anthropic/claude-haiku-5.5` | 0,10 / 0,50 | low | revisão crítica criteriosa, outro "olhar" (outra família de modelo) |

   Preços lidos da API `/models` do OpenRouter em 17/12/2026. Podem mudar. O painel mostra o preço atual.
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
aceitar aquele valor. (−) O endpoint exato de *decisões* do JEV via OpenRouter será confirmado na
fase 1. Se não houver, usamos a API do JEV diretamente (exige chave própria da TypeSafe).

**Alternativas.** API da Anthropic direta (descartada pelo usuário), LiteLLM self-hosted (mais um
serviço), um único modelo para todos (não atende o pedido de modelos por agente).
