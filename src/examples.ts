import type { DecisionTable, Scorecard } from './types.js';

/**
 * Ready-made example models. Import them for reference, copy them as a starting
 * point, or run them as-is:
 *
 * ```ts
 * import { evaluate } from '@pametan/decide';
 * import { affordabilityScorecard } from '@pametan/decide/examples';
 * evaluate(affordabilityScorecard, { age: 22, incomeMonthly: 1800, existingDebt: 900 });
 * ```
 *
 * All inputs and thresholds here are illustrative, not regulatory guidance.
 */

/**
 * Example 1 — a lending eligibility decision table (first-match).
 * Shows fixed operators alongside an expression-string rule.
 */
export const lendingEligibilityTable: DecisionTable = {
  kind: 'table',
  name: 'lending-eligibility',
  hitPolicy: 'first',
  rules: [
    {
      id: 'under-18',
      when: { field: 'age', op: 'lt', value: 18 },
      outcome: 'decline',
      reason: 'Applicant is under 18',
    },
    {
      id: 'insufficient-tenure',
      when: { expr: 'employmentMonths < 6' },
      outcome: 'refer',
      reason: 'Less than 6 months in current employment',
    },
    {
      id: 'low-income',
      when: { field: 'incomeMonthly', op: 'lt', value: 1200 },
      outcome: 'refer',
      reason: 'Monthly income below threshold',
    },
  ],
  fallback: 'approve',
};

/**
 * Example 2 — an affordability scorecard.
 * Each characteristic contributes the points of its first matching attribute.
 */
export const affordabilityScorecard: Scorecard = {
  kind: 'scorecard',
  name: 'affordability',
  base: 50,
  characteristics: [
    {
      id: 'debt-to-income',
      attributes: [
        { when: { expr: 'existingDebt >= incomeMonthly' }, points: -25, reason: 'Existing debt at or above monthly income' },
        { when: { field: 'existingDebt', op: 'gte', value: 500 }, points: -15, reason: 'Existing debt >= 500' },
        { when: { field: 'existingDebt', op: 'lt', value: 500 }, points: 5, reason: 'Low existing debt' },
      ],
    },
    {
      id: 'age',
      attributes: [
        { when: { field: 'age', op: 'lt', value: 25 }, points: -5, reason: 'Thin-file age band' },
        { when: { field: 'age', op: 'between', value: [25, 65] }, points: 5, reason: 'Core age band' },
      ],
    },
  ],
  bands: [
    { min: -100, max: 34, outcome: 'decline', label: 'below 35: decline' },
    { min: 35, max: 50, outcome: 'refer', label: '35-50: refer to underwriter' },
    { min: 51, max: 100, outcome: 'approve', label: 'above 50: approve' },
  ],
};

/**
 * Example 3 — a KYC risk table using collect + merge.
 * Every matching rule contributes to one merged risk-profile object.
 */
export const kycRiskTable: DecisionTable = {
  kind: 'table',
  name: 'kyc-risk',
  hitPolicy: 'collect',
  collectMerge: true,
  rules: [
    {
      id: 'sanctioned-country',
      when: { field: 'country', op: 'in', value: ['IR', 'KP', 'SY'] },
      outcome: { risk: 'high', review: true },
      reason: 'Country on the screening list',
    },
    {
      id: 'pep',
      when: { expr: 'pep == true' },
      outcome: { pep: true, review: true },
      reason: 'Politically exposed person',
    },
    {
      id: 'large-value',
      when: { field: 'expectedMonthlyVolume', op: 'gt', value: 10000 },
      outcome: { largeValue: true },
      reason: 'High expected transaction volume',
    },
  ],
  fallback: { risk: 'standard', review: false },
};
