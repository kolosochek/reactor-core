// src/types/idea.ts
import type { JSONSchema7 } from 'json-schema';
import type { Message, IdeaMeta } from './messages.js';

export type IdeaSchema = JSONSchema7;

export interface IdeaSolution {
  meta: IdeaMeta;
  calls: Array<{ _tool: string; [key: string]: unknown }>;
  output: unknown;
  [stateKey: string]: unknown;
}

export interface Idea {
  schema: IdeaSchema;
  context: Message[];
  solution: IdeaSolution | null;
}

export type Solution = IdeaSolution;

/**
 * What `Reactor.execute()` returns (0.3.0): a new Idea container with the input's schema, a copy of its context and the
 * solution the run produced (Edict 02_protocol.md:79).
 */
export type SolvedIdea = Idea & { solution: Solution };
