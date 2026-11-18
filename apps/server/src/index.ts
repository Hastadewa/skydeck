import 'dotenv/config';
import { buildApp } from './app.js';
import { createTtlCache } from './cache.js';
import { loadConfig } from './env.js';
import { createProviders } from './providers/index.js';

const config = loadConfig();
const cache = createTtlCache();
const app = buildApp({
  config,
  providers: createProviders(config, cache),
  cache,
  logger: true,
});

await app.listen({ port: config.port, host: config.host });
