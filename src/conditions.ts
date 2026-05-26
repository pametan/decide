import type { Condition, EvaluateOptions, Operator } from './types.js';
import { evaluateExpression, getField } from './expression.js';

export class ConditionError extends Error {}

export interface ConditionResult {
  matched: boolean;
  detail: string;
}

function applyOperator(op: Operator, actual: unknown, value: unknown): boolean {
  switch (op) {
    case 'eq':
      return actual === value;
    case 'ne':
      return actual !== value;
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const a = Number(actual);
      const v = Number(value);
      if (!Number.isFinite(a) || !Number.isFinite(v)) return false;
      if (op === 'gt') return a > v;
      if (op === 'gte') return a >= v;
      if (op === 'lt') return a < v;
      return a <= v;
    }
    case 'in':
      return Array.isArray(value) && value.includes(actual);
    case 'nin':
      return Array.isArray(value) && !value.includes(actual);
    case 'between': {
      if (!Array.isArray(value) || value.length !== 2) return false;
      const a = Number(actual);
      const lo = Number(value[0]);
      const hi = Number(value[1]);
      return Number.isFinite(a) && a >= lo && a <= hi;
    }
    case 'matches': {
      const re = value instanceof RegExp ? value : new RegExp(String(value));
      return re.test(String(actual));
    }
    case 'exists': {
      const present = actual !== undefined && actual !== null;
      return value === false ? !present : present;
    }
    default:
      throw new ConditionError(`Unknown operator: ${String(op)}`);
  }
}

const short = (v: unknown): string => {
  if (v instanceof RegExp) return v.toString();
  if (typeof v === 'string') return `'${v}'`;
  return JSON.stringify(v);
};

/**
 * Evaluate a condition tree against an input, returning whether it matched and
 * a human-readable explanation for the trace.
 */
export function evaluateCondition(
  cond: Condition,
  input: unknown,
  options: EvaluateOptions = {},
): ConditionResult {
  const allow = options.allow ?? {};

  if ('all' in cond) {
    const parts = cond.all.map((c) => evaluateCondition(c, input, options));
    return { matched: parts.every((p) => p.matched), detail: `all(${parts.map((p) => p.detail).join(', ')})` };
  }
  if ('any' in cond) {
    const parts = cond.any.map((c) => evaluateCondition(c, input, options));
    return { matched: parts.some((p) => p.matched), detail: `any(${parts.map((p) => p.detail).join(', ')})` };
  }
  if ('not' in cond) {
    const part = evaluateCondition(cond.not, input, options);
    return { matched: !part.matched, detail: `not(${part.detail})` };
  }
  if ('predicate' in cond) {
    if (allow.predicates === false) throw new ConditionError('Predicate conditions are not allowed');
    const fn = options.predicates?.[cond.predicate];
    if (!fn) throw new ConditionError(`Unknown predicate: ${cond.predicate}`);
    return { matched: Boolean(fn(input)), detail: `predicate:${cond.predicate}` };
  }
  if ('expr' in cond) {
    if (allow.expressions === false) throw new ConditionError('Expression conditions are not allowed');
    return { matched: evaluateExpression(cond.expr, input), detail: `expr(${cond.expr})` };
  }
  // Fixed-operator leaf.
  if (allow.operators === false) throw new ConditionError('Operator conditions are not allowed');
  const actual = getField(input, cond.field);
  const matched = applyOperator(cond.op, actual, cond.value);
  const valuePart = cond.op === 'exists' ? '' : ` ${short(cond.value)}`;
  return { matched, detail: `${cond.field}(${short(actual)}) ${cond.op}${valuePart}` };
}
