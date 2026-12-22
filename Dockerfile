# API image. Build arguments let CI or a mirror supply another base image.
ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM ${NODE_IMAGE}
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The image's own unprivileged account, so a break-in does not get root.
USER node
EXPOSE 5000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD wget -qO- "http://127.0.0.1:${PORT:-5000}/api/health" || exit 1
# node runs directly, not through npm, so it receives SIGTERM and can shut down cleanly.
CMD ["node", "server.js"]
