import type { DecisionResult, DecisionTable, EvaluateOptions, Outcome, TableRule, TraceEntry } from './types.js';
import { evaluateCondition } from './conditions.js';

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Evaluate a decision table against an input. */
export function evaluateTable(
  table: DecisionTable,
  input: unknown,
  options: EvaluateOptions = {},
): DecisionResult {
  const policy = table.hitPolicy ?? 'first';
  const trace: TraceEntry[] = [];
  const matched: TableRule[] = [];

  for (const rule of table.rules) {
    const result = evaluateCondition(rule.when, input, options);
    trace.push({ ruleId: rule.id, fired: result.matched, detail: result.detail, reason: rule.reason });
    if (result.matched) {
      matched.push(rule);
      if (policy === 'first') break;
    }
  }

  if (matched.length === 0) {
    return {
      outcome: table.fallback ?? null,
      matched: false,
      trace,
    };
  }

  let outcome: Outcome | Outcome[];
  if (policy === 'priority') {
    outcome = matched.reduce((best, r) => ((r.priority ?? 0) > (best.priority ?? 0) ? r : best)).outcome;
  } else if (policy === 'collect') {
    const outcomes = matched.map((r) => r.outcome);
    if (table.collectMerge && outcomes.every(isPlainObject)) {
      outcome = Object.assign({}, ...(outcomes as Record<string, unknown>[]));
    } else {
      outcome = outcomes;
    }
  } else {
    // first
    outcome = (matched[0] as TableRule).outcome;
  }

  return { outcome, matched: true, trace };
}
