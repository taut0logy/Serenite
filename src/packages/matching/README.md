# @serenite/matching

Match a person to groups by closeness in a small trait space. Pure TypeScript, no dependencies, no I/O. It knows nothing about what the dimensions or levels mean.

## Use

1. Name the dimensions (`dims`) and turn each person and group profile into a `Vector` with `toVector`. A missing key is 0, the population mean.
2. Describe placement rules as a `PlacementPolicy`: ordered `levels`, the level from which a group needs a lead, and the most groups one person may join.
3. Give `rankGroups` the member's facts, their vector and the candidate groups (`id`, `GroupFacts`, `profile`). It drops groups the member may not join, scores the rest 0..100 (`100 * exp(-distance / scale)`), sorts by score then id, and names the two dimensions that explain each match.
4. `checkEligibility` returns the first reason a member cannot join a group, or `null`. `alternatives` lists better-scoring groups by at least a margin.
5. `blend` moves a hand-written group profile towards the average of its real members (`centroid`) as members join.

## Example

Tutoring groups ranked by reading, listening and speaking with CEFR levels: `tests/example-tutoring.test.ts`.
