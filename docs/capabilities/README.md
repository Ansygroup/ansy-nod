# Capability specs

One file per capability, one test file per capability, one measured number per capability.
A capability is not finished until all three exist; `scripts/capability-check.mjs` fails the
build when one is missing.

| Capability                        | Spec                             | Test                           | Measurement                                                              |
| --------------------------------- | -------------------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| Source monitoring and event waits | [proactivity.md](proactivity.md) | `tests/proactivity*.test.ts`   | 40 contract assertions, 14 gate tests, 1 database test on Postgres       |
| Design language                   | [designlang.md](designlang.md)   | `tests/designlang-app.test.ts` | 3 runs, 91/125/128 tokens, median 2,776 ms, 2 of 3 primary colours exact |
| GitHub                            | [github.md](github.md)           | `tests/github-app.test.ts`     | 8 bundled apps, 1 GitHub endpoint, 1 read contract, 2 tests              |

## Adding a capability

1. Copy the five headings below into `docs/capabilities/<name>.md`.
2. Add `tests/<name>.test.ts` (or `<name>-<aspect>.test.ts`) starting with the same name.
3. Fill the Measurement line with a number measured before and after.
4. Add the row here.

## Spec headings

- **Inputs** — every accepted shape, with its limits.
- **Outputs** — what the caller gets back, including partial and empty results.
- **Rules** — the behaviour that must hold, including ordering and de-duplication.
- **Rejections** — each refusal with its exact message.
- **Measurement** — the number before, the number after, and how it was taken.
