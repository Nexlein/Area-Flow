// Entry point: reads the environment, serves the HTTP API on PORT and starts the hook loop.
import { buildApp } from './app.ts';
import { createClient } from './db.ts';
import { startHooks } from './hook.ts';

const port = Number(process.env.PORT ?? 8080);
const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:8081').split(',');

const prisma = createClient();
const app = await buildApp(prisma, corsOrigins);
await app.listen({ port, host: '0.0.0.0' });
const stopHooks = startHooks(prisma, app.log);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    stopHooks();
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}
