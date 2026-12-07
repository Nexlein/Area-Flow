# Server image, built from the repository root (the workspaces share its lockfile).
FROM node:26.13-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY server/package.json server/
# --ignore-scripts: the root prepare script needs git
RUN npm ci --workspace server --omit=dev --ignore-scripts --no-fund --no-audit

COPY server/src server/src

USER node
EXPOSE 8080
CMD ["node", "server/src/server.ts"]
