---
"@marktripoli/skills": minor
---

developer-docs ships `scripts/check-docs.mjs`, a dependency-free checker the agent runs on its pages before scoring. It reports each problem as `page:line: rule: message` and exits 1 until the pages pass: links and heading anchors resolve, every page is reachable from the entry page, the first mention of each API name on a page sits beside a link to the reference (names come from an `api-names.txt` the agent writes from its fact ledger), concept pages hold no save-and-run steps and put a named risk in a callout, reference parameter tables have a Default column, samples lint clean and replay to the output the page shows, and diagrams are well formed. The developer-docs evals run the same script, so the skill and its grader share one rule set.
