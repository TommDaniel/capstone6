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
| `#rag <pergunta>` | pesquisador | RAG: `search_knowledge` + resposta que **cita trecho e fonte**; sem documento, a resposta muda (A/B) |
| `#lembrar <fato>` | qualquer | memória hard: `remember_fact` grava (mascarado, sem duplicar); sem a tool, o agente se adapta |
| `#recordar <pergunta>` | qualquer | recall automático: responde com os fatos que o harness pôs no system prompt, sem tool |
| `#memoria <consulta>` | qualquer | tool `recall_memory` sob demanda |
| `#chamado-com-contato` | operador | governança: e-mail/telefone nos argumentos de `create_ticket` ficam mascarados no ledger e na aprovação; aprovado, o ticket recebe os originais |
| `#continuar` | qualquer | memória soft entre runs: com `previous_run_id`, retoma a conversa anterior |

**Tools com efeito externo no modo scripted:** `github_search_issues` e `fetch_url` usam *fixtures* locais
quando `LLM_PROVIDER=scripted` (testes nunca dependem da internet). Com o provider real, chamam a rede de
verdade. `calculator` e `create_ticket` são sempre reais (locais).

**Por quê cenários em JSON e não mocks no código?** Ficam legíveis para o professor, servem de
documentação viva do comportamento e são reutilizados pelos testes de regressão (snapshot dos steps).

**Respostas com *templates* (fase 3).** Até a fase 2 as respostas eram **fixas por cenário**. Para provar
RAG e memória sem OpenRouter, isso não basta: a resposta precisa **mudar conforme o contexto**, senão o
teste A/B (com e sem documento) não prova nada. Agora textos e argumentos de tool aceitam *placeholders*
(`apps/api/src/harness/llm/template.rs`), preenchidos **só com o que um modelo real veria no pedido**:

| Placeholder | Valor |
|---|---|
| `{{agent}}`, `{{input}}` | slug do agente; mensagem atual do usuário |
| `{{query}}` | mensagem atual sem o gatilho (`#rag qual o prazo?` → `qual o prazo?`) |
| `{{tool.<caminho>}}` | campo do último resultado de tool (`tool.hits.0.source`, `tool.facts.0.content`) |
| `{{facts}}`, `{{facts.N}}` | fatos da seção "Fatos que você aprendeu antes" do system prompt |
| `{{previous_user}}`, `{{previous_answer}}` | a troca anterior da conversa (memória soft) |

Se algum *placeholder* do `content` não tem valor (ex.: a busca não trouxe nenhum trecho, não há fatos, não
há conversa anterior), o turno usa `content_if_unresolved`. Por isso `#rag` cita a fonte quando o documento
existe e diz "Não encontrei nada..." quando não existe, com o **mesmo cenário**.

**Por quê ler do pedido e não do banco?** Porque o objetivo é provar que o **harness colocou** o trecho, o
fato ou a conversa no contexto. Se o roteiro consultasse o banco direto, o teste passaria mesmo com o
`ContextBuilder` quebrado.

Outras mudanças: o cenário é escolhido pela **última** mensagem do usuário e o turno é contado **depois
dela** (antes: primeira mensagem e todas as respostas do assistente). Assim um run que continua uma conversa
começa o próprio roteiro do turno 1.

**Limitação consciente.** Fora desses *placeholders*, as respostas continuam fixas: o `#delegar` sempre
delega `(12*7)+3` e responde 87, seja qual for o resto do texto. Por isso os textos de exemplo do painel
descrevem exatamente o que o cenário faz. Com `LLM_PROVIDER=openrouter`, os mesmos agentes respondem ao
pedido real. O roteirizado prova o **comportamento do harness** (passos, pausas, limites, o que entra no
contexto), não a inteligência do modelo.
