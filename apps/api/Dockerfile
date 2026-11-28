# syntax=docker/dockerfile:1.7
# API de Savia. Contexto de build: raíz del monorepo.
#   docker build -f apps/api/Dockerfile -t savia-api .
# Imágenes multi-arquitectura (amd64 y arm64: Oracle Ampere incluido).

ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS pnpm
RUN npm install -g pnpm@12.23.0 && pnpm --version
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/domain/package.json packages/domain/
COPY apps/api/package.json apps/api/

# Compilación: dependencias completas y empaquetado con esbuild.
FROM pnpm AS build
RUN pnpm install --frozen-lockfile --filter "@savia/api..."
COPY packages/domain packages/domain
COPY apps/api apps/api
RUN pnpm --filter @savia/domain test && pnpm --filter @savia/api build

# Solo dependencias de producción.
FROM pnpm AS prod-deps
RUN pnpm install --frozen-lockfile --prod --filter "@savia/api..."

FROM node:${NODE_VERSION} AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=prod-deps --chown=node:node /repo/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=prod-deps --chown=node:node /repo/packages/domain ./packages/domain
COPY --from=build --chown=node:node /repo/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=node:node /repo/apps/api/dist ./apps/api/dist
USER node
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "--enable-source-maps", "dist/main.js"]
