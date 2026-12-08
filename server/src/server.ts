// Server entry point: loads the configuration and serves the HTTP API.
import { buildApp } from './app.ts';
import { ConfigError, loadConfig, type Config } from './config.ts';

let config: Config;
try {
  config = loadConfig();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(`Configuration error: ${error.message}`);
    process.exit(1);
  }
  throw error;
}

const app = await buildApp({ logger: true });
// Host only: the full URL holds the password
app.log.info({ databaseHost: new URL(config.databaseUrl).host }, 'configuration loaded');

// Not localhost: other containers could not reach it
await app.listen({ port: config.port, host: '0.0.0.0' });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close();
  });
}
