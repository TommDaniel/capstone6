# ADR 0003 — Harness com loop manual

> Revisado em 17/12/2026: o LLM passou a ser acessado pelo **OpenRouter** (ver ADR 0008), não mais pela
> API da Anthropic direto. A decisão do loop manual continua igual.

**Contexto.** O critério central é o harness: execução ponta a ponta, runs com I/O/status, loop com
limite, tools reais e HITL. A aula mostrou Mastra, LangChain/LangGraph, AI SDK, CrewAI etc.

**Decisão.** Implementar o **próprio harness em Rust**, com loop manual:
`enquanto finish_reason == "tool_calls"` → executar tools → devolver `role: "tool"` → chamar de novo.
O LLM é chamado pela API *Chat Completions* do OpenRouter (formato compatível com OpenAI), usando o
cliente HTTP do próprio Laravel for Rust.

**Por quê.**
- Precisamos **gravar cada passo**, **pausar para aprovação humana** no meio do loop e **impor tetos**
  próprios. Um *runner* pronto esconderia exatamente o que a atividade quer ver.
- Frameworks TS/Python (Mastra, LangGraph, CrewAI) não encaixam numa API Rust.
- Plataformas de agentes hospedados tirariam o loop e o ledger das nossas mãos.

**Como.** `Harness::run(agent, input)` → guardrails de entrada → `ContextBuilder` → loop
{ `LlmProvider::complete` → para cada `tool_call`: validar JSON (schema) → (sensível? pausa) →
executar → mensagem `tool` } → guardrails de saída → status final. Tudo emite eventos (Observer) que
viram steps no ledger e mensagens SSE.

**Consequências.** (+) controle total, tudo explicável e testável com o `ScriptedProvider`.
(−) Mais código nosso para manter. (−) Retomar um run pausado (HITL) exige reconstruir o estado a
partir do ledger. Por isso o ledger guarda as mensagens trocadas com o LLM.

**Alternativas.** Mastra/LangGraph (outra linguagem), agentes hospedados (perde o harness
explícito), chamada única sem loop (não atende o critério).
