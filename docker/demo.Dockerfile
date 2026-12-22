# API and MongoDB in one container, for hosting the demo on a free plan that has no database.
# The sample data is rebuilt at every start and anything else is lost. With MONGO_URI set, the
# bundled database is not started and this behaves like the normal image.
ARG NODE_IMAGE=node:22-bookworm-slim
ARG MONGO_IMAGE=mongo:7

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM ${MONGO_IMAGE}
ENV NODE_ENV=production
COPY --from=deps /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN mkdir -p /var/lib/farm-demo && chown mongodb:mongodb /var/lib/farm-demo
USER mongodb
EXPOSE 5000
ENTRYPOINT []
CMD ["bash", "docker/demo-start.sh"]
