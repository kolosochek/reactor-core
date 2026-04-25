// src/repositories/in-memory.ts
import type {
  LessonsRepository,
  ExperienceRepository,
  IdeaRepository,
  IdeasQuery,
  PredictionsRepository,
  ToolsRepository,
  ToolsQuery,
  RepositoriesProvider,
  Lesson,
  LessonsQuery,
  ExperienceRecord,
  ExperienceQuery,
  Idea,
  Solution,
  IdeaMeta,
  Prediction,
  PredictionsQuery,
  ToolMetrics,
} from '../types/index.js';

class InMemoryLessons implements LessonsRepository {
  private byId = new Map<string, Lesson>();

  async list(query: LessonsQuery): Promise<Lesson[]> {
    let items = [...this.byId.values()];
    if (query.topic !== undefined) items = items.filter((l) => l.topic === query.topic);
    if (query.source !== undefined) items = items.filter((l) => l.source === query.source);
    if (query.domain !== undefined) items = items.filter((l) => l.domain === query.domain);
    if (query.classification !== undefined && query.classification.length > 0) {
      const allowed = new Set(query.classification);
      items = items.filter((l) => l.classification !== undefined && allowed.has(l.classification));
    }
    if (query.minEffectiveness !== undefined) {
      const min = query.minEffectiveness;
      items = items.filter((l) => (l.effectivenessScore ?? 0) >= min);
    }
    if (query.minApplications !== undefined) {
      const min = query.minApplications;
      items = items.filter((l) => (l.applicationCount ?? 0) >= min);
    }
    if (query.since !== undefined) {
      const since = query.since;
      items = items.filter((l) => l.createdAt >= since);
    }
    if (query.limit !== undefined) items = items.slice(0, query.limit);
    return items;
  }

  async upsert(lesson: Lesson): Promise<void> {
    this.byId.set(lesson.id, lesson);
  }

  async remove(id: string): Promise<void> {
    this.byId.delete(id);
  }
}

class InMemoryExperience implements ExperienceRepository {
  private records: ExperienceRecord[] = [];

  async append(record: ExperienceRecord): Promise<void> {
    this.records.push(record);
  }

  async list(query: ExperienceQuery): Promise<ExperienceRecord[]> {
    let items = [...this.records];
    if (query.toolName !== undefined) items = items.filter((r) => r.toolName === query.toolName);
    if (query.outcome !== undefined) items = items.filter((r) => r.outcome === query.outcome);
    if (query.since !== undefined) {
      const since = query.since;
      items = items.filter((r) => r.createdAt >= since);
    }
    if (query.limit !== undefined) items = items.slice(0, query.limit);
    return items;
  }
}

class InMemoryIdeas implements IdeaRepository {
  private store = new Map<string, { idea: Idea; solution: Solution | null }>();
  private nextId = 1;

  async save(idea: Idea, solution: Solution | null): Promise<string> {
    const id = `idea-${this.nextId++}`;
    this.store.set(id, { idea, solution });
    return id;
  }

  async load(id: string): Promise<{ idea: Idea; solution: Solution | null } | null> {
    return this.store.get(id) ?? null;
  }

  async list(query: IdeasQuery): Promise<Array<{ id: string; meta: IdeaMeta }>> {
    const out: Array<{ id: string; meta: IdeaMeta }> = [];
    for (const [id, entry] of this.store.entries()) {
      const metaMsg = entry.idea.context.find((m) => m.type === 'meta') as
        | { type: 'meta'; meta: IdeaMeta }
        | undefined;
      if (metaMsg === undefined) continue;
      const meta = metaMsg.meta;
      if (query.domain !== undefined && meta.domain !== query.domain) continue;
      if (query.hasSolution !== undefined && (entry.solution !== null) !== query.hasSolution) continue;
      out.push({ id, meta });
    }
    if (query.limit !== undefined) return out.slice(0, query.limit);
    return out;
  }
}

class InMemoryPredictions implements PredictionsRepository {
  private records: Prediction[] = [];

  async save(p: Prediction): Promise<void> {
    this.records.push(p);
  }

  async list(query: PredictionsQuery): Promise<Prediction[]> {
    let items = [...this.records];
    if (query.toolName !== undefined) items = items.filter((p) => p.toolName === query.toolName);
    if (query.ideaId !== undefined) items = items.filter((p) => p.ideaId === query.ideaId);
    if (query.since !== undefined) {
      const since = query.since;
      items = items.filter((p) => p.createdAt >= since);
    }
    if (query.limit !== undefined) items = items.slice(0, query.limit);
    return items;
  }
}

class InMemoryTools implements ToolsRepository {
  private byRef = new Map<string, ToolMetrics>();

  async list(query: ToolsQuery = {}): Promise<ToolMetrics[]> {
    let items = [...this.byRef.values()];
    if (query.domain !== undefined) items = items.filter((t) => t.domain === query.domain);
    if (query.classification !== undefined) {
      const cls = query.classification;
      items = items.filter((t) => t.classification === cls);
    }
    if (query.capabilityName !== undefined) {
      items = items.filter((t) => t.capabilityName === query.capabilityName);
    }
    if (query.minSuccessRate !== undefined) {
      const min = query.minSuccessRate;
      items = items.filter((t) => t.successRate >= min);
    }
    if (query.minTotalExecutions !== undefined) {
      const min = query.minTotalExecutions;
      items = items.filter((t) => t.totalExecutions >= min);
    }
    if (query.limit !== undefined) items = items.slice(0, query.limit);
    return items;
  }

  async get(toolRef: string): Promise<ToolMetrics | null> {
    return this.byRef.get(toolRef) ?? null;
  }

  async upsert(metric: ToolMetrics): Promise<void> {
    this.byRef.set(metric.toolRef, metric);
  }
}

export class InMemoryRepositories implements RepositoriesProvider {
  lessons: LessonsRepository = new InMemoryLessons();
  experience: ExperienceRepository = new InMemoryExperience();
  ideas: IdeaRepository = new InMemoryIdeas();
  predictions: PredictionsRepository = new InMemoryPredictions();
  tools: ToolsRepository = new InMemoryTools();
}
