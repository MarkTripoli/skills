# Quality bar

Pass-or-fail checks drawn from docs readers hold up as the standard: Stripe, Slack, shadcn/ui and react.dev. Correct docs pass the fact ledger; these checks separate correct docs from docs a reader enjoys using. Grade every page; a check that does not apply to the page is skipped, not passed. Step 4's `scripts/check-docs.mjs` tests the parts marked *(checker)*. Grade the rest by reading.

Contents:

- [Every page](#every-page)
- [Learning pages](#learning-pages)
- [Reference and errors](#reference-and-errors)
- [Samples, visuals and navigation](#samples-visuals-and-navigation)

## Every page

1. **The opening promises an outcome.** The first one or two sentences say what the reader will have or understand when they finish, then the prerequisites. No history, no marketing. ("When you finish, you will have a queue that retries a failed job.")
2. **One recommended next action.** An entry page names one first step, then routes by the reader's task ("Retry a failed job"), not by module or class name.
3. **Every page ends with the next concrete actions**, crossing between guide, concept and reference. *(checker)* The first mention of an API name on each page links to its reference entry, such as the `add()` entry on the reference page, when a reference page exists.
4. *(checker: concept pages)* **Warnings sit next to the risk, in a callout.** A security risk, data loss, or a common gotcha goes in a GitHub alert at the step it applies to: `> [!WARNING]`, `> [!IMPORTANT]`, `> [!NOTE]`, `> [!TIP]`. Background the main path does not need goes in `<details><summary>Deep dive: ...</summary>`, so the main path stays linear.
5. **Placeholders are visibly fake and say where the real value comes from**: `sk_test_...`, `xoxb-<your-bot-token>`, `YOUR_API_KEY` from "Settings > API keys". When the source does not say where, write a `TODO(docs):` gap.
6. **Permissions are named where they are needed.** A step or entry that needs a scope, role, token type or permission names the exact one at that step.

## Learning pages

7. **Every code block names its file** on the line before it ("Save this as `report.mjs`:"). A partial change marks elided code as `// ...` and the new lines with a trailing `// new` comment, never silently dropped context.
8. **Checkpoints.** A tutorial longer than three steps shows the whole file at each milestone, so a lost reader can resynchronize.
9. **The quickstart ends with a success check**: what to run, the exact output, and what it proves. When the product has test inputs for failure (a declined card, a forced timeout), show one.
10. **Branches are explicit.** When readers start from different places (new or existing project, CLI or manual), say so up front and give each path. An optional step says when to skip it.
11. **Concept pages say when to use it and when not**, give concrete best practices ("derive the key from the order ID, not a random value"), and state rules precisely enough to test: limits, defaults, lifetimes.
12. **Learning pages close with a recap** of the ideas the reader now holds, and a tutorial adds one or more challenges.

## Reference and errors

13. *(checker: Default column)* **A reference entry is complete on its own**: one-line purpose, a complete call example, the example's output or return value, every parameter with type, required and default, every enum value explained, what it returns, and its errors.
14. **Variants get examples.** After the minimal example, each significant option or variant gets its own example with a one-line purpose.
15. **Each error gets its exact message or code, its cause, and the fix.** When the outcome is unknown (a timeout after a request was sent), say so and say how to find out.

## Samples, visuals and navigation

16. *(checker)* **Every sample that shows output reproduces it.** Replayed in a new project, each named file and command prints exactly what the page shows. Samples use the reader's names, the package's idioms, and check the failure path the API reports ([code-samples.md](code-samples.md)).
17. *(checker: diagram shape)* **A flow gets a diagram, and the diagram is true.** A concept page whose mechanism is a flow, a lifecycle or more than two parts has a Mermaid diagram that renders, uses only ledger numbers and real names, and is followed by what to notice ([visuals.md](visuals.md)).
18. **The rendered page scans.** No diagram fails to render, nothing scrolls sideways, and no run of paragraphs passes about 200 words.
19. **A newcomer finds answers from the entry page.** Each common task's answer is at most three linked pages from the entry page, under a heading that names it.
