# Changelog

## 0.3.0 - execute() returns an Idea

### Changed
- `Reactor.execute(idea)` returns a new Idea container, `{ schema, context, solution }`, in direct, batch and scenario modes (Edict 02_protocol.md:79). `schema` is the input's, `context` is a new array with the input's messages, and `solution` is the `Solution` 0.2.1 returned.
- Breaking: a caller that read `.output`, `.calls` or `.meta` off the result reads them off `.solution` now.
- New exported type `SolvedIdea = Idea & { solution: Solution }`. `Solution` stays.

## 0.2.1 - First npm release

### Changed
- The package is published as `@dkolosovsky/reactor-core`. The `@kolosochek` scope does not exist on npm. Imports, the README and the Activity template that `CrystallizationEngine` writes use the new name.
- `peerDependencies` removed. The package declared `@augceo/agent` as a peer, but no file in `src` imports it, and npm 7+ installs declared peers.
- `license` is `MIT`, with a `LICENSE` file, and `repository` points at `github.com/kolosochek/reactor-core`.

The only code change is the package name in the Activity template string.

## 0.2.0 - Activity SPI extension

### Added
- `ActivityContext.llm: LLMProvider` - Activities now receive the same `LLMProvider` that `Reactor.create({ llm })` was constructed with. Previously the LLM was reachable only through Reactor itself, not Activities.
- `Reactor.execute(idea, opts?: { signal?, onProgress? })` - opts param surfaces execution-time signal and progress sink. Optional; no consumer change required for existing callers.

### Changed
- `executeDirect`, `executeBatch`, `executeScenario` now populate `ctx` with `llm`, `signal`, and `onProgress` (the latter two were typed as optional on `ActivityContext` but never actually populated). Existing Activities that ignore these fields continue to work unchanged.

### Backward compatibility
- Activities written against 0.1.0 continue to work without modification: they read only `ctx.state`, which is unchanged.

### Breaking
- `ActivityContext.llm` is now REQUIRED (not optional). Any third-party Adapter that constructs `ActivityContext` literals in its tests (rather than invoking through `Reactor.execute`) must add an `llm: LLMProvider` field. Inside this repo, the change is type-safe.

## [0.1.0] - 2026-04-25 (unreleased)

### Added
- `Reactor.execute(idea)` with three modes (`direct` / `batch` / `scenario`); mode derived from `Idea.context` content.
- `Adapter` data shape for explicit tool / activity / domain / preset / repository / seed-lessons registration via `reactor.use(adapter)`.
- `MissingDomainError` thrown when scenario mode is dispatched without any registered domain.
- Repository SPI: `LessonsRepository`, `ExperienceRepository`, `IdeaRepository`, `PredictionsRepository`, `ToolsRepository`, all bundled under `RepositoriesProvider`.
- `InMemoryRepositories` reference implementation (idempotent upsert, append-only experience log, idea + solution persistence, prediction store, tool metrics store).
- `LLMProvider` interface (`complete({ messages, model?, temperature?, maxTokens?, jsonMode?, signal? })`) and `createOpenRouter({ apiKey, baseUrl?, defaultModel? })` reference impl mapping to OpenRouter chat-completions.
- `IdeaBuilder` and `createMeta` for fluent Idea construction; `PlanBuilder` / `Plans` / `getPlan` / `listPlans` for adapter-side preset registration.
- Sanitized core modules (no `@augceo/*` runtime dependency): `LessonsIntegration` (F1 factory), `LessonsMerger`, `ExperienceLogger` (observability log lines), `ToolEffectivenessContext` (F1 factory), `PredictionGenerator` (F1 factory + LLMProvider), `CrystallizationEngine` (class), `InsightsAggregator`, `Plan` (PlanBuilder), `PlanGenerator` (F1 factory + LLMProvider), `IntentInterpreter`, `ResultAnalyzer`, `Scenario` (types), `CapabilityMapper`, `Feasibility`, `DefaultsResolver`, `Extensions`, `SchemaValidator`, `SchemaDeriv`, `State`, `IdeaBuilder`.
- TDD test suite covering all execution modes, repository contracts, and a sanitization regression that guards `src/reactor/*.ts` against domain-leak identifiers.

### Notes
- Two `Plan` shapes coexist intentionally: the canonical `messages.ts` Plan (`title / description / calls / dataFlow`) is what `PlanMessage` wraps and what `executeBatch` consumes; the `adapter.ts` Plan (`name / steps / dependsOn`) describes adapter-registered presets retrievable via `getPlan(name)`. Presets are not directly executable through `PlanMessage` in 0.1.0 - a future helper (`reactor.runPreset`) would translate one to the other.
- `executeScenario` is intentionally minimal in 0.1.0: the LLM picks a single tool and the activity is invoked. The deeper pipeline (`IntentInterpreter` -> `CapabilityMapper` -> `PlanGenerator` -> `executeBatch`) ships as composable factories but is not wired into `execute()` yet.
