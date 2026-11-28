import { hashPassphrase } from '../src/auth/password.js';

const passphrase = process.argv.slice(2).join(' ').trim();

if (!passphrase) {
  console.error('Pemakaian: pnpm --filter @skydeck/server auth:hash "seed phrase kamu"');
  process.exit(1);
}

console.log(await hashPassphrase(passphrase));
