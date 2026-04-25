/**
 * Schema Derivation
 *
 * Derives output schemas from interpreted intents.
 * Maps action types to expected output structures.
 */

import type { JSONSchema7 as Schema } from 'json-schema';
// TODO(reactor-core-extraction): re-enable when Scenario.ts is ported (later task)
// import type { InterpretedIntent, DomainContext } from './Scenario.js';

/**
 * Base schemas for common action types
 */
const ActionSchemas: Record<string, Schema> = {
  search: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Original search query',
      },
      filters: {
        type: 'object',
        properties: {
          city: { type: 'string', description: 'City filter' },
          district: { type: 'string', description: 'District filter' },
          propertyType: { type: 'string', description: 'Property type filter' },
          minPrice: { type: 'number', description: 'Minimum price' },
          maxPrice: { type: 'number', description: 'Maximum price' },
          bedrooms: { type: 'number', description: 'Number of bedrooms' },
        },
        additionalProperties: true,
        description: 'Applied filters',
      },
      results: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            price: { type: 'number' },
            priceFormatted: { type: 'string' },
            area: { type: 'number' },
            bedrooms: { type: 'number' },
            bathrooms: { type: 'number' },
            location: { type: 'string' },
            url: { type: 'string' },
          },
        },
        description: 'Search results',
      },
      total: {
        type: 'number',
        description: 'Total matching results',
      },
      pagination: {
        type: 'object',
        properties: {
          page: { type: 'number', description: 'Current page number' },
          limit: { type: 'number', description: 'Items per page' },
          total: { type: 'number', description: 'Total items' },
          totalPages: { type: 'number', description: 'Total pages available' },
          hasMore: { type: 'boolean', description: 'Whether more pages exist' },
        },
        description: 'Pagination information',
      },
      summary: {
        type: 'string',
        description: 'Human-readable summary',
      },
      recovery: {
        type: 'object',
        properties: {
          needed: { type: 'boolean', description: 'Whether recovery is needed' },
          reason: {
            type: 'string',
            enum: ['no_data', 'unsupported_city', 'too_restrictive', 'stale_data', 'none'],
            description: 'Reason for empty results',
          },
          explanation: { type: 'string', description: 'Human-readable explanation' },
          suggestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                action: { type: 'string', description: 'Action type (collect, enrich, expand)' },
                tool: { type: 'string', description: 'Tool to use for recovery' },
                description: { type: 'string', description: 'Human-readable description' },
                impact: { type: 'string', enum: ['high', 'medium', 'low'], description: 'Estimated impact' },
              },
            },
            description: 'Suggested recovery actions',
          },
        },
        description: 'Recovery information when results are insufficient',
      },
    },
    required: ['results', 'total', 'pagination'],
  },

  analyze: {
    type: 'object',
    properties: {
      groupBy: {
        type: 'string',
        description: 'Grouping dimension',
      },
      statistics: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            group: { type: 'string' },
            count: { type: 'number' },
            avgPrice: { type: 'number' },
            minPrice: { type: 'number' },
            maxPrice: { type: 'number' },
            avgArea: { type: 'number' },
          },
        },
        description: 'Statistical breakdown',
      },
      insights: {
        type: 'array',
        items: { type: 'string' },
        description: 'Key insights from the data',
      },
      meta: {
        type: 'object',
        properties: {
          totalRecords: { type: 'number', description: 'Total records analyzed' },
          groupsCount: { type: 'number', description: 'Number of groups in statistics' },
          dataSource: { type: 'string', description: 'Source of analyzed data' },
          analyzedAt: { type: 'string', description: 'Timestamp of analysis' },
        },
        description: 'Analysis metadata - signals task completion when populated',
      },
      recovery: {
        type: 'object',
        properties: {
          needed: { type: 'boolean', description: 'Whether recovery is needed' },
          reason: {
            type: 'string',
            enum: ['insufficient_data', 'stale_data', 'none'],
            description: 'Reason for incomplete analysis',
          },
          explanation: { type: 'string', description: 'Human-readable explanation' },
        },
        description: 'Recovery information when analysis is insufficient',
      },
    },
    required: ['statistics', 'meta'],
  },

  collect: {
    type: 'object',
    properties: {
      source: {
        type: 'string',
        description: 'Data source',
      },
      collected: {
        type: 'number',
        description: 'Number of items collected',
      },
      new: {
        type: 'number',
        description: 'New items added',
      },
      updated: {
        type: 'number',
        description: 'Existing items updated',
      },
      errors: {
        type: 'array',
        items: { type: 'string' },
        description: 'Errors encountered',
      },
      duration: {
        type: 'number',
        description: 'Collection duration in seconds',
      },
    },
    required: ['collected'],
  },

  enrich: {
    type: 'object',
    properties: {
      processed: {
        type: 'number',
        description: 'Items processed',
      },
      translated: {
        type: 'number',
        description: 'Items translated',
      },
      validated: {
        type: 'number',
        description: 'Items validated',
      },
      errors: {
        type: 'array',
        items: { type: 'string' },
        description: 'Errors encountered',
      },
    },
    required: ['processed'],
  },

  report: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: 'Report title',
      },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            heading: { type: 'string' },
            content: { type: 'string' },
            data: {
              type: 'object',
              properties: {
                value: { type: 'string', description: 'Data value' },
                label: { type: 'string', description: 'Data label' },
              },
              additionalProperties: true,
              description: 'Section data payload',
            },
          },
        },
        description: 'Report sections',
      },
      generatedAt: {
        type: 'string',
        description: 'Generation timestamp',
      },
    },
    required: ['title', 'sections'],
  },

  compare: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Item identifier' },
            name: { type: 'string', description: 'Item name' },
            value: { type: 'number', description: 'Item value' },
          },
          additionalProperties: true,
        },
        description: 'Items being compared',
      },
      criteria: {
        type: 'array',
        items: { type: 'string' },
        description: 'Comparison criteria',
      },
      comparison: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            criterion: { type: 'string' },
            values: { type: 'array' },
            winner: { type: 'string' },
          },
        },
        description: 'Comparison results',
      },
      recommendation: {
        type: 'string',
        description: 'Overall recommendation',
      },
    },
    required: ['comparison'],
  },
};

/**
 * Default schema for unknown actions
 */
const DefaultSchema: Schema = {
  type: 'object',
  properties: {
    result: {
      type: 'object',
      properties: {
        success: { type: 'boolean', description: 'Whether operation succeeded' },
        data: { type: 'string', description: 'Result data' },
      },
      additionalProperties: true,
      description: 'Operation result',
    },
    message: {
      type: 'string',
      description: 'Status message',
    },
  },
};

// TODO(reactor-core-extraction): re-enable when Scenario.ts is ported (later task)
// export function deriveOutputSchema(
//   intent: InterpretedIntent,
//   domain: DomainContext
// ): Schema {
//   const baseSchema = ActionSchemas[intent.action] || DefaultSchema;
//   return {
//     ...baseSchema,
//     properties: {
//       ...baseSchema.properties,
//       _meta: {
//         type: 'object',
//         properties: {
//           intent: { type: 'string', const: intent.action },
//           subject: { type: 'string', const: intent.subject },
//           domain: { type: 'string', const: domain.domain },
//           timestamp: { type: 'string' },
//         },
//         description: 'Execution metadata',
//       },
//     },
//   };
// }

/**
 * Get schema for a specific action type.
 *
 * @param action - Action type name
 * @returns Schema for the action or default schema
 */
export function getActionSchema(action: string): Schema {
  return ActionSchemas[action] || DefaultSchema;
}
