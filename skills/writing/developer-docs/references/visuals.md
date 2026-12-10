# Visuals and page layout

A diagram earns its place when the reader would otherwise hold a flow, a lifecycle or several parts in their head. A page earns a second look when a reader can scan it. Step 4 renders each page and checks both.

Contents:

- [When to draw](#when-to-draw)
- [How to draw](#how-to-draw)
- [Layout a reader can scan](#layout-a-reader-can-scan)

## When to draw

| What the reader must follow | Use |
| --- | --- |
| A flow with three or more steps or a decision (retry or give up) | Mermaid `flowchart` |
| Calls between parties over time (client, server, webhook) | Mermaid `sequenceDiagram` |
| A lifecycle of states (queued, running, failed) | Mermaid `stateDiagram-v2` |
| Values that change step by step (backoff delays, attempts) | A table |
| Options or variants compared on the same points | A table |
| One fact | A sentence; no diagram |

A concept page whose mechanism is a flow or has more than two parts always gets a diagram. A diagram that restates one sentence is decoration; cut it.

## How to draw

- Use Mermaid in a fenced `mermaid` block: GitHub and most docs sites render it, and it stays reviewable as text. When the repository's docs use another diagram tool, use that.
- Every label, number and arrow is a fact from the ledger, using the code's real names (`run()`, `JobFailedError`). A diagram with a wrong number misleads just as prose does.
- Keep it to one idea and about nine nodes. Split a larger one.
- Introduce it in a sentence ("The queue runs each job like this:") and follow it with a sentence on what to notice. Every fact in the diagram also appears in the prose or a table, so a reader who cannot see the diagram loses nothing.

## Layout a reader can scan

- No more than about 200 words of paragraphs in a row. Break the run with a heading, a list, a table, a code block or a callout.
- A heading at least every screen, in the reader's words, so a reader scanning headings sees the page's path.
- Reference parameters, return fields and error codes go in tables, never in paragraphs.
- Callouts are for risk and gotchas, at most about one per screen; more and readers skip them all.
- Nothing scrolls sideways at a typical docs column (about 800 pixels): wrap long code lines and keep tables to five columns or fewer.
