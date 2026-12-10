---
"@marktripoli/skills": patch
---

Evals: `--model claude-code/<model>` runs a phase in Claude Code on the operator's sign-in, so Anthropic models run through Claude Code while OpenAI and opencode-go models run through omp. The developer-docs checks now replay commands given in shell blocks, prose edits and whole-file replacements; grade split concept pages together; resolve entry-page links by path; and no longer flag correct wording (an `Errors:` line, "just failed", a warning about the checkout, or a `TODO(docs)` install gap).
