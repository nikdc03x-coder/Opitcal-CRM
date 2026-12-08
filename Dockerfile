# Multi-stage production build for Google Cloud Run
# Secrets are NEVER baked into this image; inject them via Cloud Run / Secret Manager.

FROM node:22-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:22-alpine AS server-builder
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0
ENV TRUST_PROXY_HOPS=1

COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev

COPY --from=server-builder /app/server/dist ./server/dist
COPY --from=server-builder /app/server/src/generated ./server/src/generated
COPY --from=server-builder /app/server/src/models/schema.prisma ./server/src/models/schema.prisma
COPY --from=client-builder /app/client/dist ./client/dist

RUN chown -R node:node /app
USER node

EXPOSE 8080
CMD ["node", "server/dist/server.js"]
