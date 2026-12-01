# Ticket-to-PR verification

## Review gates

1. Read the issue and its acceptance criteria. Use Qodo Codebase Wisdom to check assumptions against the relevant files and history. Resolve unclear requirements with the maintainer before treating a behavior as agreed.
2. Run the tests that exercise the requested behavior and affected callers. Before committing, run Qodo local review on staged and unstaged changes with the issue and implementation decisions as context.
3. Before requesting merge, verify that the applicable checks passed and that Qodo completed a PR review on the current head. Use Review Resolver to inspect PR findings against the issue, code, and test evidence. Follow the project's approval requirements.
4. Resolve valid High and Medium findings across all categories. Report Low findings for maintainer judgment. After fixes, repeat affected checks and the review. Record evidence for disagreements. If a blocking finding remains, a required check or review is incomplete, or retries stop making progress, report what stopped the work and request maintainer review.
5. Check the repository's Qodo approval workflow after review. It adds the `Qodo approved` label on the reviewed commit when there are no Medium or higher findings across all categories and finding types and no approval guard applies. Changes to `packages/video-project/src/schema.ts` go to a maintainer for direct review. The maintainer checks applicable CI, test and acceptance evidence before deciding approval and merge.

## Workflow diagram

```mermaid
flowchart TD
  A[Read the issue and acceptance criteria] --> B[Check assumptions with Codebase Wisdom]
  B --> C{Requirements clear?}
  C -- No --> H[Ask the maintainer and record the decision]
  H --> B
  C -- Yes --> D[Implement and check the edge cases]
  D --> E[Run tests and Qodo local review before committing]
  E --> F{Checks pass and High or Medium findings resolved?}
  F -- Correctable --> D
  F -- Blocked --> X[Record the blocker and stop]
  F -- Yes --> G[Open or update PR and check current head]
  G --> R[Investigate PR findings using Review Resolver]
  R --> I{Required checks pass and current review is complete?}
  I -- Correctable --> D
  I -- Blocked --> X
  I -- Yes --> J{Any valid High or Medium findings open?}
  J -- Correctable --> D
  J -- Blocked --> X
  J -- No --> K[Flag Low findings for the maintainer]
  K --> M{Does an approval guard apply?}
  M -- Yes --> P[Route the protected change to a maintainer]
  M -- No --> Q[Check the Qodo approved label for the reviewed commit]
  P --> L[Maintainer checks evidence and decides approval and merge]
  Q --> L
  L -- Merge --> MAIN[Changes reach main]
  MAIN -- Day 16 baseline --> AS[Arnica runs a scan of main]
  AS --> AT[Maintainer inspects findings in the Arnica dashboard]
  AT -- Follow-up needed --> A
```

The Day 16 Arnica run was a scan-only baseline of `video-wizard#main` after the repository moved to `elfrontend-org`. Arnica completed SAST at 8:35:44 p.m. New York time on November 30, 2026, and reported 23 findings. Triage is done in **Risks → Code**. The existing CI, Qodo review, and human approval gates still apply.

## Example from Video Wizard

For [issue #23](https://github.com/el-frontend/video-wizard/issues/23), Codebase Wisdom tools located the WebVTT and SRT boundary in Studio. The literal-text regression failed before the draft fix and passed afterward. All 17 focused tests passed after the change.

Qodo local review found a styling regression beyond those tests. Re-exporting an imported styled cue would show the style tags as text in a WebVTT player. The next local review marked a separate variable-shadowing finding resolved and kept the styling finding open. The maintainer has a [draft PR #25](https://github.com/el-frontend/video-wizard/pull/25) with the evidence. The workflow stopped at the compatibility check. A PR review cannot replace that failing behavior check.
