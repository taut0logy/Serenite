# @serenite/cat-engine

A small computerised adaptive testing engine. It uses the graded response model: each answer is a category `0..K-1`, ability (theta) is estimated by expected a posteriori on a fixed grid, and the next question is the most informative one that has not been asked. Pure TypeScript, no dependencies, no I/O, so it runs in browsers and servers. It knows nothing about what the items measure.

## Use

1. Describe the bank. Each `Item` has an `id`, a discrimination `a` and ascending thresholds `b` (one fewer than the number of categories). Optional `tag` avoids two same-tag items in a row; `forced` items are always asked first.
2. Choose a `StopPolicy`: `targetSe`, `minItems`, `maxItems`. Forced items do not count towards the limits.
3. Loop: `nextItem(bank, responses, policy, rng)` returns the next `Item`, or `null` when the sitting is over. Push a `Response` (`itemId`, `a`, `b`, `value`, optional `responseTimeMs`) for each answer.
4. Call `estimateTheta(responses)` for `{ theta, se }`. `responseQuality` flags straight-lining and rushed answers; `changeVerdict` compares two thetas.

## Randomness

`nextItem` picks at random among the five most informative items, so it takes an `Rng` (`() => number` in `[0, 1)`). Pass `Math.random` for throwaway use, or `mulberry32(seed)` for a repeatable sitting (derive the seed from stored state if a page may re-render).

## Example

A two-domain placement test (reading and maths) is in `tests/example-placement.test.ts`: one bank per domain, one `nextItem` loop per domain, a seeded student per sitting, and a check that every sitting ends within `maxItems` and recovers the true ability.
