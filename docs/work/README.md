# Work tracking acceptance evidence

The screenshots below come from the isolated browser scenario in
[`tests/browser-work.cjs`](../../tests/browser-work.cjs). It exercises the real
work UI and API route against an isolated PGlite database with the account
ownership migrations applied. It uses synthetic accounts and does not read or
write production data.

## Screenshots

- [Home: attention, active work, progress, and quick access](home.png)
- [Verification: one assignment awaits a human test](verification.png)
- [History: failed test, reassignment, reports, and successful verification](history.png)
- [Journey: verified scope and different activity workflows](journey.png)

## Scenario covered

The browser test creates GestureOS, SignalDesk, August, Job hunting, Swing
trading, and NEST. It creates three independent GestureOS work items, assigns
two to different agents, pastes an implementation report, records a failed
test, reassigns the work, then records a new report and successful human
verification. It checks that sibling work remains unchanged and the event
history is retained.

It also records five portfolio checks, three applications, a completed NEST
research item, and a SignalDesk next action. The test checks the Home and
Journey views, mobile horizontal overflow, persistence after reload and a new
session, and isolation from a second account. It verifies that a stale write is
rejected without changing stored data.

Run it with:

```powershell
node tests/browser-work.cjs
```

The automated suite is run with `npm test`. The production build is checked
with `npm run build`.

## Current boundaries

- Agent execution is not connected. Agent names and reports are user-entered;
  a pasted report is evidence reported by its author, not independent proof.
- Reports are matched against explicit work-item titles. Ambiguous or
  unmatched text is shown for review rather than applied to multiple items.
- The workflow selector provides built-in activity types. Arbitrary
  user-defined state machines are not yet supported.
- The browser screenshots use synthetic data and demonstrate the implementation
  locally; they are not screenshots of a signed-in production account.
