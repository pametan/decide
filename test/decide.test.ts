import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  evaluate,
  evaluateTable,
  evaluateScorecard,
  evaluateExpression,
  parseExpression,
  validateModel,
  explain,
  createEvaluator,
  ExpressionError,
  ConditionError,
} from '../src/index.js';
import type { DecisionTable, Scorecard } from '../src/index.js';
import { lendingEligibilityTable, affordabilityScorecard, kycRiskTable } from '../src/examples.js';

// ---- Operators ----

test('fixed operators evaluate correctly', () => {
  const t: DecisionTable = {
    kind: 'table',
    name: 't',
    rules: [
      { id: 'r', when: { all: [
        { field: 'age', op: 'gte', value: 18 },
        { field: 'country', op: 'in', value: ['GB', 'IE'] },
        { field: 'score', op: 'between', value: [600, 800] },
        { field: 'ref', op: 'matches', value: '^ORD-' },
        { field: 'email', op: 'exists' },
      ] }, outcome: 'ok' },
    ],
  };
  const r = evaluate(t, { age: 30, country: 'GB', score: 700, ref: 'ORD-9', email: 'a@b.com' });
  assert.equal(r.outcome, 'ok');
  assert.equal(r.matched, true);
});

// ---- Hit policies ----

test('first-match wins and stops', () => {
  const t: DecisionTable = {
    kind: 'table', name: 't', hitPolicy: 'first',
    rules: [
      { id: 'a', when: { field: 'x', op: 'gt', value: 0 }, outcome: 'A' },
      { id: 'b', when: { field: 'x', op: 'gt', value: 0 }, outcome: 'B' },
    ],
  };
  assert.equal(evaluate(t, { x: 5 }).outcome, 'A');
});

test('priority picks the highest-priority match', () => {
  const t: DecisionTable = {
    kind: 'table', name: 't', hitPolicy: 'priority',
    rules: [
      { id: 'a', when: { field: 'x', op: 'gt', value: 0 }, outcome: 'A', priority: 1 },
      { id: 'b', when: { field: 'x', op: 'gt', value: 0 }, outcome: 'B', priority: 5 },
    ],
  };
  assert.equal(evaluate(t, { x: 5 }).outcome, 'B');
});

test('collect returns a list by default', () => {
  const t: DecisionTable = {
    kind: 'table', name: 't', hitPolicy: 'collect',
    rules: [
      { id: 'a', when: { field: 'x', op: 'gt', value: 0 }, outcome: 'A' },
      { id: 'b', when: { field: 'y', op: 'gt', value: 0 }, outcome: 'B' },
    ],
  };
  assert.deepEqual(evaluate(t, { x: 1, y: 1 }).outcome, ['A', 'B']);
});

test('collect + collectMerge merges object outcomes', () => {
  const t: DecisionTable = {
    kind: 'table', name: 't', hitPolicy: 'collect', collectMerge: true,
    rules: [
      { id: 'a', when: { field: 'x', op: 'gt', value: 0 }, outcome: { a: 1, shared: 'first' } },
      { id: 'b', when: { field: 'y', op: 'gt', value: 0 }, outcome: { b: 2, shared: 'second' } },
    ],
  };
  assert.deepEqual(evaluate(t, { x: 1, y: 1 }).outcome, { a: 1, b: 2, shared: 'second' });
});

test('fallback is used when nothing matches', () => {
  const t: DecisionTable = {
    kind: 'table', name: 't',
    rules: [{ id: 'a', when: { field: 'x', op: 'gt', value: 100 }, outcome: 'A' }],
    fallback: 'default',
  };
  const r = evaluate(t, { x: 1 });
  assert.equal(r.outcome, 'default');
  assert.equal(r.matched, false);
});

// ---- Scorecard ----

test('scorecard sums first matching attribute per characteristic and bands the score', () => {
  const card: Scorecard = {
    kind: 'scorecard', name: 's', base: 50,
    characteristics: [
      { id: 'c1', attributes: [
        { when: { field: 'a', op: 'gte', value: 10 }, points: -20 },
        { when: { field: 'a', op: 'lt', value: 10 }, points: 10 },
      ] },
    ],
    bands: [
      { min: 0, max: 49, outcome: 'low' },
      { min: 50, max: 100, outcome: 'high' },
    ],
  };
  assert.equal(evaluateScorecard(card, { a: 20 }).score, 30);
  assert.equal(evaluateScorecard(card, { a: 20 }).outcome, 'low');
  assert.equal(evaluateScorecard(card, { a: 5 }).outcome, 'high');
});

// ---- Safe expression evaluator ----

test('expression evaluator: comparisons, boolean logic, precedence, parens', () => {
  assert.equal(evaluateExpression('age >= 18 && country == "GB"', { age: 20, country: 'GB' }), true);
  assert.equal(evaluateExpression('a > 1 || b > 1', { a: 0, b: 5 }), true);
  assert.equal(evaluateExpression('!(x == 1)', { x: 2 }), true);
  assert.equal(evaluateExpression('(a || b) && c', { a: true, b: false, c: true }), true);
  assert.equal(evaluateExpression('left >= right', { left: 5, right: 9 }), false);
});

test('expression evaluator rejects unsafe / out-of-grammar input', () => {
  assert.throws(() => parseExpression('process.exit(1)'), ExpressionError); // function call
  assert.throws(() => parseExpression('1 + 1'), ExpressionError); // arithmetic
  assert.throws(() => parseExpression("a['b']"), ExpressionError); // index access
  assert.throws(() => parseExpression('a ==' ), ExpressionError); // dangling
});

test('a bare identifier resolves safely to a field (no globals)', () => {
  // `process` is just an unknown field on the input -> undefined -> falsy.
  assert.equal(evaluateExpression('process', {}), false);
});

// ---- Custom predicates ----

test('custom predicates run and can be disallowed', () => {
  const t: DecisionTable = {
    kind: 'table', name: 't',
    rules: [{ id: 'p', when: { predicate: 'risky' }, outcome: 'flag' }],
  };
  const opts = { predicates: { risky: (i: unknown) => (i as { score: number }).score < 500 } };
  assert.equal(evaluate(t, { score: 400 }, opts).outcome, 'flag');
  assert.throws(() => evaluate(t, { score: 400 }, { allow: { predicates: false } }), ConditionError);
});

// ---- validateModel ----

test('validateModel flags bad operators, bands and unknown predicates', () => {
  const bad: DecisionTable = {
    kind: 'table', name: 'b',
    // @ts-expect-error intentional bad operator
    rules: [{ id: 'r', when: { field: 'x', op: 'gtt', value: 1 }, outcome: 'x' }],
  };
  assert.ok(validateModel(bad).some((e) => e.includes('unknown operator')));

  const overlapping: Scorecard = {
    kind: 'scorecard', name: 's',
    characteristics: [{ id: 'c', attributes: [{ when: { field: 'a', op: 'gt', value: 0 }, points: 1 }] }],
    bands: [{ min: 0, max: 50, outcome: 'a' }, { min: 40, max: 100, outcome: 'b' }],
  };
  assert.ok(validateModel(overlapping).some((e) => e.includes('overlap')));

  const validExamples = [lendingEligibilityTable, affordabilityScorecard, kycRiskTable];
  for (const m of validExamples) assert.deepEqual(validateModel(m), []);
});

// ---- explain ----

test('explain returns the fired reasons', () => {
  const r = evaluate(lendingEligibilityTable, { age: 16, employmentMonths: 24, incomeMonthly: 3000 });
  assert.equal(r.outcome, 'decline');
  assert.deepEqual(explain(r), ['Applicant is under 18']);
});

// ---- Example models ----

test('example: affordability scorecard refers a thin-file applicant', () => {
  const r = evaluate(affordabilityScorecard, { age: 22, incomeMonthly: 1800, existingDebt: 900 });
  // base 50, existingDebt>=500 -> -15, age<25 -> -5 => 30 -> decline band
  assert.equal(r.score, 30);
  assert.equal(r.outcome, 'decline');
});

test('example: kyc-risk merges matching risk flags', () => {
  const r = evaluate(kycRiskTable, { country: 'IR', pep: true, expectedMonthlyVolume: 50000 });
  assert.deepEqual(r.outcome, { risk: 'high', review: true, pep: true, largeValue: true });
});

test('example: kyc-risk falls back to standard', () => {
  const r = evaluate(kycRiskTable, { country: 'GB', pep: false, expectedMonthlyVolume: 100 });
  assert.deepEqual(r.outcome, { risk: 'standard', review: false });
});

test('createEvaluator binds the model once', () => {
  const run = createEvaluator(lendingEligibilityTable);
  assert.equal(run({ age: 40, employmentMonths: 24, incomeMonthly: 3000 }).outcome, 'approve');
});
