/**
 * Defaults Resolver
 *
 * Resolves and applies sensible defaults from domain constraints
 * to interpreted intents. Ensures that queries without explicit
 * limits get reasonable defaults (e.g., limit=10).
 */

// TODO(reactor-core-extraction): re-enable when Scenario.ts is ported (later task)
// import type { DomainContext, InterpretedIntent } from './Scenario.js';

/**
 * Result of resolving defaults for an intent.
 */
export interface ResolvedConstraints {
  /** Original constraints from the intent */
  original: Record<string, unknown>;
  /** Default values from domain definition */
  defaults: Record<string, unknown>;
  /** Merged constraints (user values override defaults) */
  merged: Record<string, unknown>;
  /** Names of defaults that were applied */
  appliedDefaults: string[];
}

// TODO(reactor-core-extraction): re-enable when Scenario.ts is ported (later task)
// export function resolveDefaults(
//   intent: InterpretedIntent,
//   domain: DomainContext
// ): ResolvedConstraints {
//   const original = { ...intent.constraints };
//   const defaults: Record<string, unknown> = {};
//   const merged: Record<string, unknown> = { ...original };
//   const appliedDefaults: string[] = [];
//   for (const [key, def] of Object.entries(domain.constraints)) {
//     if (def.default !== undefined) {
//       defaults[key] = def.default;
//       if (!(key in merged)) {
//         merged[key] = def.default;
//         appliedDefaults.push(key);
//       }
//     }
//   }
//   return { original, defaults, merged, appliedDefaults };
// }

// TODO(reactor-core-extraction): re-enable when Scenario.ts is ported (later task)
// export function applyDefaults(
//   intent: InterpretedIntent,
//   domain: DomainContext
// ): InterpretedIntent {
//   const resolved = resolveDefaults(intent, domain);
//   return { ...intent, constraints: resolved.merged };
// }
