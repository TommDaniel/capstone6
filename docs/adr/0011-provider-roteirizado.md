# ADR 0011 — `ScriptedProvider`: LLM roteirizado para testes e modo demo

**Contexto.** Testes (unitários, regressão, E2E) e a demonstração sem chave precisam de um "LLM"
**determinístico**: mesma entrada → mesmas chamadas de tool → mesma saída.

**Decisão.** `LLM_PROVIDER=scripted` usa o `ScriptedProvider`, que lê **cenários** em JSON
(`apps/api/resources/scenarios/*.json`). Cada cenário tem:
- `match`: slug do agente + um gatilho no texto do input (ex.: contém `"#ticket"`), avaliado em ordem;
- `turns`: lista de respostas do "LLM", uma por iteração. Cada resposta tem `content` e/ou `tool_calls`
  (nome + argumentos), e opcionalmente `usage` fictício.
Um cenário **padrão** por agente responde algo coerente quando nenhum gatilho casa. O roteador também tem a
versão roteirizada (`ScriptedRouter`: escolhe pelo gatilho ou por palavras-chave).

**Cenários mínimos** (cada um cobre um critério do professor):
| Gatilho | Agente | O que prova |
|---|---|---|
| (padrão) | qualquer | single-shot simples |
| `#calc` | operador | loop com tool `calculator` (2 iterações) |
| `#ticket` | operador | HITL: `create_ticket` pausa → aprovar/negar → continua |
| `#issues` | operador | tool `github_search_issues` (resposta de fixture no modo scripted) |
| `#fetch` | pesquisador | `fetch_url` em domínio permitido e bloqueio de domínio fora da lista |
| `#loop-infinito` | operador | pede tools para sempre → `limit_reached` (iterations) |
| `#delegar` | maestro | roteamento → handoff para operador → resposta final → cadeia para revisor |
| entrada com injeção/segredo | qualquer | guardrail de entrada bloqueia (`blocked`) |
| `#vazar-pii` | pesquisador | guardrail de saída mascara e-mail/CPF |

**Tools com efeito externo no modo scripted:** `github_search_issues` e `fetch_url` usam *fixtures* locais
quando `LLM_PROVIDER=scripted` (testes nunca dependem da internet). Com o provider real, chamam a rede de
verdade. `calculator` e `create_ticket` são sempre reais (locais).

**Por quê cenários em JSON e não mocks no código?** Ficam legíveis para o professor, servem de
documentação viva do comportamento e são reutilizados pelos testes de regressão (snapshot dos steps).

**Limitação consciente.** No modo roteirizado as respostas são **fixas por cenário**: o `#delegar` sempre
delega `(12*7)+3` e responde 87, seja qual for o resto do texto. Por isso os textos de exemplo do painel
descrevem exatamente o que o cenário faz. Com `LLM_PROVIDER=openrouter`, os mesmos agentes respondem ao
pedido real. O roteirizado prova o **comportamento do harness** (passos, pausas, limites), não a
inteligência do modelo.
