import type { Condition, DecisionModel, EvaluateOptions, Operator } from './types.js';
import { ExpressionError, parseExpression } from './expression.js';

const OPERATORS: Operator[] = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'nin', 'between', 'matches', 'exists'];

function validateCondition(cond: Condition, path: string, opts: EvaluateOptions, errors: string[]): void {
  if ('all' in cond) {
    cond.all.forEach((c, i) => validateCondition(c, `${path}.all[${i}]`, opts, errors));
  } else if ('any' in cond) {
    cond.any.forEach((c, i) => validateCondition(c, `${path}.any[${i}]`, opts, errors));
  } else if ('not' in cond) {
    validateCondition(cond.not, `${path}.not`, opts, errors);
  } else if ('predicate' in cond) {
    if (opts.predicates && !opts.predicates[cond.predicate]) {
      errors.push(`${path}: unknown predicate '${cond.predicate}'`);
    }
  } else if ('expr' in cond) {
    try {
      parseExpression(cond.expr);
    } catch (e) {
      errors.push(`${path}: invalid expression — ${(e as ExpressionError).message}`);
    }
  } else if ('field' in cond) {
    if (!OPERATORS.includes(cond.op)) errors.push(`${path}: unknown operator '${String(cond.op)}'`);
    if ((cond.op === 'in' || cond.op === 'nin') && !Array.isArray(cond.value)) {
      errors.push(`${path}: '${cond.op}' requires an array value`);
    }
    if (cond.op === 'between' && (!Array.isArray(cond.value) || cond.value.length !== 2)) {
      errors.push(`${path}: 'between' requires a [min, max] value`);
    }
  } else {
    errors.push(`${path}: unrecognised condition shape`);
  }
}

/**
 * Statically check a model for problems before runtime: unknown operators,
 * malformed expressions, unknown predicates (when a predicate set is supplied),
 * and overlapping or inverted scorecard bands. Returns a list of error strings
 * (empty when the model is valid).
 */
export function validateModel(model: DecisionModel, options: EvaluateOptions = {}): string[] {
  const errors: string[] = [];

  if (model.kind === 'table') {
    if (model.rules.length === 0) errors.push('table has no rules');
    model.rules.forEach((rule, i) => {
      const id = rule.id ?? `#${i}`;
      validateCondition(rule.when, `rule[${id}].when`, options, errors);
    });
  } else {
    if (model.characteristics.length === 0) errors.push('scorecard has no characteristics');
    model.characteristics.forEach((ch) => {
      if (ch.attributes.length === 0) errors.push(`characteristic '${ch.id}' has no attributes`);
      ch.attributes.forEach((attr, i) =>
        validateCondition(attr.when, `characteristic[${ch.id}].attr[${i}].when`, options, errors),
      );
    });
    const bands = [...model.bands].sort((a, b) => a.min - b.min);
    bands.forEach((b, i) => {
      if (b.min > b.max) errors.push(`band '${b.label ?? `${b.min}-${b.max}`}' has min > max`);
      const next = bands[i + 1];
      if (next && b.max >= next.min) {
        errors.push(`bands overlap: [${b.min}, ${b.max}] and [${next.min}, ${next.max}]`);
      }
    });
  }

  return errors;
}
