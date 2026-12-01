# Server image: Node 26 runs the TypeScript sources directly; migrations are applied at start.
FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npx prisma generate
EXPOSE 8080
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.ts"]
