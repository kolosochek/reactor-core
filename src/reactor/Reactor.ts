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
  Solution,
  RepositoriesProvider,
  LLMProvider,
  Lesson,
} from '../types/index.js';
import { InMemoryRepositories } from '../repositories/index.js';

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

  async execute(_idea: Idea): Promise<Solution> {
    throw new Error('Reactor.execute() not implemented yet (Task 22+)');
  }

  private async seedLessonsAsync(seeds: Lesson[]): Promise<void> {
    for (const lesson of seeds) {
      await this.repositories.lessons.upsert(lesson);
    }
  }
}
