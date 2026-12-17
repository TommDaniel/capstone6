-- Por quê: a extensão pgvector precisa existir antes das migrations criarem colunas vector(384).
CREATE EXTENSION IF NOT EXISTS vector;
-- Banco separado para os testes automatizados (não suja os dados de desenvolvimento).
CREATE DATABASE colmeia_test OWNER colmeia;
\c colmeia_test
CREATE EXTENSION IF NOT EXISTS vector;
