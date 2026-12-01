# Ticket-to-PR verification

Video Wizard uses the five phases of the [AI Development Framework V2](https://github.com/el-frontend/software-engineering-skills/blob/772fdb29ac782bc69e5593307967b045e8d4e199/docs/framework.md). Each phase leaves an artifact the next phase can read. The Qodo Hackathon added repository context, review and approval checks, and feedback from CI, Arnica, and Checkly.

## From skills to evidence

| Phase and skill                                                                                                                                                                          | What to record in Video Wizard                                                                                                                                                                                                                                                                                          | Hackathon evidence                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Requirements · [`ai-driven-prd`](https://github.com/el-frontend/software-engineering-skills/blob/772fdb29ac782bc69e5593307967b045e8d4e199/skills/ai-driven-prd/SKILL.md)              | Write the user outcome, scope, and testable acceptance criteria. A GitHub issue can hold the requirements for a small change. Link it in the PR so the reviewer can inspect the source.                                                                                                                                 | [Repository and ticket connection](https://github.com/orgs/qodo-hackathon/discussions/5#discussioncomment-20033449) · [Source requirements in review](https://github.com/orgs/qodo-hackathon/discussions/14#discussioncomment-20033574)                                                                             |
| 2. Project setup · [`init-claude-project`](https://github.com/el-frontend/software-engineering-skills/blob/772fdb29ac782bc69e5593307967b045e8d4e199/skills/init-claude-project/SKILL.md) | Check the existing instructions, runnable commands, and repository review rules. Video Wizard uses [AGENTS.md](../../AGENTS.md) for this phase.                                                                                                                                                                         | [Repository rules](https://github.com/orgs/qodo-hackathon/discussions/4#discussioncomment-20033290) · [WebVTT rule added and activated](https://github.com/orgs/qodo-hackathon/discussions/7#discussioncomment-20033653)                                                                                            |
| 3. Plan · [`generate-dev-plan`](https://github.com/el-frontend/software-engineering-skills/blob/772fdb29ac782bc69e5593307967b045e8d4e199/skills/generate-dev-plan/SKILL.md)              | Use Codebase Wisdom to locate the affected paths, time units, and tests. Break the work into testable tasks and record decisions that change scope or behavior.                                                                                                                                                         | [Codebase Wisdom investigation](https://github.com/orgs/qodo-hackathon/discussions/8#discussioncomment-20033412) · [Agent Session Review](https://github.com/orgs/qodo-hackathon/discussions/19#discussioncomment-20036077)                                                                                         |
| 4. Design · [`declarative-design`](https://github.com/el-frontend/software-engineering-skills/blob/772fdb29ac782bc69e5593307967b045e8d4e199/skills/declarative-design/SKILL.md)          | Link the screens or states a UI change needs. For a small change to an existing control, record the expected behavior with an example a reviewer can compare against the result.                                                                                                                                        | [Millisecond display acceptance criteria](https://github.com/elfrontend-org/video-wizard/issues/28)                                                                                                                                                                                                                 |
| 5. Execution · [`execute-plan`](https://github.com/el-frontend/software-engineering-skills/blob/772fdb29ac782bc69e5593307967b045e8d4e199/skills/execute-plan/SKILL.md)                   | Take one task through a failing test, implementation, passing checks, and a PR. For caption changes, use the [caption verification skill](../../.agents/skills/verify-caption-exports/SKILL.md). Attach the ticket to local Qodo review, verify CI and Qodo on the current PR head, and record the maintainer decision. | [Pre-commit review](https://github.com/orgs/qodo-hackathon/discussions/10#discussioncomment-20033456) · [Red-to-green CI](https://github.com/orgs/qodo-hackathon/discussions/20#discussioncomment-20036078) · [Approval workflow](https://github.com/orgs/qodo-hackathon/discussions/16#discussioncomment-20040226) |

The hackathon also tested a [one-shot launcher](https://github.com/orgs/qodo-hackathon/discussions/6#discussioncomment-20033781) that picked up one labeled issue and opened a PR after verification. The maintainer inspected the review findings and decided whether to merge.

## Review gates

1. Read the issue and its acceptance criteria. Use Qodo Codebase Wisdom to check assumptions against the relevant files and history. Resolve unclear requirements with the maintainer before treating a behavior as agreed.
2. Run the tests that exercise the requested behavior and affected callers. Before committing, run Qodo local review on staged and unstaged changes with the issue and implementation decisions as context.
3. Before requesting merge, verify that the applicable checks passed and that Qodo completed a PR review on the current head. Use Review Resolver to inspect PR findings against the issue, code, and test evidence. Follow the project's approval requirements.
4. Resolve valid High and Medium findings across all categories. Report Low findings for maintainer judgment. After fixes, repeat affected checks and the review. Record evidence for disagreements. If a blocking finding remains, a required check or review is incomplete, or retries stop making progress, report what stopped the work and request maintainer review.
5. Check the repository's Qodo approval workflow after review. It adds the `Qodo approved` label on the reviewed commit when there are no Medium or higher findings across all categories and finding types and no approval guard applies. Changes to `packages/video-project/src/schema.ts` go to a maintainer for direct review. The maintainer checks applicable CI, test and acceptance evidence before deciding approval and merge.

## Workflow diagram

```mermaid
flowchart TD
  A["1. Requirements and acceptance criteria"] --> B["2. Setup and repository rules"]
  B --> C["3. Plan with Codebase Wisdom"]
  C --> S{"Requirements clear?"}
  S -- No --> T["Get the maintainer decision and record it"]
  T --> C
  S -- Yes --> D["4. Design and expected behavior"]
  D --> E["5. Execution from failing test to passing checks"]
  E --> F["Qodo local review with ticket context"]
  F --> G{"Tests pass and valid High or Medium findings resolved?"}
  G -- Correctable --> E
  G -- Blocked --> X["Record the blocker for the maintainer"]
  G -- Yes --> H["Open or update the PR"]
  H --> I["CI and Qodo review on the current head"]
  I --> V["Investigate PR findings with Review Resolver"]
  V --> J{"Current review complete, checks pass, and valid High or Medium findings resolved?"}
  J -- Correctable --> E
  J -- Blocked --> X
  J -- Yes --> K["Report Low findings for maintainer judgment"]
  K --> L{"Does the approval guard apply?"}
  L -- Yes --> M["Route protected changes to a maintainer"]
  L -- No --> N["Check the Qodo approved label"]
  M --> O["Maintainer reviews evidence and decides on merge"]
  N --> O
  O -- Merge --> P["Changes reach main"]
  P -- Scan --> Q["Arnica scan of main"]
  P -- Monitored staging --> R["Checkly on the staging endpoint"]
  Q -- Follow-up finding --> A
  R -- Confirmed regression --> A
```

The Day 16 Arnica run was a scan-only baseline of `video-wizard#main` after the repository moved to `elfrontend-org`. Arnica completed SAST at 8:35:44 p.m. New York time on November 30, 2026, and reported 23 findings. Triage is done in **Risks → Code**. The existing CI, Qodo review, and human approval gates still apply to follow-up tickets. The maintainer took the Next.js update through those gates and checked the follow-up scan. [Day 16 Arnica evidence](https://github.com/orgs/qodo-hackathon/discussions/18#discussioncomment-20041112)

Checkly exercised the signed-out Studio project-list endpoint on temporary staging. The drill verified the alert and the next successful scheduled check. [Day 20 Checkly evidence](https://github.com/orgs/qodo-hackathon/discussions/22#discussioncomment-20041905)

## Example from Video Wizard

The following walkthrough maps the recorded subtitle-timing work to the five phases. It uses the artifacts produced during that run.

1. **Requirements.** [Issue #28](https://github.com/elfrontend-org/video-wizard/issues/28) asks the legacy subtitle editor to distinguish timestamps one millisecond apart, with exact timing preserved when the user edits or exports a cue.
2. **Setup.** A separate Codex session used the [clean-checkout setup](../../README.md#verify-subtitle-timing-from-a-clean-checkout) at [`cc9b628`](https://github.com/elfrontend-org/video-wizard/commit/cc9b62885a107a7359d3e403c65cb0dc789cfcd7). The frozen install, 12 focused tests, and web typecheck passed.
3. **Plan.** The [Agent Session Review](https://github.com/orgs/qodo-hackathon/discussions/19#discussioncomment-20036077) records the formatter, the test at a minute boundary, and the decision to convert seconds to integer milliseconds once at the display boundary.
4. **Design.** The existing label showed one more fractional digit. The acceptance example and component test distinguish `00:59.875 → 01:00.125` from `00:59.876 → 01:00.126`. [Original reviewed diff](https://github.com/elfrontend-org/video-wizard/commit/cc9b62885a107a7359d3e403c65cb0dc789cfcd7)
5. **Execution.** The regression failed before the change and passed afterward. [Qodo reviewed the original commit](https://github.com/elfrontend-org/video-wizard/pull/33#issuecomment-7288075437) and [the rebased PR head](https://github.com/elfrontend-org/video-wizard/pull/33#issuecomment-7298978513) with zero findings. The display change landed via [PR #32](https://github.com/elfrontend-org/video-wizard/pull/32). The tests and setup guide passed [CI on PR #33](https://github.com/elfrontend-org/video-wizard/actions/runs/46563443152) and merged after maintainer approval. [Merged revision](https://github.com/elfrontend-org/video-wizard/commit/8dff56b927f087861c158c38c1b5bb3b055d1785)

[Issue #23](https://github.com/elfrontend-org/video-wizard/issues/23) shows where the process stopped on a real regression. Qodo local review found that a draft re-exported genuine WebVTT styling as literal brackets. The maintainer held the draft at the compatibility check. A failing behavior test stops a merge even after a PR review completes. The follow-up preserved the styled cue, passed [the same CI workflow](https://github.com/elfrontend-org/video-wizard/actions/runs/46505868923), and merged in [PR #25](https://github.com/elfrontend-org/video-wizard/pull/25).
