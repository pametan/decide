/**
 * decide — a tiny decision-table / scorecard evaluator with explainable,
 * auditable output. The engine, not a platform.
 *
 * @packageDocumentation
 */
export { evaluate, createEvaluator, explain } from './evaluate.js';
export { evaluateTable } from './table.js';
export { evaluateScorecard } from './scorecard.js';
export { evaluateCondition, ConditionError } from './conditions.js';
export { evaluateExpression, parseExpression, getField, ExpressionError } from './expression.js';
export { validateModel } from './validate.js';
export type {
  Outcome,
  Operator,
  Condition,
  HitPolicy,
  TableRule,
  DecisionTable,
  Attribute,
  Characteristic,
  Band,
  Scorecard,
  DecisionModel,
  Predicate,
  EvaluateOptions,
  TraceEntry,
  DecisionResult,
} from './types.js';
