# Doc types

One shape per page type. Each lists what the reader holds when they arrive, the sections in order, and what fails the page.

Contents:

- [API reference](#api-reference)
- [SDK reference](#sdk-reference)
- [Quickstart](#quickstart)
- [Tutorial](#tutorial)
- [How-to guide](#how-to-guide)
- [Concept](#concept)
- [Migration guide](#migration-guide)
- [Troubleshooting](#troubleshooting)

## API reference

Reader: a developer mid-integration, looking up one endpoint. They scan; they do not read top to bottom.

Per endpoint, in this order:

1. `METHOD /path` as the heading, then one sentence on what it does.
2. Authentication and required scopes or permissions.
3. Path, query and header parameters: a table of name, type, required, default, constraints, description.
4. Request body: the schema as a table, then one complete example.
5. Responses: each status code with its body schema; one complete success example.
6. Errors: each error code or type, when it happens, and what the caller does about it.
7. Limits that apply to this endpoint: pagination, rate limits, size caps, idempotency.

Fails when: a parameter, default, status code or limit is absent from the source; an example would not pass the schema; the page explains concepts instead of linking to them.

An OpenAPI, GraphQL or protobuf schema in the repository is the source of truth for shapes. The handler code is the source of truth for behavior the schema does not state, such as defaults and error conditions. When the two disagree, document neither silently: flag the conflict.

## SDK reference

Reader: a developer in their editor who needs one signature or behavior.

Open with a short intro: the install line, the import line, and runtime requirements such as module format and minimum version. Then, per public class, function or method, primary entry point first (usually the class a user constructs), then in the order the package exports them:

1. The signature exactly as the language writes it, in a code block.
2. One sentence on what it does.
3. Parameters: name, type, required, default, constraints.
4. Return value: type, and what it holds.
5. Errors or exceptions it raises, and when. Every entry has this line; write `Errors: none` when there are none.
6. Lifecycle facts an example depends on, such as "`run()` empties the queue; the instance can be reused".
7. A minimal example that calls it, with imports, followed by its output or return value. Every entry has its own; pointing to another page's example breaks lookup.

When the implementation is a placeholder, say so once in a labeled note under the intro, not in every table cell.

Every parameter table on the page has the same columns: name, type, required, default, description. Document public surface only. A name that is not exported, or is marked private or internal, stays out. Keep the package's own names and casing.

Fails when: a method that does not exist appears; a default differs from the code; an example uses an import path the package does not export.

## Quickstart

Reader: a developer evaluating the product, who will give it about five minutes.

1. One sentence on what they will have at the end ("When you finish, you will have ...").
2. Prerequisites: versions, accounts, keys. Each with where to get it.
3. Install: one command per supported package manager.
4. Configure: the minimum, usually one credential.
5. First call: one complete, copy-pasteable program and its expected output.
6. Next steps: two or three links, each to a task the reader likely wants next.

At most about seven steps. No options, no alternatives, no explanation beyond one clause. Anything optional goes to a how-to.

Fails when: the program does not run as pasted; a prerequisite appears after the step that needs it; the expected output is missing.

## Tutorial

Reader: a learner who wants to build one named thing and understand it on the way.

1. **What you will build**: the problem first, as a short scene ("Every night a job emails finance a report. Last Tuesday the source timed out and nobody got it; on Wednesday a rerun sent it twice."), then the finished result that solves it, ideally shown as its final output.
2. **Before you start**: prerequisites and the starting state: a new project directory and the install command a user runs.
3. **Steps**: each step adds one idea, shows the complete file or the complete change, tells the learner what command to run, shows the output, and then says what they should see and why. Explanation gets one or two sentences per step, placed after the output, tied to the scene from the opening.
4. **Break it on purpose** (optional, at most once): change one thing to a likely mistake, show the error the learner would see, and fix it. Use it where the real error is one learners meet.
5. **What you built**: restate the result, then name the two or three ideas the learner now holds, each linked to its concept page.
6. **Next**: one challenge that extends the result, and links to the reference pages the tutorial used.

The learner's code must be runnable at the end of every step, not only the last. Every error-handling branch the learner writes is triggered once, with its output shown. When a step changes an existing file, show the whole file after the change. Never say "simply" or "just"; if a step is simple, the learner will notice.

Fails when: a step's code does not run at that step; a step introduces two changes; the tutorial branches into options.

## How-to guide

Reader: a competent user with one goal. Titled by the goal: "Rotate an API key", not "API keys".

1. One sentence on the result and when you would want it.
2. Prerequisites.
3. Numbered steps, one action each, condition before instruction. Forks are allowed and named ("If you use Docker, ...").
4. Verify: how the reader confirms it worked.
5. Related: links to the reference for each thing used.

Fails when: it teaches background the reader did not ask for; it lacks a way to verify the result.

## Concept

Reader: someone who wants to understand how or why the system works, away from the keyboard.

1. What the thing is, in one or two sentences, and what problem it solves.
2. A concrete scenario before the mechanism.
3. How it works: the mechanism in a few steps. When the mechanism is a flow, a lifecycle or has more than two parts, draw it as a Mermaid diagram, and put values that change step by step (delays, attempts) in a table ([visuals.md](visuals.md)).
4. A short example and its real output, framed by what to notice, so the mechanism is seen once and not only described. Show it as an illustration; the save-and-run instructions belong in a quickstart, how-to or tutorial, which the page links.
5. Limits and tradeoffs: what was chosen, what it costs, and what it does not do (errors it does not distinguish, ordering and blocking, where state lives and for how long). A reader designs around these.
6. Links to the how-tos and reference pages that act on it.

No procedures. One example is not a procedure; a concept page that turns into steps is two pages.

## Migration guide

Reader: an existing user moving from version A to version B, who wants to know what will break.

1. Who must migrate, by when, and what happens if they do not.
2. Breaking changes, each as: what changed, before-and-after code, and how to find affected code (a search string or a lint rule).
3. Deprecations that still work, with removal dates when the source gives them.
4. Ordered upgrade steps, then how to verify.
5. Rollback, when the source supports one.

Source every change from the changelog, diff, or release notes. A breaking change missing from the guide is the worst failure a migration guide has.

## Troubleshooting

Reader: someone with an error message in front of them, arriving from a search.

Per problem:

1. The symptom as the heading, with the exact error text in code formatting so search finds it.
2. Cause, in one or two sentences.
3. Fix, as steps.
4. How to confirm it is fixed.

Order problems by how often readers hit them, when the source says; otherwise by the order a new user meets them.
