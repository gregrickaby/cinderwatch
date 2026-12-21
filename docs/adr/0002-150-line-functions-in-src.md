# 0002. Functions in src/ are 150 lines or shorter

- Date: 2026-12-21
- Status: Accepted

## Context

`src/` had functions of hundreds of lines, the longest close to 1,000. They were hard to read and change ([issue #30](https://github.com/gregrickaby/cinderwatch/issues/30)).

## Decision

Functions in `src/` are 150 lines or shorter. oxlint enforces it with `max-lines-per-function` in `.oxlintrc.json`, test files excepted, and `npm run check` fails on a longer one.

## Consequences

- Split a long function by step into named functions. Never add a disable comment for this rule.
- Splitting passes shared state as parameters or typed objects. A per-frame split adds no new objects or closures.
- `tools/` and `worker/` are not covered.
