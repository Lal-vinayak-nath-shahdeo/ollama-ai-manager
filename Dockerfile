# ─── Stage 1: Builder ────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci --ignore-scripts

COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ─── Stage 2: Runtime ────────────────────────────────────────────────────────
FROM node:20-alpine AS runtime

LABEL org.opencontainers.image.title="openproject-ai-manager"

WORKDIR /app

# Production deps only
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts

# Compiled output from builder
COPY --from=builder /app/dist ./dist

# Static assets safe to bake in (no secrets)
COPY input/ ./input/
COPY config/config.example.json ./config/config.example.json

# Secret files are NOT copied — all three are mounted as volumes at runtime:
#   /app/config/config.json          ← from GitHub Secret APP_CONFIG_JSON
#   /app/.env                        ← from GitHub Secret APP_ENV
#   /app/config/authchain-context.md ← from GitHub Secret AUTHCHAIN_CONTEXT

RUN mkdir -p output

ENV NODE_OPTIONS="--max-old-space-size=256"

CMD ["node", "dist/index.js"]