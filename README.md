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

**Windows notes.** Native builds need SDK CMake ≥ 3.31 (`sdkmanager "cmake;3.31.6"`): the
default 3.22.1 ships a ninja that fails on paths longer than 260 characters. The
`with-windows-native-toolchain` config plugin wires it (and `sdk.dir`) into `local.properties`
automatically. pnpm uses `nodeLinker: hoisted` because CMake loops on pnpm's junction layout.

Workflow: gitflow (`master` releases, `develop` integration), one task per branch, Conventional
Commits.
