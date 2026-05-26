import type { DecisionModel, DecisionResult, EvaluateOptions } from './types.js';
import { evaluateTable } from './table.js';
import { evaluateScorecard } from './scorecard.js';

/** Evaluate any decision model (table or scorecard) against an input. */
export function evaluate(
  model: DecisionModel,
  input: unknown,
  options: EvaluateOptions = {},
): DecisionResult {
  return model.kind === 'table'
    ? evaluateTable(model, input, options)
    : evaluateScorecard(model, input, options);
}

/**
 * Bind a model and options once, returning a fast `(input) => result` function.
 */
export function createEvaluator(
  model: DecisionModel,
  options: EvaluateOptions = {},
): (input: unknown) => DecisionResult {
  return (input: unknown) => evaluate(model, input, options);
}

/**
 * Pull the human-readable reasons for the rules that fired — ready for an
 * audit line or an adverse-action explanation.
 */
export function explain(result: DecisionResult): string[] {
  return result.trace.filter((t) => t.fired).map((t) => t.reason ?? t.detail);
}
