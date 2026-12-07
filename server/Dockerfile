# Server image: Node 26 runs the TypeScript sources directly, with production dependencies only. Built from the repository root (npm workspaces share its lockfile).
FROM node:26.13-alpine
WORKDIR /app
ENV NODE_ENV=production

# Dependencies first, so editing a source file does not reinstall them; scripts skipped (the root one configures git hooks)
COPY package.json package-lock.json ./
COPY server/package.json server/
RUN npm ci --workspace server --omit=dev --ignore-scripts --no-fund --no-audit

COPY server/src server/src

# The image's unprivileged user: a flaw in the server does not get root in the container
USER node
EXPOSE 8080
CMD ["node", "server/src/server.ts"]
