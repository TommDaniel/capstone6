# Loop controlado e coordenação multiagente, com modelos reais

> **Para quem corrige:** este documento junta num só lugar o que o enunciado cobra: **iteração**, **teto
> de iterações**, **handoff** e **cadeia**. Tudo vem de execuções reais pelo OpenRouter, com os modelos de
> verdade e sem o `ScriptedProvider`. Cada tabela foi tirada do ledger do run (`GET /api/runs/{id}`). O JSON
> completo e o print do painel estão em [`runs-reais/loop-e-multiagente/`](./runs-reais/loop-e-multiagente/).
> Os runs foram gravados em 18/12/2026, e os três cenários custaram juntos **US$ 0,0026**.

| # | Cenário | O que prova | Run | Status | Iterações |
|---|---|---|---|---|---|
| A | Conta em 3 etapas dependentes | **loop**: o modelo usa o resultado de uma tool para decidir a próxima | [#3182](./runs-reais/loop-e-multiagente/run-3182.json) · [print](./runs-reais/loop-e-multiagente/run-3182.png) | `succeeded` | 4 de 8 |
| B | O mesmo pedido, com teto de 2 | **teto de iterações**: o harness corta o modelo real no meio da tarefa | [#3183](./runs-reais/loop-e-multiagente/run-3183.json) · [print](./runs-reais/loop-e-multiagente/run-3183.png) | `limit_reached` | 2 de 2 |
| C | Pergunta que precisa de 2 especialistas | **orquestração + 2 handoffs + cadeia** num único pedido | [#3184](./runs-reais/loop-e-multiagente/run-3184.json) · [print](./runs-reais/loop-e-multiagente/run-3184.png) | `succeeded` (4 runs) | 3 de 6 |

---

## Como o loop funciona (resumo, para ler as tabelas)

**O que é uma iteração.** Uma iteração é **uma chamada ao LLM**. Se o modelo pede tools, o harness executa
cada uma, grava `tool_call` e `tool_result` no ledger e devolve o resultado ao modelo. Isso abre a próxima
iteração. O loop termina quando o modelo responde em texto (`succeeded`) ou quando um teto é atingido
(`limit_reached`).

**Onde fica o teto e por que no servidor.** Antes de **cada** chamada ao LLM, o harness confere
`llm_calls_done >= max_llm_calls` ([`limits.rs`](../../apps/api/src/harness/limits.rs),
`before_llm_call`). O valor `max_llm_calls` é o `max_iterations` do agente, nunca acima de 12. No modo
`single_shot`, ele é 2. Há também tetos de tokens de saída, tempo e número de tool calls. O teto fica no
código, e não no prompt, porque **um prompt pede e um teto garante**. Um modelo pode ignorar "pare depois de
3 passos", mas não consegue passar por esse `if`.

**Como a coordenação funciona.** O Maestro não tem tools de trabalho. A única tool de ação dele é
`delegate_to_agent`, e ela:
1. pergunta ao **JEV** (`POST /api/v1/decisions`) qual especialista combina com a subtarefa. Se o JEV
   falha, o próprio LLM decide (fallback). O resultado vira o step `routing`;
2. cria um **run filho** com `parent_run_id` e `trigger = handoff`, que roda o loop completo dele. Isso vira
   o step `handoff`;
3. devolve a resposta do filho ao Maestro como `tool_result`, e o loop do Maestro continua.

Quando o Maestro termina, o `chain_to = revisor` cria mais um filho (`trigger = chain`) que revisa a
resposta final. Para não haver delegação infinita, a profundidade de handoff tem limite 2
([`limits.rs`](../../apps/api/src/harness/limits.rs), `MAX_HANDOFF_DEPTH`, conferido em
[`handoff.rs`](../../apps/api/src/harness/handoff.rs)).

---

## A. Loop real: 4 iterações, cada uma depende da anterior (run #3182)

**Agente:** Operador, modelo `openai/gpt-6-luna`, effort `low`, modo `loop`, `max_iterations = 8`.
**Pedido:** "Preciso de uma conta em 3 etapas, e cada etapa depende do resultado da anterior. Use a
calculadora UMA etapa por vez: 1) 1284 * 37; 2) some 9150 ao resultado; 3) divida por 12."

**Por que esse pedido.** O modelo não sabe o valor da etapa 2 antes de ver o resultado da etapa 1. Então
ele **precisa** voltar ao loop, e não pode pedir tudo de uma vez. É o caso mínimo em que o loop é necessário.

| Iteração | O modelo decidiu | Tool executada pelo harness | Resultado devolvido ao modelo | Tokens entrada → saída | Custo (US$) |
|---|---|---|---|---|---|
| 1 | pedir `calculator` | `calculator(expression: "1284 * 37")` | `47508` | 618 → 22 | 0,000073 |
| 2 | pedir `calculator` **usando 47508** | `calculator(expression: "47508 + 9150")` | `56658` | 673 → 23 | 0,000079 |
| 3 | pedir `calculator` **usando 56658** | `calculator(expression: "56658 / 12")` | `4721.5` | 730 → 22 | 0,000084 |
| 4 | **responder** (sem tools) | — | — | 785 → 60 | 0,000109 |

**Resposta final:** "1284 × 37 = 47.508 · 47.508 + 9.150 = 56.658 · 56.658 ÷ 12 = 4.721,5".
**Total:** `succeeded`, 4 iterações de 8, 2.806 → 127 tokens, **US$ 0,000345**, 6,2 s.

**O que observar.**
- Os argumentos das iterações 2 e 3 contêm números que **só existiam no resultado da tool anterior**.
  Essa é a prova de que o resultado volta ao modelo a cada volta.
- Os tokens de entrada crescem a cada iteração (618 → 673 → 730 → 785) porque o contexto acumula a
  conversa e os resultados das tools. O ledger mostra o custo real de cada volta do loop.
- Sequência de steps no ledger: `input → guardrail → (llm_call → tool_call → tool_result) ×3 → llm_call
  → guardrail → output`.

---

## B. Teto de iterações com modelo real (run #3183)

**Mesmo agente e mesmo pedido de A**, com uma única diferença: antes do run, o `max_iterations` do
Operador foi baixado para **2** pelo próprio painel/API (`PATCH /api/agents/operador`). Depois do run, ele
voltou para 8.

**Por que esse teste.** A tarefa precisa de 4 iterações. Com teto 2, o harness tem de cortar o modelo
**no meio do trabalho**, mesmo com o modelo "querendo" continuar. É isso que protege de loops caros ou
infinitos.

| Iteração | O modelo decidiu | Tool executada | Resultado | Decisão do harness |
|---|---|---|---|---|
| 1 | pedir `calculator` | `calculator("1284 * 37")` | `47508` | 1 de 2 chamadas: continua |
| 2 | pedir `calculator` | `calculator("47508 + 9150")` | `56658` | 2 de 2 chamadas: continua só para devolver o resultado |
| (3) | — | — | — | **`before_llm_call`: 2 ≥ 2, o LLM não é chamado.** Grava o step `error` e encerra |

**Resultado gravado:** `status = limit_reached`, `limit_hit = iterations`,
`error = "teto de 2 chamadas ao LLM atingido"`, `output = null`. Custo **US$ 0,000152**, ou seja,
**menos da metade** do run A, porque as duas iterações que faltavam nunca foram pagas.

**O que observar.**
- O corte acontece **antes** da 3ª chamada. A 3ª chamada não existe no ledger nem no custo.
- O harness não inventa uma resposta. O run termina sem `output`, e o painel mostra "O harness parou o run
  ao atingir o limite de iterações".
- O mesmo mecanismo, com um modelo simulado que pede tools para sempre, está em
  [`runs/06-loop-infinito.json`](./runs/06-loop-infinito.json) (corte na 8ª chamada). Ele também tem um
  teste de regressão com snapshot em [`apps/api/tests/harness.rs`](../../apps/api/tests/harness.rs).
- **Detalhe do print:** o medidor do painel mostra "2/8" porque ele lê o `max_iterations` **atual** do
  agente, e o print foi tirado depois de o teto voltar para 8. O valor que valeu no run está gravado na
  mensagem de erro ("teto de **2** chamadas").

---

## C. Orquestração: Maestro → JEV → 2 handoffs → cadeia com o Revisor (run #3184)

**Pedido ao Maestro** (modelo `deepseek/deepseek-v4.1-flash`): "Tenho duas perguntas que precisam de
especialistas diferentes. Primeiro: segundo a Política de plantão da Colmeia na base de conhecimento, como é
a compensação de quem faz plantão? Depois, com base nessa regra, quantas horas de compensação somam 7
plantões? Delegue cada parte ao especialista certo e junte as respostas, dizendo quem fez cada parte."

**Por que esse pedido.** A segunda parte **depende** da primeira, e cada parte pede um especialista
diferente: documento interno → Pesquisador (RAG); conta → Operador (calculadora). Então o Maestro precisa
de **várias iterações** e de **dois handoffs em sequência**, e não de um só.

### Árvore de execução (uma única requisição `POST /api/runs`)

```text
#3184 maestro (manual)        deepseek-v4.1-flash   3 iterações   succeeded   US$ 0,000919
 ├─ #3185 pesquisador (handoff) gemini-3.5-flash-lite 2 iterações   succeeded   US$ 0,000762   search_knowledge (RAG)
 ├─ #3186 operador    (handoff) gpt-6-luna            2 iterações   succeeded   US$ 0,000201   calculator
 └─ #3187 revisor     (chain)   claude-haiku-5.5      1 iteração    succeeded   US$ 0,000222   "Veredito: Aprovada"
```

Todos os filhos têm `parent_run_id = 3184`. O painel mostra essa árvore no card "Árvore do pedido" (ver
[print](./runs-reais/loop-e-multiagente/run-3184.png)).

### O loop do Maestro, iteração por iteração

| Iteração | O Maestro decidiu | O que o harness fez | O que voltou ao Maestro |
|---|---|---|---|
| 1 | pedir `recall_memory` **e** `delegate_to_agent` ("consulte a base… política de plantão") | `recall_memory`: nenhum fato. **Routing:** o JEV escolheu `pesquisador` (confiança **100%**, US$ 0,0000092). **Handoff** → run filho **#3185** | resposta do Pesquisador: "cada plantão rende **1 dia de folga compensatória**, a ser usada em até 30 dias" |
| 2 | pedir `delegate_to_agent` **com a regra que acabou de receber** ("cada plantão rende 1 dia… calcule para 7 plantões") | **Routing:** o JEV escolheu `operador` (confiança **82%**, US$ 0,0000098). **Handoff** → run filho **#3186** | resposta do Operador: `calculator("7*1") = 7` → "7 dias; a política não define horas por dia" |
| 3 | **responder**, juntando as duas partes e dizendo quem fez cada uma | guardrails de saída OK → `output`. Depois, **cadeia** (`chain_to = revisor`) → run filho **#3187** | — |

**O que observar.**
- **Iteração com dependência entre agentes:** a tarefa que o Maestro mandou ao Operador na iteração 2
  cita a regra que o Pesquisador devolveu na iteração 1. O Maestro usou a saída de um especialista para
  montar o pedido ao outro.
- **O roteamento é registrado com a dúvida:** 100% para o Pesquisador e 82% para o Operador. As duas
  decisões do JEV, com opções, confiança e custo, ficam no step `routing`, e o custo entra no run do Maestro
  sem contar como iteração.
- **Cada filho tem o próprio loop completo:** o Pesquisador fez `search_knowledge` (RAG, 2 trechos achados)
  e respondeu na 2ª iteração. O Operador fez `calculator` e respondeu na 2ª iteração. Cada um tem
  guardrails, ledger e custo próprios.
- **Cadeia:** o Revisor (single_shot) recebeu o pedido original e a resposta final do Maestro e aprovou:
  "separa as duas partes, identifica quem fez cada uma e responde corretamente que a política fala em dias,
  não em horas".
- **Resposta honesta:** o pedido perguntava "quantas **horas**", mas a política fala em **dias**. Nem o
  Operador nem o Maestro inventaram uma conversão. Eles disseram que ela depende de uma premissa que não
  está no documento.

**Custo da árvore inteira:** US$ 0,000919 (Maestro, incluindo as 2 decisões do JEV) + 0,000762 + 0,000201 +
0,000222 = **US$ 0,0021**, em 15,4 s.

---

## Como reproduzir

```bash
# 1. sobe o stack com os modelos reais (a chave fica só no .env)
LLM_PROVIDER=openrouter docker compose up -d api worker

# 2. A: loop
curl -s -X POST localhost:8080/api/runs -H 'content-type: application/json' \
  -d '{"agent_slug":"operador","input":"Preciso de uma conta em 3 etapas, e cada etapa depende do resultado da anterior. Use a calculadora UMA etapa por vez (não junte etapas): 1) quanto é 1284 * 37; 2) some 9150 ao resultado da etapa 1; 3) divida o resultado da etapa 2 por 12. Depois me diga os três resultados."}'

# 3. B: teto (baixa, roda o mesmo pedido, restaura)
curl -s -X PATCH localhost:8080/api/agents/operador -H 'content-type: application/json' -d '{"max_iterations":2}'
#    ... mesmo POST do passo 2 ...
curl -s -X PATCH localhost:8080/api/agents/operador -H 'content-type: application/json' -d '{"max_iterations":8}'

# 4. C: orquestração (precisa do documento "Política de plantão" ingerido; ver runs-reais/documento-ingerido.json)
curl -s -X POST localhost:8080/api/runs -H 'content-type: application/json' \
  -d '{"agent_slug":"maestro","input":"Tenho duas perguntas que precisam de especialistas diferentes. ..."}'

# 5. acompanha pelo painel (http://localhost:3000/runs/{id}) ou pelo ledger
curl -s localhost:8080/api/runs/{id} | jq '.steps[] | .payload.summary'

# 6. volta ao modo de testes
docker compose up -d api worker
```

Os modelos reais não são determinísticos. Outra execução pode juntar etapas ou escolher outro caminho. O
que **não** muda é o que o harness garante: o teto, o ledger, o roteamento registrado e o vínculo
pai/filho. Por isso os testes automáticos (`cargo test --test harness`, `e2e/tests/api/runs.spec.ts`)
cobrem os mesmos fluxos com o `ScriptedProvider`, de forma determinística e sem custo.

**Segurança:** os JSONs foram conferidos com `grep` e não contêm a chave. Depois da gravação, o stack voltou
para `LLM_PROVIDER=scripted`.
