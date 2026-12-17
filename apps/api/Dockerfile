# syntax=docker/dockerfile:1.7

# ---- build: compiles the release binary (migrations and seeders are compiled into it) ----
FROM rust:1-slim-bookworm AS builder
WORKDIR /app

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

# ---- runtime: only the binary, CA certificates and the directories the app reads ----
FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --home-dir /app colmeia

WORKDIR /app
COPY --from=builder /usr/local/bin/api /app/api
COPY public ./public
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN mkdir -p storage/app storage/logs && chown -R colmeia:colmeia /app

ENV APP_ENV=production \
    APP_DEBUG=false \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8080 \
    LOG_CHANNEL=stderr

USER colmeia
EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
    CMD curl -fsS http://127.0.0.1:8080/up || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
