# Agent routing and escalation policy (Stage B)

Status: trial, adopted 2026-12-01. Revert rule at the bottom.

## 1. Route by difficulty up front

- **Haiku / Sonnet**: mechanical, codemod-driven, well-specified phases (applying codemods, renames, fixture and test updates).
- **Opus**: design-heavy work (decorator layer, theming/CSS coupling, data-table, list and select conversions, anything the spike flagged as silent-breakage risk) and all reviews of hard phases.
- **Fable / Opus**: stuck cases and final review only.

## 2. Gate before pushing

Agents run `npm run verify` and the Cypress specs covering the touched area locally (the Cypress download hosts are allowlisted) before pushing. A push that fails locally-reproducible checks is an agent error, not a CI event.

## 3. Escalate on a repeatable failure only

1. CI fails: triage the log first.
2. Known flake (kiosk PIN dialog, redesigned-shell re-render, other timing "page updated while executing"): rerun failed jobs once. No escalation.
3. Repeatable failure: the same tier gets one fix attempt with the failure summary, then escalate one tier (Haiku -> Sonnet -> Opus -> Fable).
4. Cap: at most two escalations per PR. After that stop and report to the user.

## 4. Handoff

Each escalation receives: the original task, the current diff, and a short failure summary (failing check, error, what was tried). Default: continue from the latest diff; start clean from the original branch when the earlier attempts touched unrelated files.

## 5. Integrity rules

- A fix attempt must not skip, loosen or delete tests, selectors, lint rules or type checks to get green. Any edit to specs or lint/type config during a fix is flagged in the PR body for review.
- Green CI is necessary, not sufficient: B1 onwards must also pass the full demo suite and the visual baseline.

## 6. Revert rule (owner request)

Record per phase: agent start -> green PR wall-clock, number of CI cycles, number of escalations.
Revert to "choose the model by judgment, no automatic ladder" if either holds over any three consecutive phases:

- median wall-clock to green PR is more than 25% above the Stage A median, or
- escalations add more than one extra CI cycle per PR on average.
  Revert immediately if a phase is blocked by the ladder for more than two hours.
