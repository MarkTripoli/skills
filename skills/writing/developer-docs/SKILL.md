---
name: developer-docs
description: Writes developer documentation pages, such as API and SDK references, quickstarts, tutorials, how-to guides, concept pages, migration guides and troubleshooting pages, from the code and schemas, with every name, default and limit traced to a source line and every code sample run or marked untested. Use when the user runs /developer-docs or asks to write or update API docs, SDK docs, a reference, a quickstart, a getting-started guide, a tutorial, a how-to or a migration guide; not for sentence-level editing or scoring of an existing text (use technical-writing) or a decision RFC (use rfc-six-pager).
---

Read the [writing guide](https://github.com/MarkTripoli/skills/blob/main/shared/WRITING.md) and the [collection conventions](https://github.com/MarkTripoli/skills/blob/main/shared/CONVENTIONS.md) before drafting, revising, or replying; a checkout of the collection has both under `shared/`.

# Developer docs

A developer page earns trust one fact at a time: the first wrong default or method that does not exist, and the reader stops believing the rest. This skill owns the page level: which page to write, its shape, and proof that what it says is true. The `technical-writing` skill owns the sentences; follow its rules for every page, and run its scorer before delivery.

`<skill-dir>` below means the directory holding this SKILL.md.

Copy this checklist and tick it off:

```
Docs progress:
- [ ] 1. Reader, task and page type chosen
- [ ] 2. Sources read; fact ledger built
- [ ] 3. Drafted in the page type's shape
- [ ] 4. Samples run; facts checked; quality bar passed
- [ ] 5. Scored and delivered
```

## 1. Choose the reader and the page type

Name the reader and the one task they arrive with. Then pick one type from [references/doc-types.md](references/doc-types.md) and load that type's section:

- Looking up one endpoint or signature: API reference or SDK reference.
- First success in minutes: quickstart.
- Learning by building one thing: tutorial.
- One goal, competent reader: how-to guide.
- Understanding why or how: concept.
- Moving between versions: migration guide.
- An error in hand: troubleshooting.

A request that spans types ("docs for the SDK", "onboard new users") becomes a set of pages. Say which pages you will write before writing them. A set always has an entry page (`index.md`, or the docs root the site uses) with:

1. What the product is and the problem it solves, in two or three sentences.
2. When to use it and when not to, when the source supports a limit (such as "in one process only").
3. A reading path in order: quickstart, then tutorial, then concepts, then reference. One line per page on what the reader gets from it.

Every other page links back to the entry page and forward to the next page on the path. Every page that exists is on the path. A set for an API, SDK or library always includes a reference page, so every other page can link API names to it.

Across a set:

- **One setup story.** Every page installs and imports the same way, from the reader's own project. Never have the reader write files inside the library's checkout.
- **Show every headline feature running.** Each feature the request names gets a runnable example with its real output somewhere on the path. A quickstart whose job never fails plus a code-free concept page leaves retries unshown; give the concept page a short example and its output. When the repository has docs, match its structure, file layout, front matter and existing page names; a docs site generator's conventions (Docusaurus, MkDocs, Mintlify and similar) outrank the shapes here.

## 2. Build the fact ledger from the sources

Read the sources before writing a word: schemas (OpenAPI, GraphQL, protobuf, JSON Schema), exported code and its types, tests, changelog, existing docs. Tests show real behavior and real inputs; prefer them for examples.

Keep a ledger of every fact the page will state, each with its source as `path:line`: names, signatures, types, required or optional, defaults, limits, status and error codes, version numbers, environment variables, commands. Keep it in working notes, not on the page. Also write the public API names from the ledger (exports and the methods a reader calls) to `api-names.txt` in working notes, outside the docs directory: one bare identifier per line (`Queue`, `add`, `run`, `JobFailedError`), with no receiver, no `new` and no parentheses. Step 4 checks each against the reference page.

- No ledger row, no claim. A default, limit, error or behavior you cannot find in the source stays off the page, or appears as a visible gap: `TODO(docs): <what is unknown and where you looked>`.
- When a comment, docstring, schema or existing doc disagrees with a real implementation, the code wins for behavior; state what the code does and flag the disagreement to the user.
- A placeholder is not an implementation. When a body is empty, stubbed, mocked, or marked as omitted or unfinished, the code proves nothing about behavior: document the contract its signature, types and doc comments state, and tell the user which entries rest on an unimplemented contract. Never document stub behavior ("returns `undefined`", "never throws") as the product's.
- Collect the limits a reader designs around, not only the mechanics: what is not retried or not validated, ordering and blocking, what state lives where and for how long, and what the feature does not protect against.
- Document only public surface. A name that is not exported or is marked internal stays out.
- Never invent rate limits, pricing, service-level agreements, version support, or performance numbers.

## 3. Draft in the type's shape

Follow the type's section order.

Learning pages (quickstart, tutorial, concept) tell a story. Reference pages do not.

- **Open with the stakes.** Before any mechanism, give one concrete situation the reader recognizes and what goes wrong without the feature: "The report source times out at 2 a.m. and nobody gets the report", "A rerun sends finance the same email twice". Mark invented values as an example. Check the scene against the fact ledger: the result the page builds must solve it. A feature that works only within one process cannot rescue a scene that spans a restart or the next night's run; pick a scene inside its limits, and state the limit in the opening, not after the last output.
- **Introduce one idea per step or section**, in the order the reader needs them, and name it when it appears ("This is an idempotency key").
- **Frame every output.** Before an output block, say what to run. After it, one or two sentences on what to notice and why it happened, tied to the idea the step introduced.
- **Close the loop.** The recap names each idea the reader now holds and links to the concept page that goes deeper.

Write for the reader's environment, not yours. Install the way the README or package manifest says a user installs it, and have the reader save each file and run it with a plain command (`node report.mjs`). Your verification setup, such as copying sources into a temporary directory, linking a local package, or heredoc scripts, stays off the page.

Then, for every type:

- Code samples follow [references/code-samples.md](references/code-samples.md): a whole program that runs as pasted, paired with its real output, one idea per sample, the reader's names and the package's idioms, the failure path checked, and nothing that breaks a copy button.
- Draw what the reader would otherwise hold in their head: a flow, a lifecycle, a sequence between parties, or more than two parts. [references/visuals.md](references/visuals.md) says which diagram or table fits and how to lay out a page a reader can scan.
- Use the repository's names exactly, including casing. One name per thing on every page.
- Link instead of repeating: a tutorial links to the reference for each call; a reference links to the concept page for the why. Link to doc pages, not source line ranges; a source link you keep must resolve from the page's own location.
- Import from the package name or the path a user has, never from a path that exists only in the repository layout you read.
- Headings are the reader's words for the task or the exact symbol name, so search lands on them. On a learning page, a section heading states the claim its output proves; write it after the section and check it against the output.

## 4. Verify the samples and the facts

1. Run the checker on the docs directory: `node <skill-dir>/scripts/check-docs.mjs <docs-dir> --entry <entry> --api <api-names.txt> --package <package-dir> --name <package-name>`. It replays every page as a reader would, in a new temporary project with the package installed under its name, and checks links and anchors, reachability from the entry page, API links to reference entries, page-type rules, sample lint and diagrams. Each error is one `page:line: rule: message` line. For a single page, `--entry` is that page. The replay skips an output marked `Not run:`. Fix every error, pasting the real output where a sample differs, and rerun until it exits 0. Keep the remaining warnings for the reply. For a package the checker cannot install, drop `--package` and `--name`, then replay the pages by hand the same way, never against production or with the user's real credentials.
2. A sample you cannot run (it needs a service, a paid account, or secrets) gets one line under it: `Not run: <reason>`. Tell the user which samples are untested.
3. Reread the page against the ledger: every name, default, limit, code, and every label and number in a diagram. Fix each mismatch.
4. Grade each page against [references/quality-bar.md](references/quality-bar.md), the checks that set Stripe, Slack, shadcn/ui and react.dev apart from merely correct docs. Fix each failed check that applies.
5. Look at the rendered page, not only the Markdown. Use the docs site's preview when the repository has one; otherwise render the Markdown with Mermaid in a browser tool when one is available. Check that every diagram renders, nothing scrolls sideways, and no run of paragraphs passes about 200 words. When no renderer is available, say so in the reply.
6. For a tutorial or quickstart longer than a screen, hand the page and nothing else to a fresh subagent playing the stated reader. Have it follow the page in a temporary directory and report the first step where it got stuck or the result differed. Fix that step and repeat once.
7. For a set of pages, hand only the docs to a fresh subagent with three or four tasks a newcomer arrives with ("make a job retry fewer times"). It starts at the entry page, follows links, and reports each answer with the page and heading it came from. Fix each task that took more than three pages or landed on no heading.

## 5. Score and deliver

Run the `technical-writing` scorer on each page: `node <technical-writing-dir>/scripts/score-prose.mjs <file>`, where `<technical-writing-dir>` is that installed skill's directory. Rewrite the sentences behind the largest costs until the score reaches 90 or after three rounds. Code blocks and literal strings are not prose; do not edit them to move the score.

Write each page to the requested path, or beside the existing docs. Then reply with:

- The pages written, each with its path and type.
- `Not run:` samples, with the reason, and the checker warnings that remain.
- `TODO(docs):` gaps and source conflicts the user must resolve.
- The prose score for each page.

When nothing is unresolved, say so in one line.
