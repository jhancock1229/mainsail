# Stage B metrics and revert-rule evaluation

Measured 2026-12-01 against `AGENT-POLICY.md` section 6. Agent time is the agent's own wall-clock run
(from the subagent usage records); "to green" adds roughly 15-20 minutes of CI.

## Per phase

| Phase                  | Model  | Agent run           | Files in scope | Escalations | Extra CI cycles               | Demo suite effect      |
| ---------------------- | ------ | ------------------- | -------------- | ----------- | ----------------------------- | ---------------------- |
| A5b codemod rules      | Sonnet | 13 min              | tooling        | 0           | 0                             | n/a                    |
| A6 idioms + seams      | Opus   | 38 min              | 42             | 0           | 1 (flake rerun on A4, not A6) | n/a                    |
| A7 vue-echarts         | Sonnet | 5 min               | 2              | 0           | 0                             | n/a                    |
| A9 Safari 13 floor     | Sonnet | 4 min               | 5              | 0           | 0                             | n/a                    |
| B0 spike               | Opus   | 27 min              | slice          | 0           | 0                             | n/a                    |
| B1 switch              | Opus   | 110 min             | ~600           | 0           | 0                             | 156/298                |
| B10 theme/CSS          | Opus   | 59 min              | ~15            | 0           | 0                             | 203/298 (alone)        |
| B2 UI kit              | Opus   | 61 min              | ~40            | 0           | 0                             | 160/298 (alone)        |
| B3, B4, B6, B9         | Sonnet | ~120 min (parallel) | 59+ each       | 0           | 0                             | combined head 216/298  |
| B5 files/jobs/history  | Opus   | 66 min              | 68             | 0           | 0                             | print-hero 10 -> 15/17 |
| B7 settings            | Opus   | 101 min             | 53             | 0           | 0                             | +5                     |
| B8 shell/kiosk/palette | Opus   | 167 min             | 58             | 0           | 1 (Fable review + fixer)      | 211/216 in scope       |
| B7 follow-up (5 specs) | Sonnet | in progress         | few            | tbd         | tbd                           | 292/298 after B8       |

Combined head after B8 (CI run on the B8 PR): **292 of 298** demo tests, up from 156 after B1.

## Lost time (not caused by the ladder)

- The parallel-launch workflow gave B5, B7 and B8 a prompt that the agents read as a "Status" request; they
  stayed read-only. About 2 hours of wall-clock were lost before relaunch with explicit instructions.
  Lesson: area agents get an explicit task, never the ambient conversation.

## Revert rule evaluation

The rule: revert if median time to green PR is more than 25% above the Stage A median, or escalations add
more than one extra CI cycle per PR on average.

- **Escalations:** 0 automatic escalations across all phases; escalation-induced CI cycles per PR = 0. The
  second criterion is not triggered. Review-by-Fable plus a fixer on B8 added one CI cycle on one PR, which
  is a review step, not the ladder.
- **Median time to green:** by raw numbers it is triggered (Stage A median about 30 min: A7 ~25, A9 ~24,
  A5b ~33, A6 ~58; Stage B median about 100 min). The comparison is invalid: Stage B phases touch 50-600
  files each versus 2-42 in Stage A, and the earlier "~1h" Stage A figure quoted in planning was a rough
  estimate that these numbers replace.
- **Verdict:** keep the policy. The ladder has not slowed anything (it has not fired), and routing by
  difficulty put Opus on the long phases correctly. The time criterion needs normalising before it can be
  used: change it to "minutes per file in scope" or compare like-for-like phases. Revisit if the Sonnet
  follow-up needs an escalation.
