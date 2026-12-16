/**
 * Creates invitation codes in the proxy's Upstash database.
 *
 *   vercel env pull            # once, at the repo root: brings KV_REST_API_* into .env.local
 *   pnpm --filter @baqueano/proxy invite --uses 1 --count 3
 *
 * Codes are printed once and stored only as SHA-256 digests.
 */
import { parseArgs } from 'node:util';

import { Redis } from '@upstash/redis';

import { createInvitation, generateInvitationCode } from '../src/auth/invitations';
import { UpstashStore } from '../src/store/upstash-store';

const { values } = parseArgs({
  options: {
    uses: { type: 'string', default: '1' },
    count: { type: 'string', default: '1' },
  },
});

const uses = Number(values.uses);
const count = Number(values.count);
if (!Number.isInteger(uses) || uses < 1 || !Number.isInteger(count) || count < 1 || count > 50) {
  throw new Error('--uses must be >= 1 and --count between 1 and 50');
}

const store = new UpstashStore(Redis.fromEnv({ automaticDeserialization: false }));

for (let i = 0; i < count; i++) {
  const code = generateInvitationCode();
  await createInvitation(store, { code, maxUses: uses });
  console.log(code);
}
console.error(`${count} invitation(s), ${uses} use(s) each.`);
