# Capability specs

One file per capability, one test file per capability, one measured number per capability.
A capability is not finished until all three exist; `scripts/capability-check.mjs` fails the
build when one is missing.

| Capability      | Spec                             | Test                           | Measurement                                                                                            |
| --------------- | -------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Design language | [designlang.md](designlang.md)   | `tests/designlang-app.test.ts` | 3 runs, 91/125/128 tokens, median 2,776 ms, 2 of 3 primary colours exact                               |
| Media buyer     | [media-buyer.md](media-buyer.md) | `tests/media-buyer.test.ts`    | 5 tests: a $300 / 10-day plan, 6 refusal cases, 6 variants, a 2-round schedule, 12 verified placements |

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
