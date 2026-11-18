import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { buildApp } from './app.js';
import { createTtlCache } from './cache.js';
import { loadConfig } from './env.js';
import { createProviders } from './providers/index.js';

const here = dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: resolve(here, '../../../.env'), quiet: true });
dotenv.config({ quiet: true });

const config = loadConfig();
const cache = createTtlCache();
const app = buildApp({
  config,
  providers: createProviders(config, cache),
  cache,
  logger: true,
});

await app.listen({ port: config.port, host: config.host });
