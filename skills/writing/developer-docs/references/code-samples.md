# Code samples

A reader copies the sample before reading the prose around it. Each rule below is one a sample fails in practice. In step 4, `scripts/check-docs.mjs` runs every sample and flags the rules it can test: output that differs, placeholder names, unused imports, printed tautologies, CommonJS, prompts, bare fences and lines over 80 characters.

Contents:

- [It runs as pasted](#it-runs-as-pasted)
- [It shows one idea](#it-shows-one-idea)
- [It looks like the reader's code](#it-looks-like-the-readers-code)
- [It handles what can fail](#it-handles-what-can-fail)
- [It copies cleanly](#it-copies-cleanly)

## It runs as pasted

- A runnable sample is a whole program: imports, setup, the call, and a line that prints what the reader should see. A fragment that cannot run (a signature, one changed line) is labeled as such and never paired with output.
- Pair every runnable sample with its real output, captured from a run, in a separate `text` block right after the command that produced it.
- Make the output deterministic, so the reader's run matches the page: fixed example values instead of timestamps, random IDs or measured durations. Shorten delays the example does not teach (`baseDelayMs: 1`), and say that you did.
- On a quickstart, tutorial or how-to, name the file before the block ("Save this as `report.mjs`:") and the command after it ("Run `node report.mjs`:"). The checker replays the page in that order.
- On a reference or concept page, an example is an illustration: the code block, then its output block, with no save or run steps between them. The checker still runs it as a standalone file, and flags save-and-run steps on a concept page.

## It shows one idea

- Every line serves the idea the section introduces. No unused imports, variables or options.
- Print what the reader learns from: the return value, the state that changed, the error that came back. Never a tautology such as `instanceof` or `typeof` checks.
- On a learning page, keep a sample under about 25 lines. A checkpoint that shows the whole file is the exception.
- One minimal example first; then each significant option or variant gets its own example and a one-line purpose.

## It looks like the reader's code

- Use names and values from the reader's world: `send-invoice`, `order-1042`, `report-2026-01-15`. Never `foo`, `bar`, `test`, `job1` or `myFunction`. Mark invented values as an example.
- Write the language the way the package expects it: the module format the package ships (ES modules with top-level `await` for an ESM package, never `require`), current syntax (`const`, `async`/`await`), and the package's own recommended patterns. Never a deprecated API.
- One name for one thing across every page: if the quickstart calls the instance `queue`, so does every other page. Reuse one example story across the set.
- Comments say why, or point at what the output will show. A comment that restates the code is noise.

## It handles what can fail

- When the API reports failure through a return value or a result field (`add()` returns `false`, `run()` collects `failed`), at least one sample per page that uses the call checks it, and the page shows the failure output once.
- Never swallow an error in a sample (`catch {}`) or print a success line that does not depend on success.
- Credentials come from an environment variable or a visibly fake placeholder (`process.env.API_KEY`, `YOUR_API_KEY`), never a literal that looks real.

## It copies cleanly

- Every fence names its language; output uses `text`.
- Shell commands have no `$ ` prompt and no output mixed in, so a copy button pastes a working command.
- Keep lines at or under 80 characters, so the block does not scroll sideways on a docs site column.
