# syntax=docker/dockerfile:1.7

# ---- build: compiles the release binary (migrations and seeders are compiled into it) ----
FROM rust:1-slim-trixie AS builder
WORKDIR /app

# The ONNX Runtime that fastembed links statically is C++ built against glibc 2.38+/GCC 13+: hence
# trixie (bookworm has glibc 2.36) and libstdc++ for the linker (ADR 0009).
RUN apt-get update \
    && apt-get install -y --no-install-recommends libstdc++-14-dev \
    && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml Cargo.lock build.rs rustfmt.toml ./
COPY .cargo ./.cargo
COPY src ./src
COPY database ./database
# Scenarios and fixtures of the scripted provider are compiled in with include_str!...
COPY resources ./resources

# Cache mounts keep the crate registry and build artifacts between builds; the binary is
# copied out because the target dir only exists inside the cache...
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/app/target \
    cargo build --release --locked \
    && cp target/release/api /usr/local/bin/api

# ---- runtime: only the binary, CA certificates, the embedding model and the directories the app reads ----
FROM debian:trixie-slim AS runtime

# libstdc++6: the ONNX Runtime linked into the binary (fastembed, ADR 0009) is C++.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl libstdc++6 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --home-dir /app colmeia

WORKDIR /app
# --chown on COPY (instead of a later `chown -R`) keeps the binary in one layer, not two.
COPY --from=builder --chown=colmeia:colmeia /usr/local/bin/api /app/api
COPY --chown=colmeia:colmeia public ./public
COPY --chown=colmeia:colmeia docker-entrypoint.sh /app/docker-entrypoint.sh
RUN mkdir -p storage/app storage/logs models && chown colmeia:colmeia . && chown -R colmeia:colmeia storage models

ENV APP_ENV=production \
    APP_DEBUG=false \
    FASTEMBED_CACHE_DIR=/app/models \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8080 \
    LOG_CHANNEL=stderr

USER colmeia

# The embedding model (paraphrase-multilingual-MiniLM-L12-v2, int8 ONNX, ~250 MB) is baked into the
# image, in a directory owned by the non-root user: api and worker (same image) start offline and never
# download at runtime (ADR 0009). The download goes through a BuildKit cache mount, so a rebuild after a
# code change copies the model from the cache instead of downloading it again...
RUN --mount=type=cache,target=/tmp/fastembed-cache,uid=10001 \
    FASTEMBED_CACHE_DIR=/tmp/fastembed-cache /app/api embeddings:warm \
    && cp -a /tmp/fastembed-cache/. /app/models/

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
    CMD curl -fsS http://127.0.0.1:8080/up || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
