import { Redis } from '@upstash/redis';

import { createApp } from './app';
import { gatewayModels, loadConfig } from './config';
import { UpstashStore } from './store/upstash-store';

// Production entry (Vercel, Hono preset). Models resolve through the AI Gateway with the
// deployment's OIDC token; the store is the Upstash database connected to the project.
const config = loadConfig(process.env);

const app = createApp({
  store: new UpstashStore(Redis.fromEnv({ automaticDeserialization: false })),
  clock: { now: () => Date.now() },
  config,
  models: gatewayModels(config),
});

export default app;
