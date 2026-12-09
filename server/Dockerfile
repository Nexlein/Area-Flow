# Server and migration images, built from the repository root (the workspaces share its lockfile).
# The Prisma CLI lives in the build and migrate stages only, never in the server image (ADR 0004).

# Every dependency, dev included, to run prisma generate and migrate
FROM node:26.13-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
# --ignore-scripts: the root prepare script needs git; prisma generate runs below
RUN npm ci --workspace server --ignore-scripts --no-fund --no-audit
COPY server/prisma.config.ts server/
COPY server/prisma server/prisma
RUN npm exec --workspace server -- prisma generate

# One-shot: applies pending migrations, then exits (compose service migrate)
FROM build AS migrate
WORKDIR /app/server
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# The server: production dependencies and the generated client, no CLI. Last, so the default target.
FROM node:26.13-alpine AS server
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY server/package.json server/
# --omit=optional too: @prisma/client lists the CLI as an optional peer, so the lockfile marks the CLI
# and its tree devOptional, which --omit=dev alone keeps
RUN npm ci --workspace server --omit=dev --omit=optional --ignore-scripts --no-fund --no-audit
COPY server/src server/src
COPY --from=build /app/server/src/generated server/src/generated
USER node
EXPOSE 8080
CMD ["node", "server/src/server.ts"]
