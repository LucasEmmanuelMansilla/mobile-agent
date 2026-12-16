# Baqueano

Autonomous Android agent that operates third-party apps through the accessibility tree.
Give it a high-level goal by text or voice ("find the 3 cheapest wireless headphones with free
shipping on Mercado Libre and save them to a Keep note") and it plans, acts, and verifies each step
on its own, showing its reasoning in a floating overlay with an always-visible kill switch.

> Status: **Phase 0 — foundations.** Nothing runnable yet.

## Architecture at a glance

- **`packages/core`**: agent engine in pure TypeScript (hexagonal, no React Native deps). The
  Plan-Execute-Verify loop is a pure reducer `step(state, event) → { state, effects }`; a runtime
  interprets effects against ports (perception, actuation, LLM, memory, …).
- **`apps/mobile`**: Expo (CNG + dev client) app with a local Kotlin module (`agent-os`):
  AccessibilityService for perception/actuation, Compose overlay, notification listener.
- **`apps/proxy`**: thin LLM gateway (Hono + AI SDK + Vercel AI Gateway), invite-based access.
  Prompts are built on the device; the proxy maps logical tiers (`fast`, `smart`, `vision`,
  embeddings) to models, enforces per-device rate limits and daily token quotas, and never
  persists prompt content. API v1 (contract in `packages/protocol`):
  `POST /v1/auth/redeem`, `POST /v1/generate` (JSON or SSE), `POST /v1/embed`, `GET /v1/quota`.

## Development

Requirements: Node ≥ 22, pnpm 12, JDK 17, Android SDK, a device running Android 11+.

```sh
pnpm install
pnpm lint
pnpm test
```

Run the app on a connected device (first build takes a few minutes):

```sh
pnpm --filter @baqueano/mobile android   # build + install the dev client
pnpm --filter @baqueano/mobile start     # Metro
```

**Proxy.** Vercel project `baqueano-proxy` (root directory `apps/proxy`, Hono preset). The build
bundles `src/index.ts` with esbuild so workspace packages are inlined; storage is Upstash Redis
from the Vercel Marketplace and models go through the AI Gateway with the deployment's OIDC
token. Tiers are overridable per environment (`MODEL_FAST`, `MODEL_SMART`, `MODEL_VISION`,
`MODEL_EMBED`; limits: `DAILY_TOKEN_LIMIT`, `REQUESTS_PER_MINUTE`, `MAX_OUTPUT_TOKENS`,
`DEVICE_TOKEN_TTL_DAYS`).

```sh
vercel env pull                                        # once, at the repo root
pnpm --filter @baqueano/proxy invite --uses 1 --count 3  # print new invitation codes
vercel deploy --prod                                   # from the repo root
```

**Windows notes.** Set `ANDROID_HOME` and install SDK CMake ≥ 3.31
(`sdkmanager "cmake;3.31.6"`): the default 3.22.1 ships a ninja that fails on paths longer than
260 characters. The `with-windows-cmake` config plugin points `cmake.dir` at it automatically.
pnpm uses `nodeLinker: hoisted` because CMake loops on pnpm's junction layout.

Workflow: gitflow (`master` releases, `develop` integration), one task per branch, Conventional
Commits.
