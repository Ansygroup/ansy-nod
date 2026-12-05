# Resume after interruption

A turn that stops mid-call leaves a tool call in flight. Today the resume path restarts at the
first unfinished step and asks again for every pending external step
(`src/shared/resume-plan.ts`, six tests). What it cannot do yet is say what happened to a call
that had already started, because the call itself is not persisted. This capability starts with
that decision, kept pure so it can be tested without a database.

## Inputs

- One pending call: `id`, `tool`, `kind` (`read`, `write`, `send`, `pay`, `publish`) and
  `status` (`pending`, `started`, `done`, `refused`), as the stopping turn last recorded it.
- The kind is the same set `resume-plan.ts` already uses, so a step and a call agree on what
  counts as external.

## Outputs

- `run`: the call may run now.
- `skip`: the call finished; running it again would duplicate the effect.
- `ask`: the result is unknown and the effect is external, so the owner decides.
- `refuse`: the call must not run until someone checks what landed, or asks again after a
  refusal.

## Rules

- A call recorded `done` is skipped, never replayed.
- A call recorded `pending` never reached the wire, so it runs.
- A call recorded `started` is judged by its kind: a read runs again, a local write is refused,
  and an external call (send, pay, publish) asks the owner because its result is unknown.
- A call recorded `refused` is not retried automatically; the refusal has to be revisited.
- The decision is pure: same input, same answer, no clock and no database.

## Rejections

- A call whose status is not one of the four recorded values is not accepted; the schema that
  stores it refuses the row rather than guessing a decision.
- An external call marked `done` without a recorded result is still skipped: the runtime treats
  the recorded status as what the turn knew, and a missing result is a gap to report, not a
  reason to run the call again.

## Measurement

Before: the resume path could only say "this step is not done" — 6 tests, none about a call
that had started, and nothing stored. After: 6 decisions covered by 6 tests in
`tests/resume-call.test.ts`, plus 1 database test in `tests/resume-persistence.test.ts` against
PostgreSQL 16.2 that stores two calls, reads back `run` for the one that never started and `ask`
for the interrupted send, then proves a re-record keeps one row, counts a second attempt and
keeps the idempotency key.

The store is `src/server/pending-calls.ts`: `record`, `load` and `decide` over one table,
`pending_tool_calls`, keyed by owner, turn and call id. What remains is the runtime calling
`record` around a tool call and `decide` when a turn resumes; the decision and the storage are
in place, the wiring is the next change.
