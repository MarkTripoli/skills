---
name: review-code
description: Reviews the complete task diff against its requirements and tests and records only concrete, evidence-backed findings as a code-review artifact. Use when the user runs /review-code, asks for a code review of a branch or pull request, or after /verify-implementation or /fix-code-review passes; not for fixing findings (use /fix-code-review) or reviewing a plan (use agent-implementation-reviewer).
---

Read the [writing guide](https://github.com/MarkTripoli/skills/blob/main/shared/WRITING.md) and the [collection conventions](https://github.com/MarkTripoli/skills/blob/main/shared/CONVENTIONS.md) before drafting, revising, or replying; a checkout of the collection has both under `shared/`.

# Code Review

Review the complete change without editing product code; use read-only checks to confirm suspected issues. Save concrete findings or a clean review. Alternate `/review-code` and `/fix-code-review` until clean.

## Setup

Locate the task directory and read `task.md` per the conventions. Read `@file` args fully. Read `references/code_review_template.md`.

For delivery, require current verification when configured.

For a delivery task, save the output of `node <skill-dir>/references/contract.mjs revision <task-dir>` as `revision`, never a git hash, record the policy and baseline paths, and report the evidence still missing. A source change makes earlier verification, review, recording and inspection historical. `node <skill-dir>/references/contract.mjs status <task-dir>` reports currency; optional for manual work.

## Pin scope

Determine merge target: existing pull request base, else `base:` from `task.md`, else repository default branch. Record base branch, merge-base SHA, HEAD SHA, working changes, and commits after merge base. Review committed/working-tree changes against merge base. Files under the configured task root and unrelated
changes are not review subjects. Stop if base unresolved. Empty or incomplete scope is not clean.

## Requirements and tests

Read `task.md`/`ticket.md` and current indexed implementation source (prefer `planning.plan`, `planning.structure`, `design.tdd`, `design.prd`). Use current artifact summaries to avoid unrelated documents. Read repo instructions, changed tests, commits, and PR description before judging.

When `task.md` lists acceptance criteria, decide each one against the diff and tests. A criterion the change does not prove is a major-severity finding; a criterion the change contradicts is critical. When `review.verification` has a current iteration, read its items table first: a criterion recorded as `pass` with a
command and quoted output is proven; `fail` and `untested` items are findings to confirm.

When the validated index holds the prior review.code iteration, read only the `### CR-...` heading lines under its `## Critical and Required Findings`, and no finding body. Record each one in `## Previous Round` as `fixed`, `still open`, or `disputed`, decided from the current diff and the fix round's recorded reason,
never from the previous reviewer's reasoning. A `still open` entry is raised again under `## Critical and Required Findings` with a new identifier so the gate counts it. Round two and later judge only earlier findings, the builder's dispositions (`fixed` or `disputed: <evidence>`), and regressions in
`git diff <previous reviewed_commit>..HEAD`; a new issue outside that diff is an advisory (`follow-up`).

## Review

Trace behavior through callers/tests. Evaluate every applicable axis:

1. **Correctness:** requirements, null/boundary cases, failures, test validity, state, races, retries, lifecycle, cleanup, idempotency, persistence, migrations, compatibility.
2. **Readability:** precise names, direct flow, organization, unnecessary abstractions, dead code. Conditionals on unrelated paths/repeated branching = structural concerns.
3. **Architecture:** patterns, ownership, dependencies, duplication, coupling, abstraction, boundaries. Refactors reduce concepts, not relocate.
4. **Security:** untrusted inputs, authorization, secrets, parameterization, encoding, provenance, boundary validation.
5. **Performance:** N+1, unbounded queries/loops, blocking async, unnecessary renders, missing pagination, hot-path allocations.

Interfaces: accessibility, keyboard/pointer, responsive, manual/screenshot evidence.

## Health and severity

Clean: satisfies requirements and conventions, improves health, and has no critical/major findings. Preferences do not block.

Classify each finding by Type, Severity and Category, using the values in the template.

Gate on Severity: critical or major set `findings`. minor, trivial, and info are Advisories and do not prevent `clean`. CR- findings are `blocking`; ADV- findings are `follow-up`. Only an unmet acceptance criterion, wrong behavior, security, data loss, or a broken check may be critical or major; readability and
architecture concerns are advisories unless they cause one of those.

Structural: name smallest fix (collapse branches, separate orchestration/policy, move to owner, reuse helper, explicit boundary, delete pass-through, extract module).

Size: about 100 changed lines is easy to review, 300 is coherent, and 1000 or more needs a split check. When the change bundles unrelated concerns, or makes an already oversized file larger, raise one advisory (`ADV-`, severity minor) asking for a split. Size alone is never critical or major.

Dependencies: for each added or upgraded dependency, check that the existing stack cannot do the job, then the lockfile diff, maintenance, license, security advisories and changelog. Raise one finding per unrelated upgrade.

Code the change newly orphans (unused exports, helpers, flags, files) is a major finding when the task caused it. Do not ask to delete uncertain pre-existing code.

Findings cite the change: id, file:line, failure, evidence, fix. Advisories cite location, evidence, suggestion. No praise, nits, speculation or pre-existing issues.

Verify tests, build, manual checks and screenshots. Green checks alone are not sufficient.

## Save

Allocate the next immutable iteration through the conventions. Write `<task-root>/<slug>/artifacts/review/code/<NNNN>.md` using the template. Record `checkpoint: final`, `reviewed_commit` = HEAD, `reviewer_model` as the observed model (or `unobserved: <requested>`) and `round`; `contract.mjs review <task-dir> <file>`
checks the record (clean is approve, findings is changes). Set `findings` when actionable remain, `clean` when none, `blocked` when a gate failed; blocked is not clean. Save the review locally in the task directory without staging, committing, or pushing it.

Then run `node <skills-dir>/typed-judgment/judge.mjs axis-coverage <the staged file> --json`, where `<skills-dir>` is the directory that holds this skill (in a checkout, `skills/delivery`). Record each row's verdict, level, and confidence on that axis's `helper coverage` line, and the stderr provenance line under the
heading. An axis that comes back `skipped` or `asserted` was not examined against the pinned scope: examine it, rewrite that section with evidence from the changed code or the reason the axis does not apply, save again, and run the command once more. Run it at most twice and record what the second run says. A finding
the second pass turns up is a finding like any other and can change the status. Exit 3, no `node`, no `TYPESAFE_API_KEY`, or an `unclear` row: write `unavailable` on the lines it would have filled, decide those axes yourself, and say under `## Review Limits` that judgments were skipped.

Record the staged document once as the next immutable `review.code` iteration.

Keep task records local. Only `/review-code --comment` authorizes posting the saved review's concrete GitLab findings: require the reviewed head, post each as a line-anchored diff note with nested JSON positions through `glab api`, and verify each persisted `DiffNote`; report posting failures separately. Otherwise post nothing.

## Next

Read the one answer template the status selects.

- Findings: `references/code_review_findings_answer.md`, next `/fix-code-review @<artifact>`.
- Clean: `references/code_review_clean_answer.md`, next `/record-evidence`.
- Blocked: `references/code_review_blocked_answer.md`, stop until the gate runs. A blocker that needs a human goes to the orchestrator; run by hand, post it to the task's Slack thread per [feature-thread mode](https://github.com/MarkTripoli/skills/blob/main/skills/delivery/agent-slack-control-plane/references/feature-thread.md#post-a-blocker).

Use template only; include verified posting links or failures in `{summary}` for `--comment`. Fill `{artifact_link}` with the canonical task-root-relative path. End with one fenced `text` command. Legacy tasks without `index.json` follow the conventions.
