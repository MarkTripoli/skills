Ticket: [{TICKET_ID}]({TICKET_URL}) | Task: `{TASK_SLUG}` | Walkthrough: [{PR_WALKTHROUGH_URL}]({PR_WALKTHROUGH_URL})

Remove unused header fields and omit these instructions from the PR.

## Purpose

{Who or what hit the old behavior, what happens now, and why it matters. One or two sentences.}

## Change outline

{Teach how the change works. Name the real caller or consumer, the boundary or state it touches, and the rule that changed. Use one teaching view, or a sentence for a simple local change. Put observations from actual runs in Evidence instead.}

## Acceptance criteria

Omit when `task.md` states none.

- {One criterion in task order, with the deciding check or a reference to its Recorded tests row. Name any criterion still unmet and what is missing.}

## Special things to note

- {Compatibility, migration, rollout, or another material tradeoff a reviewer should not miss. Use `None.` when nothing needs special attention.}

## Evidence

For a local draft, report observed outcomes with the revisions tested. Compare before and after when both were observed; use a small table for comparable outcomes. State any missing hosted proof once. Skip the hosted fields and the Recorded tests schema below; test identifiers and private receipt references are not evidence cues.

For publication, keep these exact fields:

- result: passed
- tested: {FULL_TESTED_CODE_SHA}
- current head: {FULL_PR_HEAD_SHA}
- recording: {ui-video|cli-terminal|api-probe|agent-session}
- capture: {DIRECT_HOSTED_CAPTURE_URL}
- comment: {DISTINCT_COMMENT_PERMALINK_ON_THIS_PR}

For mixed surfaces, replace the unlabeled recording/capture pair with one pair per required surface using matching, distinct lowercase-hyphenated labels (for example `- recording browser-ui: ui-video` and `- capture browser-ui: {DIRECT_VIDEO_URL}`). Each label must appear in both description and comment.

### Recorded tests

| Test | Result | Capture | Cue |
|---|---|---|---|
| {Substantive observable behavior} | passed | {primary for unlabeled pair, otherwise exact capture label} | {Video timestamp or captured output line} |

Cover each capture label and every required behavior with passing rows. Describe the scenario and its observed outcome, not just the check name. For example: “After the connection dropped, the upload resumed at 64 MB instead of starting at zero.” Use an actual timestamp or output line so the reviewer can find the observation.

## Human Review

### Review targets

- {A decision or assumption worth human attention, with a diff anchor if useful. Use `None.` if no separate decision remains.}

### Verify

- [ ] {A remaining human check and its expected observation. If no extra check is needed, ask the reviewer to confirm the cited result supports the intended behavior.}

### Known limits

- {Untested scope or residual risk, with its reason and impact. Use `None.` if there is no material limit.}

Closes #{ISSUE_NUMBER}

Keep the closing line only when `task.md` has `issue: <number>`. Fill it with that GitHub issue number.
