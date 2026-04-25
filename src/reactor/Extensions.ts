/**
 * Extension Registry
 *
 * Provides a mechanism for registering new domains and their
 * capabilities with the Reactor.
 *
 * This enables the system to be extended with new domains
 * (e.g., Finance, Healthcare) without modifying core code.
 */

// TODO(reactor-core-extraction): re-enable when @augceo/agent version exports Activity from root
// import { Activity } from '@augceo/agent';
import type { Schema } from '@augceo/schemistry';
// TODO(reactor-core-extraction): re-enable when Scenario.ts is ported (later task)
// import type { DomainContext, RequiredCapability } from './Scenario.js';

// Temporary placeholders until Scenario.ts is ported
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DomainContext = { domain: string; [key: string]: any };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RequiredCapability = any;

/**
 * Domain extension definition.
 *
 * Contains everything needed to add a new domain to the Reactor:
 * - Domain context (vocabulary, actions, constraints)
 * - Capability mapping (action → required tools)
 * - Optional tool schemas
 * - Optional Activity implementations
 */
export interface DomainExtension {
  /** Domain context definition */
  domain: DomainContext;
  /** Capability mapping for intents */
  capabilities: Record<string, RequiredCapability[]>;
  /** Pre-defined tool schemas */
  tools?: Schema[];
  /** Pre-defined Activity implementations */
  activities?: Record<string, Function>;
}

/**
 * Extension Registry
 *
 * Central registry for domain extensions.
 * Allows registering new domains and retrieving their configurations.
 */
export class ExtensionRegistry {
  private domains: Map<string, DomainExtension> = new Map();

  /**
   * Register a new domain extension.
   *
   * Also registers any provided Activities to the global Activity registry.
   *
   * @param extension - Domain extension to register
   */
  register(extension: DomainExtension): void {
    this.domains.set(extension.domain.domain, extension);

    // TODO(reactor-core-extraction): re-enable when @augceo/agent version exports Activity from root
    // if (extension.activities) {
    //   for (const [name, fn] of Object.entries(extension.activities)) {
    //     Activity.Registered[name as keyof typeof Activity.Registered] = fn as never;
    //   }
    // }
  }

  /**
   * Unregister a domain.
   *
   * @param name - Domain name to unregister
   * @returns true if domain was found and removed
   */
  unregister(name: string): boolean {
    return this.domains.delete(name);
  }

  /**
   * Get a registered domain by name.
   *
   * @param name - Domain name
   * @returns Domain extension or undefined if not found
   */
  getDomain(name: string): DomainExtension | undefined {
    return this.domains.get(name);
  }

  /**
   * Check if a domain is registered.
   *
   * @param name - Domain name
   * @returns true if domain is registered
   */
  hasDomain(name: string): boolean {
    return this.domains.has(name);
  }

  /**
   * List all registered domain names.
   *
   * @returns Array of domain names
   */
  listDomains(): string[] {
    return Array.from(this.domains.keys());
  }

  /**
   * Get all tool schemas from a domain.
   *
   * @param name - Domain name
   * @returns Array of tool schemas or empty array
   */
  getDomainTools(name: string): Schema[] {
    return this.domains.get(name)?.tools || [];
  }

  /**
   * Get capability map for a domain.
   *
   * @param name - Domain name
   * @returns Capability map or empty object
   */
  getCapabilityMap(name: string): Record<string, RequiredCapability[]> {
    return this.domains.get(name)?.capabilities || {};
  }

  /**
   * Get domain context.
   *
   * @param name - Domain name
   * @returns Domain context or undefined
   */
  getDomainContext(name: string): DomainContext | undefined {
    return this.domains.get(name)?.domain;
  }

  /**
   * Clear all registered domains.
   */
  clear(): void {
    this.domains.clear();
  }

  /**
   * Get count of registered domains.
   */
  get size(): number {
    return this.domains.size;
  }
}

/**
 * Global extension registry instance.
 *
 * Use this to register domains:
 * ```typescript
 * import { Extensions } from './Extensions.js';
 * import { PropTechDomain, PropTechCapabilityMap } from '../domains/proptech.domain.js';
 *
 * Extensions.register({
 *   domain: PropTechDomain,
 *   capabilities: PropTechCapabilityMap,
 *   tools: [...],
 *   activities: { ... }
 * });
 * ```
 */
export const Extensions = new ExtensionRegistry();
