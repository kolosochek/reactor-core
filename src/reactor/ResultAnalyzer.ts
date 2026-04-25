/**
 * Result Analyzer
 *
 * Analyzes scenario execution results and determines if recovery is needed.
 * Provides suggestions for data collection or search expansion when results
 * are empty or insufficient.
 */

import type { InterpretedIntent, DomainContext, RecoveryInfo, RecoverySuggestion } from '../types/index.js';

/**
 * Supported locations for data collection.
 * Domains provide their own supported location lists via DomainContext.
 * This empty default means: no location restrictions unless domain specifies them.
 */
const DEFAULT_SUPPORTED_LOCATIONS: string[] = [];

/**
 * Recovery capability mapping.
 * Maps reason codes to generic recovery action templates.
 * Specific tool names are NOT hardcoded here — callers supply them via domain config.
 */
const RECOVERY_CAPABILITY_TEMPLATES: Record<string, RecoverySuggestion[]> = {
  no_data: [
    {
      action: 'collect',
      tool: 'collect',
      description: 'Collect fresh data from available sources',
      impact: 'high',
    },
  ],
  stale_data: [
    {
      action: 'collect',
      tool: 'collect',
      params: { stage: '2' },
      description: 'Refresh data details from available sources',
      impact: 'medium',
    },
  ],
  too_restrictive: [
    {
      action: 'expand',
      tool: 'search',
      description: 'Try broader search criteria',
      impact: 'medium',
    },
  ],
  unsupported_location: [],
};

/**
 * Analyze execution results and determine if recovery is needed.
 *
 * @param output - The execution output from Phase 6
 * @param intent - The interpreted intent with constraints
 * @param domain - The domain context
 * @returns RecoveryInfo with analysis and suggestions
 */
export function analyzeResults(
  output: unknown,
  intent: InterpretedIntent,
  domain: DomainContext
): RecoveryInfo {
  // Handle analyze action
  if (intent.action === 'analyze') {
    return analyzeAnalyzeResults(output);
  }

  // Handle search action
  if (intent.action !== 'search') {
    return {
      needed: false,
      reason: 'none',
      explanation: 'Recovery analysis only applies to search and analyze actions',
      suggestions: [],
    };
  }

  const searchOutput = output as { results?: unknown[]; total?: number } | null;

  // Check if results are empty
  const hasResults = searchOutput?.results && searchOutput.results.length > 0;
  const hasTotal = searchOutput?.total !== undefined && searchOutput.total > 0;
  const isEmpty = !hasResults && !hasTotal;

  if (!isEmpty) {
    return {
      needed: false,
      reason: 'none',
      explanation: 'Results found successfully',
      suggestions: [],
    };
  }

  // Determine reason for empty results
  // Use generic location constraint key — domains may use 'city', 'region', 'area', etc.
  const locationConstraintKey = getLocationConstraintKey(intent.constraints);
  const location = locationConstraintKey
    ? (intent.constraints[locationConstraintKey] as string | undefined)
    : undefined;

  // Check if location is unsupported
  // supportedLocations comes from domain config; if not provided, no location restrictions apply
  const supportedLocations: string[] =
    (domain as { supportedLocations?: string[] }).supportedLocations ?? DEFAULT_SUPPORTED_LOCATIONS;

  if (location && supportedLocations.length > 0 && !supportedLocations.includes(location)) {
    return {
      needed: true,
      reason: 'unsupported_location',
      explanation: `Location "${location}" is not currently supported. Supported locations: ${supportedLocations.join(', ')}`,
      suggestions: [],
    };
  }

  // Check if constraints are too restrictive
  // Count user-specified constraints (excluding defaults like limit, page, sortBy)
  const defaultConstraints = ['limit', 'page', 'sortBy'];
  const userConstraints = Object.keys(intent.constraints).filter(
    (k) => !defaultConstraints.includes(k)
  );

  if (userConstraints.length > 3) {
    return {
      needed: true,
      reason: 'too_restrictive',
      explanation:
        'Search criteria may be too restrictive. Try relaxing some filters.',
      suggestions: RECOVERY_CAPABILITY_TEMPLATES.too_restrictive ?? [],
    };
  }

  // Default: no data available for the specified criteria
  // Suggest data collection with location parameter if specified
  const noDataTemplates = RECOVERY_CAPABILITY_TEMPLATES.no_data ?? [];
  const suggestions = noDataTemplates.map((s) => ({
    ...s,
    params: location ? { ...s.params, location } : s.params,
  }));

  return {
    needed: true,
    reason: 'no_data',
    explanation: `No results found for the specified criteria. Data collection may be needed for ${location || 'the specified area'}.`,
    suggestions,
  };
}

/**
 * Get the location constraint key from intent constraints.
 * Domains may use different keys: 'city', 'region', 'area', 'location', etc.
 *
 * @param constraints - Constraints map from interpreted intent
 * @returns The first matching location key, or undefined if none found
 */
function getLocationConstraintKey(constraints: Record<string, unknown>): string | undefined {
  const locationKeys = ['location', 'city', 'region', 'area'];
  return locationKeys.find((k) => k in constraints);
}

/**
 * Check if a location is supported for data collection.
 * Domain must supply its supported locations list.
 *
 * @param location - Location slug to check
 * @param supportedLocations - List of supported location slugs from domain config
 * @returns true if the location is supported (or if the list is empty = no restrictions)
 */
export function isLocationSupported(location: string, supportedLocations: string[]): boolean {
  if (supportedLocations.length === 0) {
    return true;
  }
  return supportedLocations.includes(location);
}

/**
 * Analyze results from an analyze action.
 * Checks if statistics were generated and meta is populated.
 *
 * @param output - The analyze action output
 * @returns RecoveryInfo with analysis
 */
function analyzeAnalyzeResults(output: unknown): RecoveryInfo {
  const analyzeOutput = output as {
    statistics?: unknown[];
    meta?: { totalRecords?: number; groupsCount?: number };
  } | null;

  // Check if statistics are empty
  if (!analyzeOutput?.statistics?.length) {
    return {
      needed: true,
      reason: 'no_data',
      explanation: 'No statistics were generated. The analysis could not be completed.',
      suggestions: [
        {
          action: 'collect',
          tool: 'collect',
          description: 'Collect data before analysis',
          impact: 'high',
        },
      ],
    };
  }

  // Check if meta is populated (signals completion)
  if (!analyzeOutput.meta?.totalRecords) {
    return {
      needed: true,
      reason: 'no_data',
      explanation: 'Analysis metadata is incomplete. Total records not determined.',
      suggestions: [],
    };
  }

  // Analysis is complete
  return {
    needed: false,
    reason: 'none',
    explanation: `Analysis complete: ${analyzeOutput.statistics.length} groups, ${analyzeOutput.meta.totalRecords} records analyzed`,
    suggestions: [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Constraint-Aware Recovery
// Per docs/acts/107_concept_lessons.md - R5 Cycle integration
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Constraint recovery suggestion with user-actionable alternatives.
 */
export interface ConstraintRecoverySuggestion {
  type: 'relax_constraint' | 'expand_location' | 'contact_provider';
  constraint: string;
  description: string;
}

/**
 * Generate constraint-aware recovery suggestions.
 *
 * Per docs/acts/107_concept_lessons.md - R5 Revise phase:
 * When results are empty or insufficient, include constraint-specific
 * suggestions to help users understand why and what to do next.
 *
 * @param constraintFeasibility - Feasibility assessment from Phase 3b
 * @param resultsCount - Number of results returned
 * @returns Array of constraint-aware recovery suggestions
 */
export function generateConstraintRecovery(
  constraintFeasibility: {
    approximable: Array<{ name: string; fallback: Record<string, unknown> }>;
    unsupported: Array<{ name: string; alternative: string }>;
  },
  resultsCount: number
): ConstraintRecoverySuggestion[] {
  const suggestions: ConstraintRecoverySuggestion[] = [];

  // If results are empty, suggest relaxing approximable constraints
  if (resultsCount === 0) {
    for (const a of constraintFeasibility.approximable) {
      suggestions.push({
        type: 'relax_constraint',
        constraint: a.name,
        description: `Consider removing "${a.name}" filter for broader results`,
      });
    }
  }

  // Note unsupported constraints for user action
  for (const u of constraintFeasibility.unsupported) {
    suggestions.push({
      type: 'contact_provider',
      constraint: u.name,
      description: u.alternative,
    });
  }

  return suggestions;
}

/**
 * Enhanced RecoveryInfo with constraint-aware suggestions.
 */
export interface EnhancedRecoveryInfo extends RecoveryInfo {
  constraintSuggestions?: ConstraintRecoverySuggestion[];
}

/**
 * Enhance recovery info with constraint-aware suggestions.
 *
 * @param baseRecovery - Base recovery info from analyzeResults
 * @param constraintFeasibility - Feasibility assessment from Phase 3b
 * @param resultsCount - Number of results returned
 * @returns Enhanced recovery info with constraint suggestions
 */
export function enhanceRecoveryWithConstraints(
  baseRecovery: RecoveryInfo,
  constraintFeasibility: {
    approximable: Array<{ name: string; fallback: Record<string, unknown> }>;
    unsupported: Array<{ name: string; alternative: string }>;
  },
  resultsCount: number
): EnhancedRecoveryInfo {
  const constraintSuggestions = generateConstraintRecovery(
    constraintFeasibility,
    resultsCount
  );

  // If there are constraint suggestions, enhance the explanation
  let enhancedExplanation = baseRecovery.explanation;
  if (constraintSuggestions.length > 0 && resultsCount === 0) {
    const unsupportedNames = constraintFeasibility.unsupported
      .map((u) => u.name)
      .join(', ');
    if (unsupportedNames) {
      enhancedExplanation += ` Note: Constraints not in database: ${unsupportedNames}.`;
    }
  }

  return {
    ...baseRecovery,
    explanation: enhancedExplanation,
    constraintSuggestions:
      constraintSuggestions.length > 0 ? constraintSuggestions : undefined,
  };
}
