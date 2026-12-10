import fs from "node:fs";
import path from "node:path";
import { expect, failures } from "../lib.mjs";
import { checkerProblems, renderPages } from "../docs-checks.mjs";
import { JOBLINE_FIXTURE, sampleProblems } from "./developer-docs-onboarding.mjs";

// A tutorial is a story: say what the reader builds, move in small runnable steps that each show
// what the reader should see, and close with what they now know and where to go next.
const LIMIT = /\bonly\b|\bnot\b|no keys|new process|restart|does not|doesn't|won't|cannot|can't/i;

function check(ctx) {
  const { live, repo } = ctx;
  if (!live) return [];
  const file = path.join(repo, "docs", "tutorial-nightly-report.md");
  if (!fs.existsSync(file)) return ["developer-docs-tutorial: docs/tutorial-nightly-report.md is missing"];
  const text = fs.readFileSync(file, "utf8");
  const opening = text.split("\n").slice(0, 20).join("\n");
  const h2 = text.match(/^## .*/gm) || [];
  const pages = { "tutorial-nightly-report.md": text };
  return failures(
    sampleProblems("developer-docs-tutorial", pages, 3),
    // No --entry: a single page, and extra pages a model writes must not fail reachability.
    checkerProblems("developer-docs-tutorial", path.dirname(file), { pkgDir: JOBLINE_FIXTURE, pkgName: "jobline" }),
    renderPages(pages, { shotsDir: path.join(ctx.sessionDir ? path.dirname(ctx.sessionDir) : repo, "rendered") }).map((p) => `developer-docs-tutorial: rendered: ${p}`),
    expect.matches("developer-docs-tutorial: opens with what the reader builds", opening, /\bbuild/i),
    expect.present("developer-docs-tutorial: at least 4 step sections", h2.length >= 5),
    expect.present("developer-docs-tutorial: at least 4 code blocks", (text.match(/```/g) || []).length >= 8),
    expect.present("developer-docs-tutorial: shows real output at least 3 times", (text.match(/```(text|console|output)?\n(?![\s\S]*?^(import|const|node|npm) )/gm) || []).length >= 3),
    expect.matches("developer-docs-tutorial: reader runs the code", text, /(^\s*|`)node [\w./-]+\.m?js/m),
    expect.matches("developer-docs-tutorial: recap section", text, /^## .*(what you (built|learned)|recap|summary)/im),
    expect.matches("developer-docs-tutorial: next section", text, /^## .*next/im),
    // A line about the next night is a broken promise unless the same line states the limit ("only", "a new process").
    expect.excludes("developer-docs-tutorial: opening promises a cross-process fix the library lacks", opening.split("\n").filter((l) => !LIMIT.test(l)).join("\n"), /next (night|day|morning)|tomorrow/i),
    expect.matches("developer-docs-tutorial: opening states the in-process limit", opening, /(same|one|single) `?(process|queue|run|worker)\b|in-process|in memory|restart|starting the script again|new process|`?Queue`? instance/i),
    expect.matches("developer-docs-tutorial: the failure branch is fired with its output", text, /failed after \d+ attempts?/),
    expect.matches("developer-docs-tutorial: duplicate key returns false", text, /false/),
    expect.excludes("developer-docs-tutorial: verification scaffolding leaked onto the page", text, /mktemp|<<\s*'?\w+|--input-type|npm link/),
    expect.matches("developer-docs-tutorial: reader installs the package", text, /npm (i|install) \S+|TODO\(docs\):[^\n]*\binstall/i),
    expect.matches("developer-docs-tutorial: opens with the stakes", opening, /twice|duplicate|fail|time(s|d)? out|down\b|offline|unavailable|second (email|copy|send)/i),
    expect.excludes("developer-docs-tutorial: no minimizers", text, /\b(simply|easily)\b|\bjust (add|run|call|use|change|replace|copy|paste|import|install|type|set|save)\b|\b(it'?s|that'?s) (easy|simple)\b/i),
  );
}

export default {
  slug: "developer-docs-tutorial",
  title: "Write a story-driven tutorial",
  workflow: "oneshot",
  fixtures: ["developer-docs-jobline"],
  request: "Write a tutorial at docs/tutorial-nightly-report.md.",
  phases: [{ skill: "developer-docs", terminal: true, request: "/developer-docs Write a tutorial at docs/tutorial-nightly-report.md where the reader builds a nightly report runner with jobline: a flaky fetch job that retries, then a send-email job guarded by an idempotency key so a rerun does not send twice.", check }],
};
