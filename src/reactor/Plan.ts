/**
 * Reactor Plan - declarative workflow composition
 *
 * Plans define a data-flow graph (DAG) of Tool Calls that can be
 * executed by the Reactor. Unlike static plans, the Agent continuously
 * re-plans based on current State.
 */

/**
 * A single step in a Plan
 */
export interface PlanStep<T extends string = string> {
  /** Unique identifier for this step */
  id: string;
  /** Tool to execute */
  tool: T;
  /** Parameters for the tool (optional, can use defaults) */
  params?: Record<string, unknown>;
  /** Steps that must complete before this one */
  dependsOn?: string[];
  /** Condition for execution (simple expression) */
  condition?: string;
  /** Label for logging */
  label?: string;
}

/**
 * A complete batch execution plan (workflow orchestration).
 *
 * Note: This is different from the Plan type in messages.ts which is
 * used for LLM-generated execution plans in the Idea triplet.
 */
export interface BatchPlan<T extends string = string> {
  /** Plan name */
  name: string;
  /** Plan description */
  description?: string;
  /** Ordered steps (respecting dependencies) */
  steps: PlanStep<T>[];
  /** Default parameters for all steps */
  defaults?: Record<string, unknown>;
}

/**
 * Result of executing a plan step
 */
export interface StepResult {
  stepId: string;
  tool: string;
  status: 'success' | 'error' | 'skipped';
  output?: unknown;
  error?: string;
  duration: number;
}

/**
 * Result of executing a complete plan
 */
export interface PlanResult {
  planName: string;
  status: 'success' | 'partial' | 'error';
  steps: StepResult[];
  totalDuration: number;
}

/**
 * Plan builder for fluent API
 */
export class PlanBuilder<T extends string = string> {
  private plan: BatchPlan<T>;

  constructor(name: string) {
    this.plan = {
      name,
      steps: [],
    };
  }

  /**
   * Create a new plan builder
   */
  static create<T extends string = string>(name: string): PlanBuilder<T> {
    return new PlanBuilder<T>(name);
  }

  /**
   * Set plan description
   */
  describe(description: string): this {
    this.plan.description = description;
    return this;
  }

  /**
   * Add a step to the plan
   */
  step(
    id: string,
    tool: T,
    options?: {
      params?: Record<string, unknown>;
      dependsOn?: string[];
      condition?: string;
      label?: string;
    }
  ): this {
    this.plan.steps.push({
      id,
      tool,
      ...options,
    });
    return this;
  }

  /**
   * Set default parameters
   */
  defaults(params: Record<string, unknown>): this {
    this.plan.defaults = params;
    return this;
  }

  /**
   * Build the plan
   */
  build(): BatchPlan<T> {
    return { ...this.plan };
  }
}

/**
 * Registry of named plans. Empty by default - domain-specific plans
 * live in test fixtures or application-layer registries.
 */
export const Plans: Record<string, BatchPlan> = {};

/**
 * Get plan by name
 */
export function getPlan(name: string): BatchPlan | undefined {
  return Plans[name];
}

/**
 * List all available plans
 */
export function listPlans(): { name: string; description?: string }[] {
  return Object.values(Plans).map(plan => ({
    name: plan.name,
    description: plan.description,
  }));
}

/**
 * Topological sort for plan execution order
 */
export function sortSteps<T extends string>(steps: PlanStep<T>[]): PlanStep<T>[] {
  const sorted: PlanStep<T>[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  const stepMap = new Map(steps.map(s => [s.id, s]));

  function visit(stepId: string) {
    if (visited.has(stepId)) return;
    if (visiting.has(stepId)) {
      throw new Error(`Circular dependency detected at step: ${stepId}`);
    }

    visiting.add(stepId);
    const step = stepMap.get(stepId);
    if (!step) {
      throw new Error(`Step not found: ${stepId}`);
    }

    for (const dep of step.dependsOn || []) {
      visit(dep);
    }

    visiting.delete(stepId);
    visited.add(stepId);
    sorted.push(step);
  }

  for (const step of steps) {
    visit(step.id);
  }

  return sorted;
}

/**
 * Get steps that can run in parallel (no unmet dependencies)
 */
export function getParallelSteps<T extends string>(
  steps: PlanStep<T>[],
  completed: Set<string>
): PlanStep<T>[] {
  return steps.filter(step => {
    if (completed.has(step.id)) return false;
    const deps = step.dependsOn || [];
    return deps.every(dep => completed.has(dep));
  });
}
