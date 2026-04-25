# @kolosochek/reactor-core

Pure Idea-executor: listens to incoming Ideas and returns Solutions. Bring your tools, activities, domain, and storage; this package brings the engine.

## Status

`v0.1.0` (unreleased). Documented design at `docs/superpowers/specs/2026-04-25-reactor-isolation-and-hhru-pipeline-design.md` (sibling repo).

## Install

```bash
npm install @kolosochek/reactor-core
```

## Concept: the Idea triplet

An **Idea** is an immutable, self-describing unit of work composed of three parts:

- **schema** - JSONSchema7 declaring the structural contract for the Idea
- **context** - array of Messages (Meta / Input / State / Plan / Data) carrying instructions, source material, and prior results
- **solution** - `null` until execution; then `{ meta, calls, output }`

Ideas are not mutated by `execute()`.

## Three execution modes

The mode is derived from the first matching message in `idea.context`:

| context contains... | mode | what happens |
|---|---|---|
| `PlanMessage` | `batch` | Walk `plan.calls` in array order, resolve `†state.X` refs in args, store outputs at `_outputPath` |
| `DataMessage` with `_call` | `direct` | Run a single registered activity for `_call._tool` |
| `InputMessage` | `scenario` | Ask the LLM to pick one tool, run it |

Each tool execution emits an `ExperienceRecord` to the `ExperienceRepository`.

## Quick start

```ts
import { Reactor, InMemoryRepositories, createOpenRouter } from '@kolosochek/reactor-core';
import type { Adapter, DataMessage, DomainContext, Idea } from '@kolosochek/reactor-core';

const llm = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY ?? '' });

const demoDomain: DomainContext = {
  type: 'domain',
  domain: 'demo',
  description: 'echo demo',
  entities: ['item'],
  actions: ['echo'],
  constraints: {},
};

const myAdapter: Adapter = {
  name: 'demo',
  version: '0.0.1',
  tools: [{ name: 'echo', description: 'echo input', category: 'processing' }],
  activities: { echo: async (input) => input },
  domain: demoDomain,
  repositories: new InMemoryRepositories(),
};

const reactor = Reactor.create({ llm });
reactor.use(myAdapter);

const call = { _tool: 'echo', x: 1 };
const dataMsg: DataMessage = { type: 'data', data: call, _call: call };
const idea: Idea = {
  schema: { type: 'object' },
  context: [dataMsg],
  solution: null,
};

const solution = await reactor.execute(idea);
console.log(solution.output); // { _tool: 'echo', x: 1 }
```

For a longer example covering all three modes (direct / batch / scenario) and experience persistence, see `src/__tests__/integration.test.ts`.

## Storage SPI

Lessons, Experience, Ideas, Predictions, and Tools persist via the `RepositoriesProvider` SPI:

- `LessonsRepository` - upsert / list / remove for `Lesson` records
- `ExperienceRepository` - append-only log of tool executions
- `IdeaRepository` - save / load / list of Ideas with metadata
- `PredictionsRepository` - save / list of `Prediction` records
- `ToolsRepository` - upsert / get / list of `ToolMetrics`

`InMemoryRepositories` is the default; production consumers inject Drizzle, REST, or other backends via `Adapter.repositories` (one provider per Reactor; subsequent providers replace with a `console.warn`).

## LLM Provider

Any `LLMProvider` implementation works. `createOpenRouter({ apiKey, baseUrl?, defaultModel? })` is the bundled reference. JSON-mode requests (`jsonMode: true`) are mapped to OpenRouter's `response_format: { type: 'json_object' }`.

## License

MIT.
