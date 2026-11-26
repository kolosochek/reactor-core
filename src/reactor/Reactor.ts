// src/reactor/Reactor.ts
// Skeleton from Plan A T21. Composes adapters into a single execution surface.
// execute() implementations: T22 (direct), T23 (batch via PlanMessage canon),
// T24 (scenario) - to land.

import type {
  Adapter,
  Tool,
  Activity,
  ActivityContext,
  Plan,
  DomainContext,
  ExperienceOutcome,
  Idea,
  IdeaMeta,
  Solution,
  SolvedIdea,
  RepositoriesProvider,
  LLMProvider,
  Lesson,
  ProgressEvent,
} from '../types/index.js';
import { isDataMessage, isInputMessage, isMetaMessage, isPlanMessage } from '../types/index.js';
import type { PlanCall } from '../types/messages.js';
import { InMemoryRepositories } from '../repositories/index.js';

type ExecutionMode = 'direct' | 'batch' | 'scenario';

type ExecOpts = {
  signal?: AbortSignal;
  onProgress?: (event: ProgressEvent) => void;
};

const STATE_PREFIX = '†state.';

export class MissingDomainError extends Error {
  constructor(
    message = 'Scenario mode requires a registered domain. Call reactor.use(adapter) with adapter.domain set.',
  ) {
    super(message);
    this.name = 'MissingDomainError';
  }
}

/** DEV-1779 — the Idea a run returns: the input's schema, a new context container with its messages, the solution. */
const solvedIdea = (idea: Idea, solution: Solution): SolvedIdea => ({
  schema: idea.schema,
  context: [...idea.context],
  solution,
});

const FALLBACK_META = (): IdeaMeta => ({
  domain: '',
  path: '',
  version: '',
  branches: [],
  createdAt: new Date().toISOString(),
});

function makeExperienceId(): string {
  return `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readStatePath(state: Record<string, unknown>, dottedPath: string): unknown {
  const segments = dottedPath.split('.');
  let node: unknown = state;
  for (const seg of segments) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[seg];
  }
  return node;
}

function resolveStateRefs(value: unknown, state: Record<string, unknown>): unknown {
  if (typeof value === 'string' && value.startsWith(STATE_PREFIX)) {
    return readStatePath(state, value.slice(STATE_PREFIX.length));
  }
  if (Array.isArray(value)) {
    return value.map((v) => resolveStateRefs(v, state));
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = resolveStateRefs(v, state);
    }
    return out;
  }
  return value;
}

function extractCallArgs(call: PlanCall): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(call)) {
    if (k === '_tool' || k === '_outputPath') continue;
    args[k] = v;
  }
  return args;
}

export interface ReactorConfig {
  llm: LLMProvider;
  verbose?: boolean;
  maxIterations?: number;
}

export class Reactor {
  private tools = new Map<string, { tool: Tool; adapter: string }>();
  private activities = new Map<string, Activity>();
  private domains = new Map<string, DomainContext>();
  private plans = new Map<string, Plan>();
  private repositories: RepositoriesProvider = new InMemoryRepositories();
  private adaptersWithRepos = new Set<string>();
  private adapters: Adapter[] = [];

  private constructor(private readonly config: ReactorConfig) {}

  static create(config: ReactorConfig): Reactor {
    return new Reactor(config);
  }

  use(adapter: Adapter): this {
    for (const tool of adapter.tools) {
      if (this.tools.has(tool.name)) {
        throw new Error(`Tool name collision: ${tool.name} (adapter ${adapter.name})`);
      }
      this.tools.set(tool.name, { tool, adapter: adapter.name });
    }
    for (const [name, activity] of Object.entries(adapter.activities)) {
      this.activities.set(name, activity);
    }
    if (adapter.domain !== undefined) {
      this.domains.set(adapter.name, adapter.domain);
    }
    if (adapter.plans !== undefined) {
      for (const plan of adapter.plans) {
        this.plans.set(plan.name, plan);
      }
    }
    if (adapter.repositories !== undefined) {
      if (this.adaptersWithRepos.size > 0) {
        console.warn(
          `Repository override: ${adapter.name} replaces ${[...this.adaptersWithRepos].join(', ')}`,
        );
      }
      this.repositories = adapter.repositories;
      this.adaptersWithRepos.add(adapter.name);
    }
    if (adapter.seedLessons !== undefined && adapter.seedLessons.length > 0) {
      void this.seedLessonsAsync(adapter.seedLessons);
    }
    this.adapters.push(adapter);
    return this;
  }

  hasTool(name: string): boolean {
    return this.tools.has(name);
  }

  getRepositories(): RepositoriesProvider {
    return this.repositories;
  }

  getDomain(name: string): DomainContext | undefined {
    return this.domains.get(name);
  }

  getActivity(toolName: string): Activity | undefined {
    return this.activities.get(toolName);
  }

  getPlan(name: string): Plan | undefined {
    return this.plans.get(name);
  }

  getConfig(): ReactorConfig {
    return this.config;
  }

  /**
   * Runs the Idea in the mode its context names (direct, batch or scenario) and returns a new Idea, a `SolvedIdea`: the
   * input's `schema`, a copy of its `context` array (the same messages, a new array) and the `solution` the run produced.
   * The input Idea is not mutated and keeps `solution: null` (Edict 02_protocol.md:79).
   */
  async execute(
    idea: Idea,
    opts?: ExecOpts,
  ): Promise<SolvedIdea> {
    const mode = this.detectMode(idea);
    const execOpts = opts ?? {};
    if (mode === 'direct') return this.executeDirect(idea, execOpts);
    if (mode === 'batch') return this.executeBatch(idea, execOpts);
    if (mode === 'scenario') return this.executeScenario(idea, execOpts);
    throw new Error(`Unknown execution mode: ${mode as string}`);
  }

  private detectMode(idea: Idea): ExecutionMode {
    for (const msg of idea.context) {
      if (isPlanMessage(msg)) return 'batch';
      if (isDataMessage(msg) && msg._call !== undefined) return 'direct';
      if (isInputMessage(msg)) return 'scenario';
    }
    throw new Error(
      'Cannot detect Idea execution mode: context has no plan, input, or data._call message',
    );
  }

  private async executeDirect(
    idea: Idea,
    execOpts: ExecOpts,
  ): Promise<SolvedIdea> {
    const dataMsg = idea.context.find(isDataMessage);
    if (dataMsg === undefined || dataMsg._call === undefined) {
      throw new Error('Direct mode requires a DataMessage with _call');
    }
    const call = dataMsg._call;
    const toolName = call._tool;
    const activity = this.activities.get(toolName);
    if (activity === undefined) {
      throw new Error(`Tool "${toolName}" is not registered (no activity)`);
    }

    const startedAt = Date.now();
    const ctx: ActivityContext = {
      state: {},
      llm: this.config.llm,
      signal: execOpts.signal,
      onProgress: execOpts.onProgress,
    };
    const output = await activity(call, ctx);
    const durationMs = Date.now() - startedAt;

    await this.appendExperience(toolName, call, output, 'success', durationMs);

    const metaMsg = idea.context.find(isMetaMessage);
    return solvedIdea(idea, {
      meta: metaMsg?.meta ?? FALLBACK_META(),
      calls: [call],
      output,
    });
  }

  private async executeBatch(
    idea: Idea,
    execOpts: ExecOpts,
  ): Promise<SolvedIdea> {
    const planMsg = idea.context.find(isPlanMessage);
    if (planMsg === undefined) {
      throw new Error('Batch mode requires a PlanMessage');
    }
    const plan = planMsg.plan;

    const state: Record<string, unknown> = {};
    const executedCalls: PlanCall[] = [];

    for (const call of plan.calls) {
      const toolName = call._tool;
      const activity = this.activities.get(toolName);
      if (activity === undefined) {
        throw new Error(`Tool "${toolName}" is not registered (no activity)`);
      }

      const rawArgs = extractCallArgs(call);
      const resolvedArgs = resolveStateRefs(rawArgs, state) as Record<string, unknown>;

      const startedAt = Date.now();
      let output: unknown;
      try {
        const ctx: ActivityContext = {
          state,
          llm: this.config.llm,
          signal: execOpts.signal,
          onProgress: execOpts.onProgress,
        };
        output = await activity(resolvedArgs, ctx);
      } catch (err) {
        const durationMs = Date.now() - startedAt;
        const message = err instanceof Error ? err.message : String(err);
        await this.appendExperience(
          toolName,
          resolvedArgs,
          { error: message },
          'failure',
          durationMs,
        );
        throw err;
      }
      const durationMs = Date.now() - startedAt;

      await this.appendExperience(toolName, resolvedArgs, output, 'success', durationMs);

      if (call._outputPath !== undefined) {
        const key = call._outputPath.startsWith(STATE_PREFIX)
          ? call._outputPath.slice(STATE_PREFIX.length)
          : call._outputPath;
        state[key] = output;
      }

      executedCalls.push({ ...call, ...resolvedArgs });
    }

    const metaMsg = idea.context.find(isMetaMessage);
    return solvedIdea(idea, {
      meta: metaMsg?.meta ?? FALLBACK_META(),
      calls: executedCalls,
      output: state,
    });
  }

  private async executeScenario(
    idea: Idea,
    execOpts: ExecOpts,
  ): Promise<SolvedIdea> {
    if (this.domains.size === 0) throw new MissingDomainError();

    const inputMsg = idea.context.find(isInputMessage);
    if (inputMsg === undefined) {
      throw new Error('Scenario mode requires an InputMessage');
    }

    const toolList = [...this.tools.values()]
      .map(({ tool }) => `- ${tool.name}: ${tool.description}`)
      .join('\n');
    const sysPrompt = `You select one tool from this list to handle the user request. Respond with JSON: {"tool": "<name>", "input": <object>}.\n\nTools:\n${toolList}`;

    const userContent =
      typeof inputMsg.input === 'string' ? inputMsg.input : JSON.stringify(inputMsg.input);

    const resp = await this.config.llm.complete({
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userContent },
      ],
      jsonMode: true,
    });

    const parsed = JSON.parse(resp.content) as {
      tool?: unknown;
      input?: unknown;
    };
    if (typeof parsed.tool !== 'string') {
      throw new Error('LLM scenario response missing string "tool" field');
    }
    const toolName = parsed.tool;
    const activity = this.activities.get(toolName);
    if (activity === undefined) {
      throw new Error(`LLM selected unregistered tool: ${toolName}`);
    }

    const callInput =
      parsed.input !== null && typeof parsed.input === 'object'
        ? (parsed.input as Record<string, unknown>)
        : {};

    const startedAt = Date.now();
    const ctx: ActivityContext = {
      state: {},
      llm: this.config.llm,
      signal: execOpts.signal,
      onProgress: execOpts.onProgress,
    };
    const output = await activity(callInput, ctx);
    const durationMs = Date.now() - startedAt;

    await this.appendExperience(toolName, callInput, output, 'success', durationMs);

    const metaMsg = idea.context.find(isMetaMessage);
    return solvedIdea(idea, {
      meta: metaMsg?.meta ?? FALLBACK_META(),
      calls: [{ _tool: toolName, ...callInput }],
      output,
    });
  }

  private async appendExperience(
    toolName: string,
    input: unknown,
    output: unknown,
    outcome: ExperienceOutcome,
    durationMs: number,
  ): Promise<void> {
    await this.repositories.experience.append({
      id: makeExperienceId(),
      toolName,
      input,
      output,
      outcome,
      durationMs,
      createdAt: new Date().toISOString(),
    });
  }

  private async seedLessonsAsync(seeds: Lesson[]): Promise<void> {
    for (const lesson of seeds) {
      await this.repositories.lessons.upsert(lesson);
    }
  }
}
