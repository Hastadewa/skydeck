import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createAccountStore } from './accounts/store.js';
import { buildApp } from './app.js';
import { createTtlCache } from './cache.js';
import { loadConfig } from './env.js';
import { createProviders } from './providers/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = resolve(here, '../../../.env');

dotenv.config({ path: envFile, quiet: true });
dotenv.config({ quiet: true });

const config = loadConfig();
const cache = createTtlCache();
const accounts = createAccountStore(config);
const app = buildApp({
  config,
  accounts,
  envFile,
  providers: createProviders(config, cache, accounts),
  cache,
  logger: true,
});

await app.listen({ port: config.port, host: config.host });
