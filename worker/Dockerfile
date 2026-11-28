# syntax=docker/dockerfile:1
# The live feed worker, bundled with esbuild into one file (ADR 0007).
# Build from the repo root, which holds the ais workspace the worker imports:
#   docker build -f worker/Dockerfile .

FROM node:22-alpine AS build
WORKDIR /app
# Every workspace manifest, so npm ci agrees with the root lockfile; only the worker's deps install.
COPY package.json package-lock.json ./
COPY ais/package.json ais/
COPY bake/package.json bake/
COPY web/package.json web/
COPY worker/package.json worker/
RUN npm ci --workspace worker --ignore-scripts --no-audit --no-fund
COPY ais/ ais/
COPY worker/ worker/
RUN npm run build --workspace worker

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build --chown=node:node /app/worker/dist/ ./
USER node
EXPOSE 8080
CMD ["node", "main.mjs"]
