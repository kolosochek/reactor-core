/**
 * Reactor State - manages persistent state across execution steps
 */
export class ReactorState<T extends Record<string, unknown> = Record<string, unknown>> {
  private data: T;
  private history: StateSnapshot<T>[] = [];

  constructor(initial: T = {} as T) {
    this.data = { ...initial };
    this.snapshot('initial');
  }

  /**
   * Create a new state instance
   */
  static create<T extends Record<string, unknown>>(initial?: T): ReactorState<T> {
    return new ReactorState(initial);
  }

  /**
   * Get state value by key
   */
  get<K extends keyof T>(key: K): T[K] {
    return this.data[key];
  }

  /**
   * Get nested value using dot notation path
   */
  getPath(path: string): unknown {
    const segments = path.split('.');
    let current: unknown = this.data;

    for (const segment of segments) {
      if (current === null || current === undefined) {
        return undefined;
      }
      current = (current as Record<string, unknown>)[segment];
    }

    return current;
  }

  /**
   * Set state value by key
   */
  set<K extends keyof T>(key: K, value: T[K]): void {
    this.data[key] = value;
  }

  /**
   * Set nested value using dot notation path
   */
  setPath(path: string, value: unknown): void {
    const segments = path.split('.');
    let current: Record<string, unknown> = this.data as Record<string, unknown>;

    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i];
      if (seg === undefined) continue;
      if (!(seg in current)) {
        current[seg] = {};
      }
      current = current[seg] as Record<string, unknown>;
    }

    const lastSeg = segments[segments.length - 1];
    if (lastSeg !== undefined) {
      current[lastSeg] = value;
    }
  }

  /**
   * Merge partial state update
   */
  merge(updates: Partial<T>): void {
    Object.assign(this.data, updates);
  }

  /**
   * Check if key exists in state
   */
  has<K extends keyof T>(key: K): boolean {
    return key in this.data;
  }

  /**
   * Delete key from state
   */
  delete<K extends keyof T>(key: K): void {
    delete this.data[key];
  }

  /**
   * Get full state object
   */
  toObject(): T {
    return { ...this.data };
  }

  /**
   * Create a snapshot of current state
   */
  snapshot(label?: string): void {
    this.history.push({
      timestamp: new Date(),
      label,
      data: structuredClone(this.data),
    });
  }

  /**
   * Get state history
   */
  getHistory(): StateSnapshot<T>[] {
    return [...this.history];
  }

  /**
   * Restore state from a snapshot
   */
  restore(index: number): boolean {
    if (index < 0 || index >= this.history.length) {
      return false;
    }
    const snapshot = this.history[index];
    if (!snapshot) {
      return false;
    }
    this.data = structuredClone(snapshot.data);
    return true;
  }

  /**
   * Get latest snapshot
   */
  getLatestSnapshot(): StateSnapshot<T> | undefined {
    return this.history[this.history.length - 1];
  }

  /**
   * Clear all history except current state
   */
  clearHistory(): void {
    this.history = [];
    this.snapshot('cleared');
  }
}

/**
 * State snapshot with timestamp and optional label
 */
export interface StateSnapshot<T> {
  timestamp: Date;
  label?: string;
  data: T;
}
