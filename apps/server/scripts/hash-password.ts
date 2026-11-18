import { hashPassword } from '../src/auth/password.js';

const password = process.argv[2];

if (!password) {
  console.error('Pemakaian: pnpm --filter @skydeck/server auth:hash "passwordmu"');
  process.exit(1);
}

console.log(await hashPassword(password));
