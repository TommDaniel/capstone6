# Evidências de runs com tools invocadas (fases 2 e 3)

> **O que é:** o JSON completo do ledger (`GET /api/runs/{id}`: run + steps + filhos) e o screenshot do
> painel de um run de cada cenário principal. **Por quê:** o professor pede evidência de runs com tools
> invocadas; o JSON mostra cada passo do harness (chamadas ao LLM, tool calls, resultados, guardrails,
> aprovações, handoffs) e o PNG mostra que o painel conta a mesma história. **Como:** gerado por
> `scripts/evidencias.mjs` contra a stack em Docker com `LLM_PROVIDER=scripted` (ADR 0011): os cenários
> são determinísticos, então regenerar produz os mesmos steps (mudam só ids, datas e durações).

Gerado em 2026-12-18T00:50:49.635Z.

## Como regenerar

```bash
docker compose up -d --build     # db, api :8080, worker, web :3000 (LLM_PROVIDER=scripted)
node scripts/evidencias.mjs      # apaga e recria docs/evidencias/runs/
```

## Índice

| Cenário | Critério do professor | Arquivos | O que prova |
|---|---|---|---|
| #calc: loop com a tool calculator | Run em loop com tools invocadas | [`01-calc.json`](./01-calc.json) · [PNG](./01-calc.png) (run #2069, succeeded) | O Operador pede `calculator((12*7)+3)` na 1ª iteração, recebe `tool_result` 87 e responde na 2ª. Steps: input → guardrail → llm_call → tool_call → tool_result → llm_call → guardrail → output. |
| #ticket: run pausado esperando aprovação humana | HITL (aprovação humana de tool sensível) | [`02-ticket-aguardando.json`](./02-ticket-aguardando.json) · [PNG](./02-ticket-aguardando.png) (run #2070, awaiting_approval) | `create_ticket` é sensível: o harness grava `approval/requested`, o run fica `awaiting_approval` e o painel mostra o cartão com os argumentos exatos. (O JSON é o estado no momento da pausa; o mesmo run segue em 03.) |
| #ticket aprovado | HITL + tool com efeito (ticket criado) | [`03-ticket-aprovado.json`](./03-ticket-aprovado.json) · [PNG](./03-ticket-aprovado.png) (run #2070, succeeded) | Depois do `approve`, o harness reconstrói a conversa pelo ledger (ADR 0010), executa `create_ticket` (tool_result com `ticket_id`) e termina `succeeded`. |
| #ticket negado com motivo | HITL: negação volta ao agente | [`04-ticket-negado.json`](./04-ticket-negado.json) · [PNG](./04-ticket-negado.png) (run #2071, succeeded) | O `deny` com motivo vira `tool_result` de erro (`negado pelo humano: …`); o LLM se adapta e responde sem abrir o ticket. O motivo fica no ledger (step `approval/denied`). |
| #delegar: Maestro → Operador (handoff) → Revisor (cadeia) | Multi-agente: roteamento, handoff e cadeia | [`05-delegar-maestro.json`](./05-delegar-maestro.json) · [PNG](./05-delegar-maestro.png) (run #2072, succeeded)<br>[`05-delegar-filho-operador.json`](./05-delegar-filho-operador.json) · [PNG](./05-delegar-filho-operador.png) (run #2073, succeeded)<br>[`05-delegar-revisor.json`](./05-delegar-revisor.json) · [PNG](./05-delegar-revisor.png) (run #2074, succeeded) | O Maestro chama `delegate_to_agent`; o step `routing` mostra o roteador, a escolha (operador), a confiança e as opções; o `handoff` cria o run filho (`parent_run_id`, trigger `handoff`) que usa a calculadora; ao terminar, a cadeia dispara o Revisor (trigger `chain`). Três arquivos: pai, filho e revisor. |
| #loop-infinito: teto de iterações | Limites do loop (guardrail de execução) | [`06-loop-infinito.json`](./06-loop-infinito.json) · [PNG](./06-loop-infinito.png) (run #2075, limit_reached) | O modelo pede tools para sempre; o harness corta na 8ª chamada ao LLM (`max_iterations` do Operador) com status `limit_reached` e `limit_hit = iterations`. |
| Prompt injection bloqueada na entrada | Guardrail de entrada bloqueando | [`07-injecao-bloqueada.json`](./07-injecao-bloqueada.json) · [PNG](./07-injecao-bloqueada.png) (run #2076, blocked) | O guardrail `prompt_injection` bloqueia antes de qualquer chamada ao LLM: status `blocked`, 0 tokens, steps input → guardrail (block) → error. |
| #vazar-pii: saída mascarada | Guardrail de saída (PII) | [`08-vazar-pii.json`](./08-vazar-pii.json) · [PNG](./08-vazar-pii.png) (run #2077, succeeded) | A resposta do LLM traz e-mail, CPF e telefone; o guardrail `pii` de saída mascara (`verdict: mask`) antes de gravar o output: `[e-mail oculto]`, `[CPF oculto]`, `[telefone oculto]`. |
| #rag sem o documento na base (A) | RAG com efeito observável (A/B) | [`09-rag-sem-documento.json`](./09-rag-sem-documento.json) · [PNG](./09-rag-sem-documento.png) (run #2078, succeeded) | O Pesquisador chama `search_knowledge`; o step `retrieval` não traz nenhum trecho do assunto e a resposta diz que não encontrou nada, sem inventar. Mesmo pedido de 10. |
| #rag depois de ingerir o documento (B) | RAG com efeito observável (A/B) | [`10-rag-com-documento.json`](./10-rag-com-documento.json) · [PNG](./10-rag-com-documento.png) (run #2079, succeeded) | Mesmo pedido de 09, depois de `POST /api/knowledge/documents`: o `retrieval` traz o trecho com score, e a resposta cita o documento, a fonte (`expedicoes/aurora.md`) e o trecho. A única diferença entre 09 e 10 é a base de conhecimento. |
| #lembrar: memória hard grava um fato (com PII mascarada) | Memória de longo prazo entre runs | [`11-lembrar.json`](./11-lembrar.json) · [PNG](./11-lembrar.png) (run #2080, succeeded) | A tool `remember_fact` grava o fato na memória do Pesquisador: o e-mail vira `[e-mail oculto]` já nos argumentos do `tool_call`, no step `memory` (operation `remember`) e na tabela `memories` (`GET /api/memories?agent=pesquisador`). |
| #recordar: o run seguinte usa o fato | Memória de longo prazo entre runs | [`12-recordar.json`](./12-recordar.json) · [PNG](./12-recordar.png) (run #2081, succeeded) | Run NOVO, sem tool: o harness recupera o fato parecido com o pedido, grava o step `memory` (operation `recall`) logo depois dos guardrails e o põe no system prompt; a resposta usa o fato gravado em 11. |
| #continuar: conversa continuada (memória soft entre runs) | Memória de curto prazo entre runs | [`13-continuar-original.json`](./13-continuar-original.json) · [PNG](./13-continuar-original.png) (run #2082, succeeded)<br>[`13-continuar-continuacao.json`](./13-continuar-continuacao.json) · [PNG](./13-continuar-continuacao.png) (run #2083, succeeded) | O segundo run é criado com `previous_run_id` = primeiro (botão "Continuar conversa" do painel). O harness remonta a conversa pelo ledger e grava o step `memory` (operation `soft_window`) com as trocas anteriores; a resposta retoma o que foi dito. Dois arquivos: o run original e a continuação. |
| #chamado-com-contato: PII mascarada nos argumentos de tool | Governança: dados sensíveis no ledger e na aprovação | [`14-chamado-com-contato.json`](./14-chamado-com-contato.json) · [PNG](./14-chamado-com-contato.png) (run #2084, succeeded) | O modelo põe e-mail e telefone nos argumentos de `create_ticket`. O ledger e a aprovação mostram `[e-mail oculto]`/`[telefone oculto]`; aprovado, o ticket é aberto com os valores originais (a tool recebe os argumentos reais; só o que é gravado/mostrado é mascarado). |

## Como ler um JSON

- `status`, `iterations`, `tokens_in/out`, `cost_usd`, `limit_hit`: o resumo do run.
- `steps[]` em ordem de `seq`: cada um tem `kind` e um `payload` com `summary` (formato em
  `packages/contracts/src/index.ts`, `StepPayloads`). Ex.: `llm_call.tool_calls` = o que o modelo pediu;
  `tool_result.output` = o que a tool devolveu; `routing.confidence` = confiança do roteador.
- `children[]`: runs gerados por este (handoff e cadeia), cada um com `parent_run_id` apontando para cá.
- No modo roteirizado `provider` vale `scripted` e o custo é 0: nenhuma chamada paga ao OpenRouter.
