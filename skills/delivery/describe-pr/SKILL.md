---
name: describe-pr
description: Explains what a pull request changes, how it fits the system, and what proves it, then drafts it locally or publishes it and the evidence comment with gh. Use when the user runs /describe-pr, asks for a reviewer-facing PR description, or delivery evidence is ready to publish; not for answering review threads (use /resolve-pr-reviews).
---

Read the [writing guide](https://github.com/MarkTripoli/skills/blob/main/shared/WRITING.md) and the [collection conventions](https://github.com/MarkTripoli/skills/blob/main/shared/CONVENTIONS.md) before drafting, revising, or replying; a checkout of the collection has both under `shared/`.

# Pull Request Description

Write for a reviewer who was not on the task. Answer three questions in one skim: What changes? How does it work in this system? What proves it?

### 1. Load context

When there is a task, read `task.md` first, then select current verification, review, recording, and inspection records from `index.json` per the conventions. Scan numbered files only for a legacy task without an index. Read supplied `@file` inputs and the relevant task or ticket criteria. If an existing delivery's task is absent here, locate its original worktree rather than reconstructing a baseline.

An explicit local draft request uses the available diff and evidence, skips publication prerequisites and all remote writes (including pushes), and ends at step 4. It does not need a task directory or a GitHub draft PR. For publication without a task, open metadata under the resolved task root; authentic current proof is still required.

### 2. Read the change

Resolve the base from the existing PR (`gh pr view --json url,title,number,baseRefName,headRefName,headRefOid,body,isDraft`), then task `base:`, then the repository default (`git symbolic-ref --short refs/remotes/origin/HEAD`, or local `main` without a remote). Read `git diff <base>...HEAD` and the surrounding code. For a local draft, include requested uncommitted changes when present and distinguish them from the tested revision.

For `/deliver`, inspect `git diff --stat <base>...HEAD` and the approved slicing decision against `shared/SLICING.md`. Count generated files and lockfiles separately. Recut an oversized hand-written change into independently reviewable children before publication.

If the task has a plan, assign `agent-implementation-reviewer` to compare it with the implementation against the base and report only reviewer-relevant deviations. Read the worker's final result and verify material claims against the diff.

### 3. Confirm publishable evidence

For a local draft, read available results and record what was not tested or has no hosted proof. Otherwise:

1. Run `node <skill-dir>/references/contract.mjs status <task-dir>` for delivery tasks. Require authentic baseline/policy, current verification and clean review when required, and sealed recording and inspection. Only Hosted PR description may remain missing. Source changes invalidate those prerequisites; follow the contract's next action.
2. Account for every acceptance criterion. Derive the required UI, CLI, API, and agent surfaces from the behavior, not file extensions. Inspect each original capture at its direct GitHub user-attachment or raw gist URL: playable live video for UI; original invocation, tested full SHA, successful exit/status/outcome, and observed output for text. Screenshots supplement video. A reachable URL, MIME header, or receipt status alone does not establish proof.
3. Bind the tested revision to the current PR head. Behavior-changing differences require recapture. A failed test, a required but untested surface, or an unsupported, unverified, or stale capture blocks final publication. A GitHub draft solely for uploading an attachment follows the exception in `references/publication.md`; a local-only recording is not itself a reason to open one.

### 4. Write the reviewer brief

Read `references/pr_description_template.md`. Use its order and required headings. Add fields the target repository requires without replacing the delivery proof fields. Aim for at most 250 words of delivery-owned prose, excluding required evidence fields and rows. Keep facts needed for a merge decision even when they exceed that target.

- Explain the system rule before the proof. For a new subsystem or changed boundary, data model, timing, or behavior, read `references/show-me.md` and teach the change with one view in `## Change outline`. For a simple local change, use a sentence.
- Put observed outcomes in `## Evidence`, not in the teaching view. Select observations that would differ if the behavior broke. Keep routine check inventories, suite totals, and review rounds in the private records. State material deviations or gaps inline.
- Ask for a decision or check the reviewer still needs to make. Name the residual risk separately. Keep local receipt paths out of the description.
- Include a walkthrough only when asked: use `references/pr_walkthrough_example.html` with real diff nodes, save it outside the task root, and link only its approved hosted copy.

For an existing PR, fetch the full live body before drafting. Replace only identifiable delivery-owned content, including legacy sections that would duplicate the brief. Preserve human-owned text and babysit breadcrumbs according to `references/publication.md`.

Save the uncommitted body in scratch outside the resolved task root. For a local draft, give its path and name any missing proof. Stop without a publication claim or handoff.

### 5. Publish and report

Read `references/publication.md`. Follow its title check, comment-before-final-body ordering, readback, and current-head gate using `references/publication-proof.mjs`. A draft opened to host a capture is not final delivery.

After verified publication, use `references/pr_description_final_answer.md`. Link to the hosted PR. Summarize changed behavior and any material plan deviation; say `No plan file found` if none exists. End with its single fenced `text` handoff. Under `/deliver`, the orchestrator continues; by hand, the next command records approval.

For feedback, start from the live body. Reuse the verified comment when proof is unchanged. Behavior changes return through current verification, review, recording, and inspection before updating the evidence comment and final body.
