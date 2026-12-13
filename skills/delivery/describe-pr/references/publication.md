# GitHub publication protocol

### 1. Check the title and identify the target

Use authenticated `gh` for the GitHub origin. Write the title for the whole change. Before creating or retitling, run `node scripts/check-commits.mjs --title "<title>"` when the project has it; otherwise validate against the Commits section of the collection conventions. Rewrite a failing title before sending it to GitHub.

If no PR exists, inspect the committed diff and commit or push only the authorized source changes. Keep task-root data uncommitted and private. Recheck the tested revision after any source-head change. With current verified captures, open a draft to obtain the PR number and attach the separate comment before ready publication: `gh pr create --draft --base <base> --body-file <scratch-path> --title "<title>"`. The provisional body is not final. The only exception before captures are verified is the attachment-hosting path below.

### 2. Verify the separate comment, then publish the final body

- **Comment.** Reuse and verify the exact existing evidence comment if its result, tested/head SHAs, and every recording/capture pair still match. Otherwise update it on recapture or post a replacement explicitly superseding it. To post, use `gh pr comment <number> --body-file <scratch-path>` with those exact fields. Read it back by ID and obtain its verified permalink on this PR. The body and comment are distinct destinations.
- **Body.** Add that permalink to the complete template and use `gh pr edit <number> --body-file <scratch-path>`; add `--title "<title>"` if correcting a nonconforming title. Follow the ownership rules below for every existing-body write. Keep evidence receipts and seals unchanged.
- **Readback.** Fetch the full PR and the exact comment again. Confirm URL, title, number, base and head, required sections, every revision/type/URL pair, each Recorded tests row and cue, and preserved body text. Verify that each direct capture is still the original recording.

### 3. Check current proof and readiness

Run the installed proof checker from the task worktree (in a collection checkout, use `shared/publication-proof.mjs`):

```bash
node <skill-dir>/references/publication-proof.mjs <task-dir> <repo-root> <pr-number>
```

The command checks current review and required verification against the hosted head/base, full body, exact same-PR comment, capture bytes, and recorded tests. It does not require a local description or evidence receipt. `stale` requires current review and recapture; `incomplete` requires repairing the missing proof.

Mark a draft ready with `gh pr ready <number>` only after the proof command passes. Re-fetch the PR to confirm it is ready at the verified head. Any failed upload, comment, body readback, or proof check means publication is incomplete; do not advance a draft. Remove transient publication drafts on success. Keep sealed captures and provenance attachments at their recorded external paths.

An optional Claude Bash `PreToolUse` guard uses this proof command when `SKILLS_PUBLICATION_TASK_DIR` names this task. Perform the same check regardless of hook registration or runtime.

Direct feature-thread visibility updates only its existing root per agent-slack-control-plane. Slack failures are reported without changing publication outcome unless Slack was requested as a gate.

### Existing body ownership

Serialize local writers and refetch the full host body immediately before each write. Replace only identifiable delivery-owned sections, including superseded evidence and legacy summaries. Preserve unrelated human text and the complete `<!-- skills:babysit:begin -->` / `<!-- skills:babysit:end -->` section byte-for-byte. Reconcile uncertain ownership or partial, duplicate, nested, or conflicting markers before writing; only babysit edits those markers. If the live body changed since drafting, merge the new delivery content into the refreshed body.

GitHub has no documented atomic expected-body guard. Read back preserved text after each write. A mismatch makes publication incomplete; reconcile against the live body instead of restoring a stale draft.

### Draft solely to host an attachment

If GitHub PR upload is the only available host and the original capture is ready to upload, open a provisional draft using the command above. Use the authenticated PR comment box to upload the attachment. Return to `/record-evidence` to inspect the hosted bytes and seal the capture, then complete the current delivery prerequisites before publishing. A local path without a hosting path does not authorize a draft.

For an existing draft waiting on upload, the provisional check is:

```bash
node <skill-dir>/references/publication-proof.mjs <task-dir> <repo-root> <pr-number> --draft-host-capture
```

`allowed: true` here means only that the existing draft can host the upload; `ready: false` and `status: "incomplete"` are not publication approval. After upload and verification, return to step 2 and run the normal proof command before marking it ready.

