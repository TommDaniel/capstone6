# Contexto do projeto — Colmeia

> Este documento explica **o que** estamos construindo, **para quem** e **por quê**.
> As decisões técnicas estão em [`ARQUITETURA.md`](./ARQUITETURA.md) e em [`adr/`](./adr/).
> As regras de engenharia estão em [`REGRAS.md`](./REGRAS.md).

## 1. A atividade (Capstone — Módulo 6)

Construir uma **mini-plataforma de agentes de IA** onde dá para **criar, configurar, executar e
acompanhar** agentes que têm um *harness* explícito (LLM + tools + loop + memória/conhecimento).
Não pode ser um chatbot que responde uma vez e acabou.

| Critério do professor | Como a Colmeia atende (resumo) |
|---|---|
| Harness ponta a ponta, runs com I/O/status, loop com limite | Toda execução vira um **Run** no *ledger* (banco), com cada passo gravado; loop com `max_iterations` (teto rígido = 12) |
| ≥2 tools reais com I/O estruturado | 8 tools com JSON Schema de entrada (busca na base, lembrar fato, recuperar memória, buscar URL, calculadora, ticket, issues do GitHub, delegar) |
| Memória soft + (hard ou RAG) | Soft = janela da conversa + resumo; Hard = fatos persistidos por agente; RAG = documentos ingeridos e buscados por similaridade |
| ≥2 papéis, handoff/cadeia/orquestração | 4 agentes com papéis distintos; o **Maestro** orquestra e delega (handoff) e o **Revisor** é disparado em cadeia |
| Guardrail ou HITL, limites explícitos | Guardrails de entrada e saída em cadeia + **aprovação humana** para tools sensíveis + limites de iteração, tokens e tempo |
| Código organizado, README claro, limitações honestas | Monorepo Turborepo, Clean Code, design patterns justificados, testes, README e relatório com "por quê / como" |

**Não obrigatório (e o que faremos):** cena 3D (não), STT/TTS (não), deploy cloud completo
(só Docker local + caminho para produção documentado), billing (não; citado como próximo passo,
assim como o professor comentou na aula).

## 2. O domínio: painel privado para developers gerirem agentes

**Colmeia** é um painel onde um time de desenvolvimento cria e acompanha agentes que ajudam no
dia a dia de **engenharia/ops**: responder dúvidas usando a documentação interna (RAG), consultar
issues, fazer contas de capacidade, abrir tickets.

Por que esse domínio? Porque é o que a atividade sugere primeiro ("painel privado para developers
gerirem agentes próprios") e porque ele exercita naturalmente todos os critérios: tem conhecimento
para RAG (docs internas), tem ação sensível para HITL (abrir ticket / disparar webhook) e tem
tarefas que pedem várias etapas (loop) e mais de um especialista (multi-agente).

## 3. Glossário (linguagem ubíqua)

| Termo | Significado |
|---|---|
| **Agente** | Configuração de um "trabalhador" de IA: papel, instruções (system prompt), modelo, tools permitidas, modo e limites |
| **Harness** | O "motor" que roda um agente: monta o contexto, chama o LLM, executa tools, repete (loop), aplica guardrails e grava tudo |
| **Run** | Uma execução de um agente para um pedido (input). Tem status, saída, custo e passos |
| **Step** | Cada coisa que aconteceu dentro de um Run: chamada ao LLM, chamada de tool, resultado, guardrail, aprovação, handoff |
| **Ledger** | O "livro-razão": tabelas `runs` + `run_steps`, só de inserção, que provam o que aconteceu |
| **Modo single-shot** | O agente faz **uma** chamada ao LLM (pode usar tools no máximo uma rodada) e responde |
| **Modo loop** | O agente repete pensar → usar tool → observar até terminar ou bater no teto de iterações |
| **Tool** | Função real que o agente pode chamar, com entrada e saída validadas por JSON Schema |
| **Tool sensível** | Tool que muda algo fora do sistema; exige **aprovação humana (HITL)** antes de rodar |
| **Memória soft** | Memória de curto prazo: as últimas mensagens da sessão + um resumo do que veio antes |
| **Memória hard** | Memória de longo prazo: fatos que o agente decide guardar (`remember_fact`) e que voltam em runs futuros |
| **RAG** | Busca em documentos ingeridos (chunks + embeddings em pgvector) para responder com base em fontes |
| **Handoff** | Quando um agente passa uma subtarefa para outro agente (cria um Run filho) |
| **Guardrail** | Regra automática que bloqueia, mascara ou avisa sobre entrada/saída perigosa |
| **HITL** | *Human in the loop*: o Run pausa em `awaiting_approval` até um humano aprovar ou negar |

## 4. Os agentes da Colmeia (do produto, não do desenvolvimento)

| Agente | Papel | Tools | Modo padrão |
|---|---|---|---|
| **Maestro** (orquestrador) | Entende o pedido, quebra em partes e delega aos especialistas | `delegate_to_agent`, `recall_memory` | loop (máx. 6) |
| **Pesquisador** | Responde com base na documentação interna e na web permitida, citando fontes | `search_knowledge`, `fetch_url`, `remember_fact` | loop (máx. 8) |
| **Operador** | Faz contas, consulta issues e executa ações (com aprovação humana) | `calculator`, `github_search_issues`, `create_ticket` ⚠️ | loop (máx. 8) |
| **Revisor** | Disparado em cadeia ao fim do Maestro: confere a resposta contra as fontes e as regras | nenhuma (só LLM + guardrails) | single-shot |

⚠️ = tool sensível (HITL). Além desses 4 **agentes semente** (vêm no código), o usuário pode criar
agentes novos pelo painel. Esse modelo misto é uma decisão com trade-off documentado em
[`adr/0004-agentes-mistos.md`](./adr/0004-agentes-mistos.md).

## 5. Atores

- **Developer (usuário do painel):** cria agentes, dispara runs, aprova/nega ações sensíveis,
  ingere documentos, inspeciona o ledger.
- **LLM (modelos via OpenRouter, um por agente):** decide o próximo passo dentro do harness. Ele nunca executa nada sozinho: só
  pede tools, e o harness decide se e como executar.
- **Sistemas externos:** API do GitHub (leitura), sites na lista permitida (leitura), sistema de
  tickets (simulado no banco, para não criar efeitos reais durante a correção).
