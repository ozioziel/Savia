# syntax=docker/dockerfile:1.7
# Web de Savia: build estático con Vite servido por Nginx, que además reenvía /api a la API.
# Contexto de build: raíz del monorepo.
#   docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=/ -t savia-web .
# Las variables VITE_* quedan dentro del JS público: NUNCA pongas secretos aquí (solo claves
# públicas como la anon key de Supabase o la clave pública de Pollar).

ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS build
RUN npm install -g pnpm@12.23.0
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/domain/package.json packages/domain/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter "@savia/web..."
COPY packages/domain packages/domain
COPY apps/web apps/web
ARG VITE_API_URL=/
ARG VITE_SOLANA_RPC=https://api.devnet.solana.com
ARG VITE_SOLANA_PROGRAM_ID=
ARG VITE_SOLANA_MINT=
ARG VITE_DEMO_SELLER_WALLET=
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_ANON_KEY=
ARG VITE_POLLAR_API_KEY=
ENV VITE_API_URL=$VITE_API_URL VITE_SOLANA_RPC=$VITE_SOLANA_RPC VITE_SOLANA_PROGRAM_ID=$VITE_SOLANA_PROGRAM_ID \
    VITE_SOLANA_MINT=$VITE_SOLANA_MINT VITE_DEMO_SELLER_WALLET=$VITE_DEMO_SELLER_WALLET \
    VITE_SUPABASE_URL=$VITE_SUPABASE_URL VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY VITE_POLLAR_API_KEY=$VITE_POLLAR_API_KEY
RUN pnpm --filter @savia/web build

FROM nginx:1.29-alpine AS runtime
# Las plantillas de /etc/nginx/templates se procesan con envsubst al arrancar.
COPY deploy/nginx/web.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
ENV API_UPSTREAM=api:3000 CSP_CONNECT_EXTRA=""
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/healthz || exit 1
