// src/types/lessons.ts
export interface Lesson {
  id: string;
  topic: string;
  content: string;
  source?: string;
  createdAt: string;                    // ISO timestamp
  metadata?: Record<string, unknown>;
}

export interface LessonsQuery {
  topic?: string;
  source?: string;
  since?: string;
  limit?: number;
}
