// src/reactor/Reactor.ts
// Skeleton from Plan A T21. Composes adapters into a single execution surface.
// execute() implementations land in T22 (direct), T23 (batch), T24 (scenario).

import type {
  Adapter,
  Tool,
  Activity,
  Plan,
  DomainContext,
  Idea,
  IdeaMeta,
  Solution,
  RepositoriesProvider,
  LLMProvider,
  Lesson,
} from '../types/index.js';
import { isDataMessage, isInputMessage, isMetaMessage, isPlanMessage } from '../types/index.js';
import { InMemoryRepositories } from '../repositories/index.js';

type ExecutionMode = 'direct' | 'batch' | 'scenario';

const FALLBACK_META = (): IdeaMeta => ({
  domain: '',
  path: '',
  version: '',
  branches: [],
  createdAt: new Date().toISOString(),
});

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

  async execute(idea: Idea): Promise<Solution> {
    const mode = this.detectMode(idea);
    if (mode === 'direct') {
      return this.executeDirect(idea);
    }
    throw new Error(`Mode "${mode}" not implemented yet`);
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

  private async executeDirect(idea: Idea): Promise<Solution> {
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
    const output = await activity(call, { state: {} });
    const durationMs = Date.now() - startedAt;

    await this.repositories.experience.append({
      id: `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      toolName,
      input: call,
      output,
      outcome: 'success',
      durationMs,
      createdAt: new Date().toISOString(),
    });

    const metaMsg = idea.context.find(isMetaMessage);
    return {
      meta: metaMsg?.meta ?? FALLBACK_META(),
      calls: [call],
      output,
    };
  }

  private async seedLessonsAsync(seeds: Lesson[]): Promise<void> {
    for (const lesson of seeds) {
      await this.repositories.lessons.upsert(lesson);
    }
  }
}
