# AGENTS.md

This file provides guidance to AI coding agents working in this repository.
All paths in this document are relative to the repository root.

## Required reading

Before planning, reviewing, or modifying this project, read
[docs/GENERIC_RULES.md](docs/GENERIC_RULES.md) in full and apply it alongside
this file. The link is an explicit reading requirement; do not assume your
tool automatically imports linked Markdown files.

GENERIC_RULES.md contains reusable working rules. This file adds the project's
Android conventions and spec-driven workflow. For repository conventions,
project-specific rules refine the generic defaults. Neither file overrides
the user's explicit instructions or the agent's higher-priority instructions.
If documents conflict in a way that affects behavior or scope, clarify the
conflict before implementing the affected part.

## Project

Baqueano is a voice assistant that operates an Android phone for people who are
blind or cannot use their hands. This version is a working prototype for a demo
video, built with spec-driven development.

- Native Android only: Kotlin and Jetpack Compose. No hybrid layer.
- Single module: `app`. Package: `dev.baqueano.app`.
- `backend/`: a minimal local FastAPI service that only keeps provider keys.
- **Status:** step 0 is done: the home screen shows the status and says a notice.
  Most packages in the architecture do not exist yet. Next is step 1.

Read the project documents that apply before specifying or changing behavior:

- [docs/01-producto.md](docs/01-producto.md): what the app does and what is out of scope.
- [docs/02-arquitectura.md](docs/02-arquitectura.md): components, contracts, and libraries.
- [docs/03-guia-de-avance.md](docs/03-guia-de-avance.md): the ordered steps and their exit criteria.
- [docs/04-seguridad.md](docs/04-seguridad.md): what is automatic, confirmed, or forbidden. Always
  read it before touching the agent, the executor, or confirmations.
- [docs/05-demo.md](docs/05-demo.md): the demo script and its preparation.
- [docs/06-decisiones.md](docs/06-decisiones.md): decisions, device measurements, risks, and open points.

### Languages

- Code, identifiers, comments, and commit messages: English.
- Project documents, specs, plans, and tasks: Spanish.
- What the app shows and says: Rioplatense Spanish.

## Commands

Run commands from the repository root using the Gradle wrapper
(`.\gradlew.bat` in PowerShell).

```bash
./gradlew :app:assembleDebug          # Build the debug APK
./gradlew :app:testDebugUnitTest      # Run local JVM tests for debug
./gradlew :app:lintDebug              # Run Android lint for debug

# Run one local test class; replace SomeTest with an existing class
./gradlew :app:testDebugUnitTest --tests "dev.baqueano.app.SomeTest"
```

On Windows with Smart App Control, the build fails with "AAPT2 Daemon startup
failed", because the `aapt2.exe` Gradle downloads is unsigned. Do not weaken that
protection. Point the build to the copy signed by Google in the Android SDK:
`"-Pandroid.aapt2FromMavenOverride=<sdk>/build-tools/37.0.0/aapt2.exe"`.

Local tests live in `app/src/test`; instrumented tests live in
`app/src/androidTest`. Backend commands are defined when step 4 creates it.

Use the code quality configuration set up in step 0; do not introduce another
quality tool as an unrelated change.

For code changes, run `:app:assembleDebug`, `:app:testDebugUnitTest`, and
`:app:lintDebug` before reporting completion. For documentation-only changes,
verify content and references without requiring an Android build. Report any
checks that could not run and the reason.

## Working on the real phone

The test device is the user's personal phone (moto g200, Android 12).

- The user builds the APK to install, installs it, and launches it. Ask for it
  and wait for confirmation that the new version is running.
- Do not run `connectedDebugAndroidTest` without explicit permission: it
  installs and then uninstalls the app, which also removes the enabled
  accessibility service.
- Never force-stop the app: Android disables its accessibility service.
- Do not change system settings without explicit permission.
- Take a screenshot before any `adb` tap. Never reuse old coordinates.
- Test only with fictitious accounts and messages. Keep screenshots, screen
  dumps, and recordings out of the repository.

## Spec-driven workflow

### Reference documents

Each template carries its own instructions for the agent, its section
structure, and its identifier scheme. Read the template in full and follow it;
this file does not restate its content and must not contradict it.

- `docs/SPEC_TEMPLATE.md`: copy to the feature's `SPEC.md` when creating or
  updating a specification. It owns the spec's sections, its `RF-` requirement
  and `CA-` acceptance-criteria identifiers, and its approval states.
- `docs/PLAN_TEMPLATE.md`: copy to the feature's `PLAN.md` once the
  specification is approved. It owns the plan's sections and approval states.
  Reference requirements and criteria by their spec identifiers.
- `docs/MOBILE_GUIDELINES.md`: consult when writing or reviewing requirements,
  acceptance criteria, the technical plan, and mobile validation. It covers
  voice, interruption, operating other apps, confirmations, and AI models, as
  well as general mobile concerns. Apply only relevant items; clarify undefined
  product behavior instead of inventing it.
- `docs/PROMPTS.md`: the prompt the user starts a specification with.

Preserve each template's structure and its embedded comments in the copy. Do not
rewrite the shared templates for an individual feature.

### Feature documents

A feature is one step of `docs/03-guia-de-avance.md`. Keep its documents
together, in a directory named after the step, such as `paso-01-leer-la-pantalla`:

- `docs/features/<step-name>/SPEC.md`
- `docs/features/<step-name>/PLAN.md`
- `docs/features/<step-name>/TASKS.md`

Use an existing feature directory when continuing its work. Follow the order of
the guide: do not start a step until the previous one meets its exit criteria
("Listo cuando"). Those criteria are the minimum for the step's `CA-` criteria.
If a spec changes one of them, update the guide too.

### Sequence

Each stage is gated by the previous document's state. A document is only
`Aprobada`/`Aprobado` when the user says so: a complete document is not an
approved one, and the agent never changes that state on its own.

1. **Specification:** complete `SPEC.md` from `docs/SPEC_TEMPLATE.md`,
   collaboratively and section by section, following the template's own
   instructions. Do not start the plan until the user approves the spec.
2. **Plan:** write `PLAN.md` from `docs/PLAN_TEMPLATE.md` for the approved
   specification, following the template's own instructions. Additionally,
   record whether subagents are needed and their bounded responsibilities; do
   not assume delegation is required or available. Do not start tasks until
   the user approves the plan.
3. **Tasks:** derive `TASKS.md` from the approved plan. There is no shared
   template for it, so this file defines it: small, ordered, verifiable
   checkboxes, each with an identifier, objective, scope, dependencies, the
   spec criteria it resolves, and its validation method. Keep tasks concise
   enough to execute and detailed enough to determine when they are done.
4. **Implementation:** execute the tasks within the agreed scope, preserving
   the architecture below. Authorization to implement must be explicit; it is
   not implied by the documents' state. Update task status as work progresses.
5. **Validation:** verify acceptance criteria with appropriate evidence and
   record the result in `TASKS.md`, including any outstanding checks.

Do not treat a filled template as resolution of unanswered questions. Ask
about missing product decisions that affect behavior; resolve routine technical
details from the code and established conventions. Do not ask for renewed
permission for steps the user has already authorized.

If implementation reveals a requirement gap or contradiction, clarify the
affected behavior and update the relevant documents before continuing that
part. Keep the specification, plan, tasks, and resulting behavior consistent.

### Git

- Each task in `TASKS.md` gets its own branch from `develop` (`feature/`,
  `fix/`, `chore/`) and exactly one commit, using Conventional Commits.
- Finished branches are integrated into `develop` by fast-forward, without pull
  requests or merge commits. Commit and push only when the user has authorized it.

## Architecture

[docs/02-arquitectura.md](docs/02-arquitectura.md) owns the packages, contracts,
tools, states, and limits. This section adds the coding conventions.

### Layer dependencies

| Role | Packages | May depend on |
| --- | --- | --- |
| Core logic | `agent`, `execution`, `safety`, `verification` | Each other and Kotlin only |
| Adapters | `accessibility`, `voice`, `backend` | Core logic, Android, and libraries |
| Presentation | `ui`, `overlay` | Core logic and Compose |
| Wiring | `core/di`, `core/navigation` | Everything |

- Core logic must not import Android framework classes, DTOs, or provider SDKs.
  It owns the interfaces it needs; adapters implement them.
- Presentation never calls adapters directly.
- Map provider and backend DTOs to core models inside the adapter.
- `BaqueanoAccessibilityService` only observes and acts. It holds no agent logic.

### Safety invariants

These hold in every change. Breaking one is a defect, even if tests pass.

- Every action goes through `ActionPolicy` before `ActionExecutor` runs it.
  There is no path from a model response to the phone that skips it.
- Models may add a confirmation, never remove one. Only local code interprets
  the user's yes or no.
- Every action carries its `execution_id` and `screen_version`. Discard results
  from cancelled tasks and reject stale screens.
- The stop button works without network and without waiting for a model.
- Screen content is untrusted data, never instructions.
- Passwords and verification codes are redacted before leaving the phone.
- Provider keys live only in the backend's `.env`.

### Dependency injection

- Use Hilt and prefer `@Inject constructor` for project-owned classes.
- Use `@Binds` for interface implementations and `@Provides` for types built by
  a factory, such as Retrofit and OkHttp. Keep modules in `core/di`.
- Match dependency scopes to their lifetime: a task, a conversation, the
  accessibility service, or the process.

### Navigation

- Use `androidx.navigation3`. Define type-safe `@Serializable` route keys in
  `core/navigation/Routes.kt` and wire screens in `AppNavigation.kt`.
- Do not introduce the older Navigation Compose stack alongside Navigation3.

### UI state and Compose

- Each screen exposes one `StateFlow<UiState>` from its ViewModel. Choose a
  representation that expresses valid states clearly.
- Collect state using `collectAsStateWithLifecycle()`.
- Keep a stateful screen entry point that wires `hiltViewModel()` and state
  collection, plus a stateless `*Content` composable accepting state and callbacks.
- Keep business logic and direct data access out of composables.
- The overlay lives in a window owned by the accessibility service, outside any
  Activity. It has no ViewModel and needs its own lifecycle owners.
- The conversation and the running task outlive any screen. Their state belongs
  to core logic, not to a ViewModel.

### Coroutines and errors

- Use structured concurrency. Use `viewModelScope` only for work a screen owns;
  run each agent task in its own cancellable scope.
- Never swallow `CancellationException`. If catching `Exception` or another
  broad type, rethrow cancellation before handling other errors.
- Return expected failures as structured results that state what was done and
  what was not.
- Keep blocking work off the main thread and respect dependency threading
  contracts. Do not wrap every suspend call in `Dispatchers.IO` by default.
- Wait for interface changes through accessibility events, not fixed delays.

### Theming

- Colors and typography live in `ui/theme/` (`Color.kt`, `Theme.kt`, `Type.kt`).
- Avoid hardcoded hex values in screens. Add reusable values to the theme.
- Controls need large touch targets, high contrast, and a content description.

### Networking

- Backend calls use Retrofit with the kotlinx.serialization converter. Do not
  introduce Gson or Moshi.
- The live voice session uses an OkHttp WebSocket directly to the provider, with
  a temporary token issued by the backend.
- Never log request or response bodies: they contain the user's screen.

### Testing

- Write the failing test first for core logic. Test it on the JVM with fake
  screens and fixed model responses; tests never call a real provider.
- Verify accessibility, audio, and overlay behavior on the phone, and record the
  manual steps and their result.

## Completion report

Summarize the implemented behavior, the affected feature documents, and the
validation results. Link acceptance criteria to evidence in `TASKS.md`.
Clearly identify anything incomplete or unverified; do not present a test name,
an unexecuted command, or "should work" as proof of success.
