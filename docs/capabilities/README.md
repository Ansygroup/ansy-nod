# Capability specs

One file per capability, one test file per capability, one measured number per capability.
A capability is not finished until all three exist; `scripts/capability-check.mjs` fails the
build when one is missing.

| Capability                | Spec                                           | Test                                | Measurement                                                                      |
| ------------------------- | ---------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------- |
| Proactivity               | [proactivity.md](proactivity.md)               | `tests/proactivity*.test.ts`        | 0 tests before, 28 after: 40 contract assertions, 14 gate tests, 1 database test |
| Design language           | [designlang.md](designlang.md)                 | `tests/designlang-app.test.ts`      | 3 runs, 91/125/128 tokens, median 2,776 ms, 2 of 3 primary colours exact         |
| Sandbox limits            | [sandbox-limits.md](sandbox-limits.md)         | `tests/sandbox-limits.test.ts`      | 2 tests before, 6 after over real bwrap, plus the policy mapping                 |
| Container per task        | [container-per-task.md](container-per-task.md) | `tests/container-per-task*.test.ts` | 13 tests without docker, 7 with; cold start unmeasured, budget 2 s               |
| Resume after interruption | [resume.md](resume.md)                         | `tests/resume-call.test.ts`         | 6 decisions, 4 statuses, 5 kinds, 6 tests                                        |
| Media buyer               | [media-buyer.md](media-buyer.md)               | `tests/media-buyer.test.ts`         | 5 tests: a $300 / 10-day plan, 6 refusal cases, 6 variants, 12 placements        |
| GitHub                    | [github.md](github.md)                         | `tests/github-app.test.ts`          | 8 bundled apps, 1 GitHub endpoint, 1 read contract, 2 tests                      |
| Film studio               | [film-studio.md](film-studio.md)               | `tests/film-studio.test.ts`         | 7 tests: 3 scenes to 15 s / 480 frames at 30 fps, 3 cues, 12 refusals            |
| Logo design               | [logo-design.md](logo-design.md)               | `tests/logo-design.test.ts`         | 1 skill, 13 references, 7 scripts and 2 templates checked, 0 images shipped      |
| Operations                | [ops.md](ops.md)                               | `tests/ops.test.ts`                 | 6 tests: 3 checks to a degraded rollup, 28 copies, $100 split to the cent        |

## The published page

`docs/public/capabilities/index.html` is built from `catalog.json`, which is the one place a
capability's status, path, test and measurement are written. `scripts/capability-check.mjs` fails
when the page and the catalog disagree, when a spec has no row, when a row names a test that does
not exist, or when a row marked working has no path, test or number. Regenerate the page with
`node scripts/capability-check.mjs --write`, then run `pnpm format`.

## Adding a capability

1. Copy the five headings below into `docs/capabilities/<name>.md`.
2. Add `tests/<name>.test.ts` (or `<name>-<aspect>.test.ts`) starting with the same name.
3. Fill the Measurement line with a number measured before and after.
4. Add the row here and in `catalog.json`, then regenerate the page.

## Spec headings

- **Inputs** — every accepted shape, with its limits.
- **Outputs** — what the caller gets back, including partial and empty results.
- **Rules** — the behaviour that must hold, including ordering and de-duplication.
- **Rejections** — each refusal with its exact message.
- **Measurement** — the number before, the number after, and how it was taken.
