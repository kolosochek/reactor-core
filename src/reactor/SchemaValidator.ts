/**
 * Schema Validator
 *
 * Validates JSON schemas for Vertex AI (Gemini) compatibility.
 * Per docs/acts/105_concept_ai_native.md: Schema-Driven Interfaces
 *
 * Key constraint: Vertex AI requires all object types to have non-empty properties.
 * Error: "properties should be non-empty for OBJECT type"
 */

import type { JSONSchema7 as Schema } from 'json-schema';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type ValidationErrorCode =
  | 'EMPTY_PROPERTIES'
  | 'MISSING_TYPE'
  | 'INVALID_CONST'
  | 'CIRCULAR_REF'
  | 'INVALID_ITEMS';

export interface SchemaValidationError {
  path: string;
  code: ValidationErrorCode;
  message: string;
}

export interface SchemaValidationWarning {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: SchemaValidationError[];
  warnings: SchemaValidationWarning[];
  repairedSchema?: Schema;
}

export interface ValidationOptions {
  /** Auto-repair issues when possible (default: false) */
  autoRepair?: boolean;
  /** Maximum depth for recursive validation (default: 20) */
  maxDepth?: number;
  /** Provider-specific validation rules */
  provider?: 'vertex-ai' | 'openai' | 'anthropic';
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULT_OPTIONS: Required<ValidationOptions> = {
  autoRepair: false,
  maxDepth: 20,
  provider: 'vertex-ai',
};

/** Placeholder property for empty objects (Vertex AI compatibility) */
const PLACEHOLDER_PROPERTY = {
  _placeholder: {
    type: 'boolean' as const,
    description: 'Placeholder for empty object type (Vertex AI compatibility)',
    default: true,
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Schema Validator
// ─────────────────────────────────────────────────────────────────────────────

export class SchemaValidator {
  /**
   * Validate schema for provider compatibility.
   * Returns validation result with errors and optional repaired schema.
   */
  static validate(
    schema: Schema,
    options?: ValidationOptions
  ): ValidationResult {
    const opts = { ...DEFAULT_OPTIONS, ...options };
    const errors: SchemaValidationError[] = [];
    const warnings: SchemaValidationWarning[] = [];
    const visited = new Set<string>();

    this.validateRecursive(schema, '', errors, warnings, visited, opts, 0);

    const result: ValidationResult = {
      valid: errors.length === 0,
      errors,
      warnings,
    };

    if (opts.autoRepair && errors.length > 0) {
      result.repairedSchema = this.repair(schema, errors);
    }

    return result;
  }

  /**
   * Validate and repair schema.
   * Returns repaired schema or throws if unrepairable.
   */
  static validateAndRepair(
    schema: Schema,
    options?: Omit<ValidationOptions, 'autoRepair'>
  ): Schema {
    const result = this.validate(schema, { ...options, autoRepair: true });

    if (result.valid) {
      return schema;
    }

    if (result.repairedSchema) {
      // Verify repair was successful
      const verifyResult = this.validate(result.repairedSchema, {
        ...options,
        autoRepair: false,
      });

      if (verifyResult.valid) {
        return result.repairedSchema;
      }

      // Repair failed to fix all issues
      throw new SchemaValidationFailedError(
        `Schema repair incomplete: ${verifyResult.errors.length} errors remain`,
        verifyResult.errors
      );
    }

    throw new SchemaValidationFailedError(
      `Schema validation failed: ${result.errors.length} errors`,
      result.errors
    );
  }

  /**
   * Quick check if schema is valid (no detailed errors).
   */
  static isValid(schema: Schema, options?: ValidationOptions): boolean {
    return this.validate(schema, options).valid;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Private: Recursive Validation
  // ───────────────────────────────────────────────────────────────────────────

  private static validateRecursive(
    schema: Schema,
    path: string,
    errors: SchemaValidationError[],
    warnings: SchemaValidationWarning[],
    visited: Set<string>,
    options: Required<ValidationOptions>,
    depth: number
  ): void {
    // Depth limit check
    if (depth > options.maxDepth) {
      warnings.push({
        path,
        message: `Maximum validation depth (${options.maxDepth}) exceeded`,
      });
      return;
    }

    // Null/undefined check
    if (!schema || typeof schema !== 'object') {
      return;
    }

    // Circular reference check (by reference identity)
    const schemaId = this.getSchemaId(schema, path);
    if (visited.has(schemaId)) {
      errors.push({
        path,
        code: 'CIRCULAR_REF',
        message: 'Circular reference detected in schema',
      });
      return;
    }
    visited.add(schemaId);

    const schemaObj = schema as Record<string, unknown>;

    // Validate object type
    if (schemaObj.type === 'object') {
      this.validateObjectType(schemaObj, path, errors, options);

      // Recursively validate properties
      const props = schemaObj.properties as Record<string, Schema> | undefined;
      if (props && typeof props === 'object') {
        for (const [key, value] of Object.entries(props)) {
          this.validateRecursive(
            value,
            `${path}.properties.${key}`,
            errors,
            warnings,
            visited,
            options,
            depth + 1
          );
        }
      }

      // Validate additionalProperties if it's a schema
      const additionalProps = schemaObj.additionalProperties;
      if (additionalProps && typeof additionalProps === 'object') {
        this.validateRecursive(
          additionalProps as Schema,
          `${path}.additionalProperties`,
          errors,
          warnings,
          visited,
          options,
          depth + 1
        );
      }
    }

    // Validate array type
    if (schemaObj.type === 'array') {
      this.validateArrayType(schemaObj, path, errors, options);

      // Recursively validate items
      const items = schemaObj.items;
      if (items && typeof items === 'object') {
        if (Array.isArray(items)) {
          items.forEach((item, index) => {
            this.validateRecursive(
              item as Schema,
              `${path}.items[${index}]`,
              errors,
              warnings,
              visited,
              options,
              depth + 1
            );
          });
        } else {
          this.validateRecursive(
            items as Schema,
            `${path}.items`,
            errors,
            warnings,
            visited,
            options,
            depth + 1
          );
        }
      }
    }

    // Validate anyOf/oneOf/allOf
    for (const combinator of ['anyOf', 'oneOf', 'allOf'] as const) {
      const combined = schemaObj[combinator];
      if (Array.isArray(combined)) {
        combined.forEach((subSchema, index) => {
          this.validateRecursive(
            subSchema as Schema,
            `${path}.${combinator}[${index}]`,
            errors,
            warnings,
            visited,
            options,
            depth + 1
          );
        });
      }
    }

    // Validate $defs
    const defs = schemaObj.$defs || schemaObj.definitions;
    if (defs && typeof defs === 'object') {
      for (const [key, value] of Object.entries(defs as Record<string, Schema>)) {
        this.validateRecursive(
          value,
          `${path}.$defs.${key}`,
          errors,
          warnings,
          visited,
          options,
          depth + 1
        );
      }
    }

    // Remove from visited for this path (allow same schema at different paths)
    visited.delete(schemaId);
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Private: Type-Specific Validation
  // ───────────────────────────────────────────────────────────────────────────

  private static validateObjectType(
    schema: Record<string, unknown>,
    path: string,
    errors: SchemaValidationError[],
    options: Required<ValidationOptions>
  ): void {
    // Vertex AI specific: object types must have non-empty properties
    if (options.provider === 'vertex-ai') {
      const props = schema.properties as Record<string, unknown> | undefined;

      // Check if properties exists and is non-empty
      if (!props || typeof props !== 'object' || Object.keys(props).length === 0) {
        // Allow if additionalProperties is set (flexible object)
        if (schema.additionalProperties === true) {
          return;
        }

        errors.push({
          path: path ? `${path}.properties` : 'properties',
          code: 'EMPTY_PROPERTIES',
          message:
            'Vertex AI requires object types to have non-empty properties. ' +
            'Add at least one property or set additionalProperties: true',
        });
      }
    }
  }

  private static validateArrayType(
    schema: Record<string, unknown>,
    path: string,
    errors: SchemaValidationError[],
    options: Required<ValidationOptions>
  ): void {
    // Vertex AI specific: array types should have items defined
    if (options.provider === 'vertex-ai') {
      if (!schema.items) {
        errors.push({
          path: path ? `${path}.items` : 'items',
          code: 'INVALID_ITEMS',
          message: 'Array type should have items schema defined',
        });
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Private: Repair
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Attempt to repair schema based on detected errors.
   * Returns deep clone with fixes applied.
   */
  private static repair(
    schema: Schema,
    errors: SchemaValidationError[]
  ): Schema {
    // Deep clone schema
    const repaired = JSON.parse(JSON.stringify(schema)) as Record<string, unknown>;

    for (const error of errors) {
      switch (error.code) {
        case 'EMPTY_PROPERTIES':
          this.repairEmptyProperties(repaired, error.path);
          break;
        case 'INVALID_ITEMS':
          this.repairMissingItems(repaired, error.path);
          break;
        // Other error codes cannot be auto-repaired
      }
    }

    return repaired as Schema;
  }

  /**
   * Repair empty properties by adding placeholder.
   */
  private static repairEmptyProperties(
    schema: Record<string, unknown>,
    path: string
  ): void {
    // Navigate to the parent object that has empty properties
    const parentPath = path.replace(/\.properties$/, '');
    const parent = this.getByPath(schema, parentPath);

    if (parent && typeof parent === 'object') {
      const parentObj = parent as Record<string, unknown>;

      // Ensure properties object exists
      if (!parentObj.properties || typeof parentObj.properties !== 'object') {
        parentObj.properties = {};
      }

      // Add placeholder if empty
      const props = parentObj.properties as Record<string, unknown>;
      if (Object.keys(props).length === 0) {
        Object.assign(props, PLACEHOLDER_PROPERTY);
      }
    }
  }

  /**
   * Repair missing items by adding default string type.
   */
  private static repairMissingItems(
    schema: Record<string, unknown>,
    path: string
  ): void {
    const parentPath = path.replace(/\.items$/, '');
    const parent = this.getByPath(schema, parentPath);

    if (parent && typeof parent === 'object') {
      const parentObj = parent as Record<string, unknown>;
      if (!parentObj.items) {
        parentObj.items = { type: 'string' };
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Private: Utilities
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Get nested value by dot-notation path.
   */
  private static getByPath(
    obj: Record<string, unknown>,
    path: string
  ): unknown {
    if (!path) return obj;

    const parts = path.split('.').filter(Boolean);
    let current: unknown = obj;

    for (const part of parts) {
      if (!current || typeof current !== 'object') {
        return undefined;
      }
      // Handle array notation like items[0]
      const arrayMatch = part.match(/^(\w+)\[(\d+)\]$/);
      if (arrayMatch) {
        const key = arrayMatch[1];
        const index = arrayMatch[2];
        if (key === undefined || index === undefined) {
          return undefined;
        }
        const arr = (current as Record<string, unknown>)[key];
        if (Array.isArray(arr)) {
          current = arr[parseInt(index, 10)];
        } else {
          return undefined;
        }
      } else {
        current = (current as Record<string, unknown>)[part];
      }
    }

    return current;
  }

  /**
   * Generate unique ID for schema (for circular reference detection).
   */
  private static getSchemaId(schema: Schema, path: string): string {
    // Use combination of path and schema hash for unique identification
    const schemaStr = JSON.stringify(schema);
    let hash = 0;
    for (let i = 0; i < schemaStr.length; i++) {
      const char = schemaStr.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return `${path}:${hash}`;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Error Class
// ─────────────────────────────────────────────────────────────────────────────

export class SchemaValidationFailedError extends Error {
  constructor(
    message: string,
    public readonly errors: SchemaValidationError[]
  ) {
    super(message);
    this.name = 'SchemaValidationFailedError';
  }
}
