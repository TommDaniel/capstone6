# ADR 0010 — Runs executam em fila (worker) e retomam após aprovação

**Contexto.** Um run pode levar dezenas de segundos (várias chamadas ao LLM + tools) e pode **pausar**
esperando um humano (HITL). Não dá para segurar a requisição HTTP aberta esse tempo todo.

**Decisão.**
- `POST /api/runs` grava o run como `queued`, enfileira o job `ExecuteRun { run_id }` e responde **202**
  na hora. O front abre o SSE `GET /api/runs/{id}/events` para acompanhar.
- Um **worker** (`cargo run -- queue:work`, serviço `worker` no Compose, fila no Postgres, driver
  `database` do Laravel for Rust) executa o harness.
- **Pausa (HITL):** ao encontrar uma tool sensível, o harness grava a `approval` (`pending`), o step
  `approval/requested`, muda o run para `awaiting_approval` e **termina o job**. Nada fica preso em memória.
- **Retomada:** `POST /api/approvals/{id}/approve|deny` grava a decisão e enfileira `ResumeRun { run_id }`.
  O harness **reconstrói a conversa a partir do ledger** (steps `input`, `llm_call`, `tool_result`), executa a
  tool (se aprovada) ou devolve um resultado de erro "negado pelo humano: motivo", e continua o loop.
- **Handoff:** `delegate_to_agent` cria um run filho (`trigger = handoff`, `parent_run_id`) e o executa
  **dentro do mesmo job**, de forma síncrona e com o limite de profundidade 2. O resultado do filho vira o
  `tool_result` do pai. **Cadeia:** ao terminar com sucesso, se `chain_to` existir, enfileira o run do Revisor
  (`trigger = chain`) com a saída do pai como entrada.
- **Ao vivo:** o worker e a API são processos diferentes, então o SSE faz *polling* do ledger (a cada ~300 ms,
  lendo `seq > último`). É simples, sobrevive a reinício, e o ledger já é a fonte da verdade.
  Alternativa futura: `LISTEN/NOTIFY` do Postgres.

**Por quê.** Pausar e retomar a partir do ledger prova que o ledger é **completo** (dá para reconstruir o
estado só com ele) e deixa o sistema resistente a reinícios. Fila no Postgres = nenhum serviço novo.

**Consequências.** (+) HTTP rápido, HITL de qualquer duração, reinício seguro. (−) O SSE tem latência de
até ~300 ms. (−) Handoff síncrono dentro do job do pai deixa o job do Maestro mais longo (aceitável aqui).
Em produção: workers escaláveis + Redis/SQS (o framework já suporta).
