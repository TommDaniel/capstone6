# ADR 0012 — Memória hard/soft e RAG no harness

**Contexto.** A fase 3 pede três efeitos observáveis (ARQUITETURA §4): o agente lembra de um fato aprendido
num run anterior (memória hard), retoma uma conversa anterior (memória soft) e responde citando a
documentação interna, com resposta diferente quando o documento não existe (RAG, teste A/B). Tudo tem de
ficar no ledger e ser testável sem OpenRouter.

## Decisões

**1. Recall automático de fatos no início do run (e não só pela tool).**
- *O que:* antes da primeira chamada ao LLM, o harness busca até **3** fatos do agente com similaridade
  ≥ **0,3** com o pedido, põe numa seção "Fatos que você aprendeu antes" do system prompt e grava o step
  `memory` (`operation: "recall"`). Sem fato relevante, **não** grava step.
- *Por quê:* depender de o modelo lembrar de chamar `recall_memory` deixa o efeito aleatório (modelos baratos
  esquecem). Recall automático com N pequeno custa poucos tokens e torna "um run de amanhã usa um fato de
  hoje" garantido. A tool `recall_memory` continua para buscas sob demanda.
- *Por quê não gravar step vazio:* o ledger é evidência; um passo "nenhum fato" em todo run polui a linha
  do tempo e mudaria os snapshots dourados das fases anteriores sem informação nova.
- *Limiares:* medidos com o modelo real. Frases sem relação: 0,05–0,2; relacionadas: 0,5+.

**2. Fatos são mascarados antes de gravar e não se duplicam.**
- *O que:* `remember_fact` e `POST /api/memories` passam o texto por `redact` (PII: e-mail, CPF, telefone;
  segredos: chaves, tokens, `senha: ...`) **antes** do embedding e da gravação. Se já existe fato do mesmo
  agente com similaridade ≥ **0,92**, nada é gravado (a tool devolve `saved: false`; o endpoint, 422).
- *Por quê:* memória de longo prazo é o lugar onde um vazamento dura para sempre e volta em todo prompt.
  0,92 fica acima de "às sextas" × "às segundas" (0,89, fatos diferentes!) e abaixo de uma paráfrase (0,95).

**3. Memória soft entre runs por `runs.previous_run_id`, reconstruída do ledger.**
- *O que:* um run pode continuar a conversa de um run anterior **do mesmo agente** e **já terminado** (senão
  422). O harness segue a cadeia `previous_run_id` (até 20 runs) e monta a conversa só com o ledger: step
  `input` vira mensagem do usuário, step `output` vira resposta do agente. As últimas N mensagens
  (`SOFT_MEMORY_WINDOW`, padrão 6) entram na íntegra; as mais antigas viram um **resumo extrativo** (a
  primeira frase de cada, sem LLM) na seção "Conversa anterior (resumo)" do system prompt. Grava o step
  `memory` (`operation: "soft_window"`).
- *Por quê só `input`/`output` (e não os `tool_call`/`tool_result` antigos):* a resposta final já carrega o
  que importa e passou pelos guardrails de saída. Mandar *tool calls* antigas obrigaria a manter pares
  `tool_call`/`tool` válidos dentro da janela (cortar no meio quebra o formato OpenAI) e gastaria tokens.
- *Por quê resumo extrativo e não um LLM resumindo:* determinístico, de graça, testável por snapshot e sem
  uma segunda chamada que poderia falhar ou alucinar.
- *Por quê exigir run terminado:* o ledger de um run terminado não muda; então a janela reconstruída é
  sempre a mesma (inclusive quando o run novo pausa para HITL e é retomado: a janela é recalculada e dá o
  mesmo resultado; os fatos são relidos do próprio ledger).
- *Por quê um link e não uma tabela `conversations`:* um campo resolve, não duplica dados, e a cadeia
  aparece no JSON do `Run` (`previous_run_id`) para o painel.

**4. Documento com *prompt injection* ou segredo é recusado na ingestão (422), não "marcado".**
- *O que:* `POST /api/knowledge/documents` roda a cadeia de guardrails `GuardrailChain::document()`
  (`secrets` em modo bloqueio + `prompt_injection`). Se bloquear: 422 em `content`, nada é gravado.
- *Por quê rejeitar:* um documento é conteúdo externo que entra no contexto de **todos** os agentes com
  `search_knowledge`, em runs futuros. Marcar e servir mesmo assim exigiria que cada consumidor tratasse a
  marca; recusar na porta mantém a base limpa e dá retorno imediato a quem ingeriu. O custo (um documento
  legítimo que *fala sobre* prompt injection é recusado) é aceitável aqui e está documentado. PII não
  bloqueia: documentos internos podem ter contatos; o guardrail de saída mascara na resposta.

**5. Busca híbrida com score 0..1.**
- *O que:* pgvector traz os `top_k × 4` chunks mais próximos por cosseno; cada um ganha
  `+0,2 × (fração das palavras-chave da pergunta presentes no trecho)`; o score é limitado a 1, resultados
  abaixo de 0,3 são descartados e os `top_k` melhores voltam. A tool e o endpoint usam a mesma função.
- *Por quê híbrida:* embeddings pequenos "borram" termos exatos (códigos, nomes de produto); o bônus de
  palavra-chave devolve a vantagem ao trecho que tem o termo, sem perder a busca por sentido (a pergunta
  "em quanto tempo devolvem o dinheiro" acha "prazo para pedir reembolso" com score 0,75 sem palavra em comum).

## Consequências
(+) Os três efeitos são observáveis no ledger (`retrieval`, `memory/recall|remember|soft_window`) e provados
por testes com o `ScriptedProvider` (ADR 0011) e snapshots dourados. (+) Nada de LLM extra para memória.
(−) O resumo extrativo é simples: perde nuances das mensagens antigas. (−) Limiares fixos foram medidos com
poucos exemplos; com outro modelo de embeddings precisam ser recalibrados. (+) **Nenhum dado pessoal ou segredo no ledger, nem nos argumentos de tool:** o harness aplica `redact` a
todo texto dos argumentos gravados nos steps `llm_call` e `tool_call`, à saída gravada no `tool_result` e aos
argumentos mostrados ao humano na aprovação (`GET /api/approvals`). A **execução** usa os argumentos
originais: na mesma passada eles estão em memória; depois de uma pausa HITL vêm da linha da `approvals`
(fora do ledger), não do ledger mascarado. O cenário `#chamado-com-contato` e um teste de regressão provam
isso (o ledger não tem o e-mail; o ticket aberto tem). (−) Se o mesmo turno tiver outras tool calls depois
da que pausou, elas são retomadas a partir do ledger, ou seja, com os argumentos já mascarados.

**Alternativas.** Só a tool `recall_memory` (efeito aleatório); resumir a conversa com LLM (custo, não
determinístico); guardar a conversa numa tabela própria (duplica o ledger); marcar documentos suspeitos em vez
de recusar (cada consumidor teria de tratar a marca).
