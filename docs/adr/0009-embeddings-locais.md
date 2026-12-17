# ADR 0009 — Embeddings locais (MiniLM multilíngue)

**Contexto.** O RAG precisa transformar texto em vetores (embeddings). O usuário escolheu rodar um
**modelo local**: `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`.

**Decisão.** Gerar embeddings **dentro da API Rust** com `fastembed` (runtime ONNX), que oferece
esse modelo pronto. Vetores de **384 dimensões** em `chunks.embedding vector(384)` com índice HNSW
(cosseno). O arquivo do modelo é baixado no *build* da imagem Docker e fica em cache (não baixa a
cada start).

**Por quê.**
- **Sem chave e sem custo** por embedding. Funciona offline depois do build.
- **Multilíngue:** nossos documentos e perguntas são em português. Esse modelo foi treinado para
  50+ idiomas e é pequeno (~120 MB), rápido em CPU.
- **Dentro da API** (e não um container Python à parte): um serviço a menos e sem rede entre
  "gerar vetor" e "salvar no banco".

**Como (ingestão → busca).** Upload de documento → divisão em *chunks* (~500 tokens, sobreposição de
50) → embedding de cada chunk → grava no pgvector. Na busca: embedding da pergunta → top-k por
cosseno → filtro por palavra-chave (híbrido) → trechos + fonte voltam para o agente.

**Consequências.** (+) RAG reprodutível nos testes (mesmo texto = mesmo vetor). (−) A imagem da API
fica maior (~+150 MB). (−) Qualidade menor que embeddings grandes via API. Para o volume de um
capstone é mais que suficiente.

**Plano B.** Se o `fastembed` não compilar no ambiente/imagem, sobe um *sidecar* Python mínimo com
`sentence-transformers` (o mesmo modelo, a mesma dimensão), sem mudar o banco nem o resto do código
(o `Embedder` é uma interface).

**Alternativas.** Voyage/OpenAI embeddings via API (exigem chave e custo), embeddings via
OpenRouter (`/api/v1/embeddings`, também pago), só busca textual do Postgres (sem similaridade semântica).
