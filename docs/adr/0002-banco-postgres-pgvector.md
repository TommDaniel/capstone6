# ADR 0002 — PostgreSQL + pgvector

**Contexto.** Precisamos de ledger transacional (runs/steps), memória hard, fila de jobs e busca
vetorial para RAG. A aula citou Pinecone, Weaviate e pgvector.

**Decisão.** Um único **PostgreSQL 17 com pgvector** (`pgvector/pgvector:pg17`), que também é o
banco padrão do Laravel for Rust. Fila de jobs no próprio banco (driver `database`).

**Por quê.** Um serviço só para subir no Docker, transações ACID entre "grava step" e "grava
chunk", e o professor pode inspecionar tudo com SQL. Para o volume de um capstone, pgvector com
índice HNSW sobra.

**Consequências.** (+) simples, local, sem conta em SaaS. (−) Em escala grande, busca vetorial
dedicada (Pinecone/Weaviate) e fila dedicada (Redis/SQS/Kafka) seriam melhores. Isso está no
"caminho para produção" do README.

**Alternativas.** Pinecone (SaaS, exige conta), Weaviate (mais um container), SQLite + sqlite-vec
(sem concorrência real).
