# syntax=docker/dockerfile:1
# Front da Colmeia: build com Bun → Nginx servindo os arquivos estáticos na porta 3000.
# Por quê multi-stage: a imagem final só tem o Nginx + dist (~50 MB), sem Bun, node_modules ou código-fonte.
# Contexto de build: a RAIZ do monorepo (precisa de packages/contracts e do bun.lock):
#   docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=http://localhost:8080 -t colmeia-web .

FROM oven/bun:1.4-alpine AS build
WORKDIR /repo
# 1) Só manifests primeiro: a camada de dependências fica em cache enquanto o código muda.
COPY package.json bun.lock ./
# O lockfile cita todos os workspaces, então copiamos todos os package.json (são pequenos).
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
COPY e2e/package.json e2e/
RUN bun install --filter @colmeia/web
# 2) Código.
COPY packages/contracts packages/contracts
COPY apps/web apps/web
# VITE_API_URL é embutida no JS no build (o navegador chama a API direto).
ARG VITE_API_URL=http://localhost:8080
ENV VITE_API_URL=${VITE_API_URL}
WORKDIR /repo/apps/web
RUN bun run build

FROM nginx:1.29-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:3000/healthz >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
