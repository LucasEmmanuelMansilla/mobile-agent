# Baqueano

Voice-driven accessibility assistant for Android. Baqueano operates the whole phone for people
who cannot use it with their fingers, cannot type, or cannot see the screen. They invoke it with
Android's accessibility shortcut, say what they need ("send Juan a WhatsApp saying I'm running
late", "what's on the screen?", "call my daughter"), and Baqueano does it the way a person would:
it reads the screen through the accessibility tree, acts, and verifies each step, while it speaks
what it understood, what it is doing and what it found. Anything irreversible (sending, calling,
deleting, changing a setting) is confirmed out loud first. Banking, wallet and password apps are
never operated.

> Status: **in development.** The agent loop, the LLM reasoner, on-device perception and actuation,
> the safety guard and the proxy work end to end on a real phone. Voice input/output, spoken
> confirmation and TalkBack support are next.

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
