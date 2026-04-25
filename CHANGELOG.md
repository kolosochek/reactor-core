# Changelog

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
