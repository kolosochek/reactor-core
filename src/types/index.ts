export type {
  Message,
  IdeaMeta,
  MetaMessage,
  InputMessage,
  StateMessage,
  PlanMessage,
  DataMessage,
} from './messages.js';

export {
  extractMeta,
  extractInput,
  extractState,
  extractPlan,
  isMetaMessage,
  isInputMessage,
  isStateMessage,
  isPlanMessage,
  isDataMessage,
} from './messages.js';

export type {
  Idea,
  IdeaSchema,
  IdeaSolution,
  Solution,
  SolvedIdea,
} from './idea.js';

export type {
  DomainContext,
  DomainParadigm,
  ConstraintDef,
  RequiredCapability,
  InterpretedIntent,
  ScenarioInput,
  ScenarioResult,
  ToolCategory,
  RecoverySuggestion,
  RecoveryInfo,
} from './domain.js';

export type {
  LLMProvider,
  LLMCompletionRequest,
  LLMCompletionResponse,
} from './llm.js';

export type {
  Lesson,
  LessonsQuery,
  NewLesson,
  LessonType,
  LessonClassification,
  LessonAction,
  LessonAssessment,
  LessonEvidence,
  LessonOutcomes,
  ScenarioLessons,
  PlanSnapshot,
  AppliedPattern,
  ClassifiedFailure,
  FailureCategory,
} from './lessons.js';

export type { ExperienceRecord, ExperienceOutcome, ExperienceQuery } from './experience.js';

export type {
  Prediction,
  PredictionsQuery,
  ExpectedIterations,
  PredictedEffect,
  PredictedRisk,
  RiskType,
  RiskSeverity,
  PredictionFactor,
  HistoricalAnalogy,
  PredictionReasoning,
  PlanModification,
  PlanAlternative,
  DecisionSupport,
  OutcomePrediction,
} from './predictions.js';

export type {
  HistoricalContext,
  HistoricalStatsBase,
  HistoricalRecommendations,
  EnrichedContext,
  EnrichedStats,
  EnrichedRecommendations,
  ProcessIdeaSummary,
  PrecedentIntent,
  PrecedentPlan,
  PrecedentInput,
  PrecedentContext,
  ToolSequence,
  FailurePattern,
  FailureTrace,
} from './idea-stats.js';

export type {
  ToolClassification,
  ToolMetrics,
  RankedTool,
  CrystallizationLevel,
  ToolEffectiveness,
  CrystallizationThresholds,
  CrystallizationRecommendation,
} from './tools.js';

export { DEFAULT_CRYSTALLIZATION_THRESHOLDS } from './tools.js';

export type {
  LessonsRepository,
  ExperienceRepository,
  IdeaRepository,
  IdeasQuery,
  PredictionsRepository,
  ToolsRepository,
  ToolsQuery,
  RepositoriesProvider,
} from './repositories.js';

export type {
  Tool,
  ProgressEvent,
  Activity,
  ActivityContext,
  Plan,
  PlanStep,
  PlanCondition,
  Adapter,
} from './adapter.js';
