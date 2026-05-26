# Contributing

Thanks for considering a contribution.

## Getting started

```sh
npm install
npm test
```

## Guidelines

- **Explainability is the product.** Every change must keep the trace accurate
  and the result deterministic. Add a test for any new operator, hit policy or
  edge case, and assert on the trace, not just the outcome.
- **Keep the expression language safe and small.** It is strictly comparisons +
  boolean logic. No arithmetic, function calls, member access, `eval` or
  `Function` — ever. New syntax must come with rejection tests for anything
  outside the grammar.
- Keep the package dependency-free and the public API small and tree-shakeable.
- Run `npm run typecheck` and `npm test` before opening a PR. CI runs on Node 24.

## Reporting issues

Share the model and input (use synthetic/example data only), the result and
trace you got, and what you expected. For security issues — especially anything
that lets rule text escape the safe evaluator — see [SECURITY.md](./SECURITY.md).
