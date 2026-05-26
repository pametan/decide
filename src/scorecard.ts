import type { DecisionResult, EvaluateOptions, Scorecard, TraceEntry } from './types.js';
import { evaluateCondition } from './conditions.js';

/** Evaluate a scorecard against an input, returning the score, band and trace. */
export function evaluateScorecard(
  card: Scorecard,
  input: unknown,
  options: EvaluateOptions = {},
): DecisionResult {
  let score = card.base ?? 0;
  const trace: TraceEntry[] = [];

  for (const characteristic of card.characteristics) {
    let attributeMatched = false;
    for (const attr of characteristic.attributes) {
      const result = evaluateCondition(attr.when, input, options);
      if (result.matched) {
        score += attr.points;
        trace.push({
          ruleId: characteristic.id,
          fired: true,
          detail: result.detail,
          points: attr.points,
          reason: attr.reason,
        });
        attributeMatched = true;
        break; // first matching attribute per characteristic
      }
    }
    if (!attributeMatched) {
      trace.push({ ruleId: characteristic.id, fired: false, detail: 'no attribute matched' });
    }
  }

  const band = card.bands.find((b) => score >= b.min && score <= b.max);
  return {
    outcome: band ? band.outcome : null,
    matched: band !== undefined,
    trace,
    score,
    band: band ? (band.label ?? `${band.min}-${band.max}`) : undefined,
  };
}
