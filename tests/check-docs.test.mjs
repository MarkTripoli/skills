import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { apiFindings, apiName, blocks, checkDocs, headings, links, lintFindings, linkFindings, pageFindings, pageType, reachabilityFindings, readPages, runSamples, slug } from "../skills/writing/developer-docs/scripts/lib/doc-checks.mjs";

const script = path.resolve("skills/writing/developer-docs/scripts/check-docs.mjs");
const pkgDir = path.resolve("evals/fixtures/developer-docs-jobline");
const fence = "```";
const rules = (findings) => findings.map((f) => `${f.page}:${f.line}:${f.rule}`);

const reference = `# Reference

## \`Queue\`

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| \`retries\` | number | \`3\` | Retries after the first attempt. |

## \`add()\`

Adds a job.

## \`run()\`

Returns a summary with these fields:

| Field | Type | Description |
| --- | --- | --- |
| \`done\` | string[] | Jobs that finished. |
`;

function docs(pages) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "check-docs-"));
  for (const [f, text] of Object.entries(pages)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  return dir;
}

test("links resolve to files and anchors to GitHub heading slugs", () => {
  const pages = {
    "index.md": "# Home\n\nSee [the reference](reference.md#add), [a typo](reference.md#ad), [gone](missing.md), [here](#home) and [the web](https://example.com).\n\n```md\n[not a link](nowhere.md)\n```\n",
    "reference.md": reference,
    "guides/one.md": "# One\n\nBack to [home](../index.md#home) and [`run()`](../reference.md#run).\n",
  };
  const found = linkFindings(pages);
  assert.deepEqual(rules(found), ["index.md:3:links", "index.md:3:links"]);
  assert.match(found[0].message, /no heading with the anchor #ad \(did you mean #add\?\)/);
  assert.match(found[1].message, /missing\.md, which does not exist/);
});

test("reachability lists pages no link chain reaches from the entry page", () => {
  const pages = { "index.md": "[Start](quickstart.md)\n", "quickstart.md": "[Ref](reference.md)\n", "reference.md": "# Ref\n", "orphan.md": "# Orphan\n" };
  assert.deepEqual(rules(reachabilityFindings(pages, { entry: "index.md" })), ["orphan.md:1:reachability"]);
});

test("api coverage: each name has a reference heading and its first mention per page sits beside a reference link", () => {
  const pages = {
    "reference.md": reference,
    "quickstart.md": "# Quickstart\n\n## Use `Queue`\n\nCreate a [`Queue`](reference.md#queue) and call `queue.add()`.\n\nLater, `run()` again.\n\nNow `backoffDelay(3)` waits.\n",
  };
  const found = apiFindings(pages, { names: ["Queue", "add", "run", "backoffDelay"] });
  assert.deepEqual(rules(found), ["reference.md:1:api-coverage", "quickstart.md:7:api-link", "quickstart.md:9:api-coverage"]);
  assert.match(found[0].message, /bare identifiers such as `Queue` or `add`/);
  assert.match(found[1].message, /\[`run\(\)`\]\(reference\.md#run\)/);
  assert.match(found[2].message, /write the entry or remove the claim/);
  assert.equal(apiFindings({ "tutorial.md": "`Queue`" }, { names: ["Queue"] })[0].warning, true, "no reference page is a warning, not an error");
});

test("api links: a reference link in the same list item or table row counts; a page link without an anchor counts", () => {
  const names = ["Queue", "add", "run"];
  const list = "# Home\n\n- [API reference](reference.md): look up `Queue` and `add()`.\n- Then `run()` it.\n";
  assert.deepEqual(rules(apiFindings({ "reference.md": reference, "index.md": list }, { names })), ["index.md:4:api-link"]);
  const table = "| Page | What |\n| --- | --- |\n| [Reference](reference.md) | `Queue`, `add()`, `run()` |\n";
  assert.deepEqual(apiFindings({ "reference.md": reference, "index.md": table }, { names }), []);
  assert.deepEqual(apiFindings({ "reference.md": reference, "g.md": "See [`Queue`](reference.md).\n" }, { names: ["Queue"] }), []);
});

test("api names are normalised to bare identifiers", () => {
  assert.deepEqual(["Queue", "`new Queue(options)`", "queue.add(name, fn, options)", "Queue.run", "# comment", ""].map(apiName), ["Queue", "Queue", "add", "run", null, null]);
  const pages = { "reference.md": "# R\n\n## `new Queue(options)`\n\n### `queue.add(name, fn)`\n" };
  assert.deepEqual(apiFindings(pages, { names: ["new Queue(options)", "queue.add(name, fn)"] }), []);
});

test("reference-style links count for links, reachability and api links", () => {
  const guide = "# Guide\n\nCreate a [`Queue`][queue], read [the reference][ref] or [Reference][], or [ref].\n\n[queue]: reference.md#queue\n[ref]: reference.md\n[reference]: reference.md#nope\n";
  const pages = { "index.md": guide, "reference.md": reference };
  assert.deepEqual(links(guide).map((l) => l.target), ["reference.md#queue", "reference.md", "reference.md#nope", "reference.md"]);
  assert.deepEqual(rules(linkFindings(pages)), ["index.md:3:links"]);
  assert.deepEqual(reachabilityFindings(pages, { entry: "index.md" }), []);
  assert.deepEqual(apiFindings(pages, { names: ["Queue"] }), []);
});

test("parsing: nested, tilde and indented fences, CRLF, comments, setext and non-ASCII headings", () => {
  const nested = "# Page\n\n````md\n```js\nconst x = 1;\n```\n[gone](inside.md)\n````\n\nSee [missing](nowhere.md).\n";
  assert.deepEqual(blocks(nested).map((b) => b.lang), ["md"]);
  assert.deepEqual(linkFindings({ "a.md": nested }).map((f) => f.line), [10]);
  const listed = "1. Save this as `a.mjs`:\n\n   ```js\n   import { x } from \"y\";\n   ```\n\n   ~~~text\n   1\n   ~~~\n";
  assert.deepEqual(blocks(listed).map((b) => [b.lang, b.body]), [["js", 'import { x } from "y";\n'], ["text", "1\n"]]);
  assert.deepEqual(linkFindings({ "a.md": "# A\r\n\r\n<!-- [draft](draft.md) -->\r\n[here](#a)\r\n" }), []);
  assert.deepEqual(headings("Title\n=====\n\nSub\n---\n\n## Überblick\n\n## 🚀 Quickstart\n").map((h) => h.slug), ["title", "sub", "überblick", "-quickstart"]);
  assert.equal(slug("What's new?"), "whats-new");
});

test("page types come from front matter or the whole path", () => {
  assert.equal(pageType("index.md"), "index");
  assert.equal(pageType("quickstart.md"), "quickstart");
  assert.equal(pageType("api.md"), "reference");
  assert.equal(pageType("api/queue.md"), "reference");
  assert.equal(pageType("reference/errors.md"), "reference");
  assert.equal(pageType("concepts/queues.md"), "concept");
  assert.equal(pageType("retries.md"), "concept");
  assert.equal(pageType("installation.md"), "guide");
  assert.equal(pageType("contributing.md"), "guide");
  assert.equal(pageType("notes.md"), "other");
  assert.equal(pageType("retries.md", "---\ntype: how-to\n---\n# Retry\n"), "how-to");
  assert.equal(pageType("notes.md", "---\ntype: concept\n---\n"), "concept");
  assert.deepEqual(pageFindings({ "installation.md": "# Install\n\nRun `npm install jobline`.\n\n```sh\nnpm install jobline\n```\n" }), [], "a guide page may hold steps");
});

test("concept pages hold no save-and-run steps and put a named risk in a callout", () => {
  const concept = `# Retries\n\nA retry runs the job again, so a side effect is not safe.\n\nSave this as \`retry.mjs\` and run \`node retry.mjs\`.\n\n${fence}sh\nnpm install jobline\n${fence}\n`;
  const found = pageFindings({ "retries.md": concept });
  assert.deepEqual(rules(found).sort(), ["retries.md:3:callout", "retries.md:5:concept-steps", "retries.md:5:concept-steps", "retries.md:7:concept-steps"]);
  assert.match(found.find((f) => f.rule === "callout").message, /\("side effect", "not safe"\)/);
  const callouts = ["> [!WARNING]\n> Make the charge safe to repeat.", ":::warning\nMake the charge safe to repeat.\n:::", "!!! warning\n    Make the charge safe to repeat.", "<Callout type=\"warning\">Make the charge safe to repeat.</Callout>"];
  for (const c of callouts) assert.deepEqual(pageFindings({ "retries.md": `# Retries\n\nA side effect is not safe to repeat.\n\n${c}\n` }), [], c);
  assert.deepEqual(pageFindings({ "retries.md": "# Retries\n\nA failed job runs again. A duplicate add returns false, so the charge never runs twice.\n" }), [], "repeat words alone need no callout");
  assert.deepEqual(pageFindings({ "quickstart.md": concept.replace("# Retries", "# Quickstart") }).map((f) => f.rule), [], "steps belong on a quickstart");
  const tilde = "# Retries\n\n1. Example:\n\n   ~~~sh\n   node retry.mjs\n   ~~~\n";
  assert.deepEqual(rules(pageFindings({ "retries.md": tilde })), ["retries.md:5:concept-steps"]);
});

test("reference input tables need a Default column; returned-field and all-required tables do not", () => {
  const bad = reference.replace("| Parameter | Type | Default | Description |\n| --- | --- | --- | --- |\n| `retries` | number | `3` |", "| Parameter | Type | Description |\n| --- | --- | --- |\n| `retries` | number |");
  assert.deepEqual(rules(pageFindings({ "reference.md": bad })), ["reference.md:5:default-column"]);
  assert.deepEqual(pageFindings({ "reference.md": reference }), []);
  const table = (rows) => `| Name | Type | Required | Description |\n| --- | --- | --- | --- |\n${rows}`;
  assert.deepEqual(pageFindings({ "reference.md": table("| `n` | number | Yes | Retry number. |\n| `opts` | object | No | Options. |\n") }).map((f) => f.rule), ["default-column"]);
  assert.deepEqual(pageFindings({ "reference.md": table("| `n` | number | Yes | Retry number. |\n") }), [], "every row required: a Default column would only say None");
});

test("lint findings carry the page line: tautologies, fences without a language, placeholders", () => {
  const page = `# Errors\n\n${fence}js\nimport { JobFailedError } from "jobline";\nconst error = new JobFailedError("send-invoice", 4, new Error("down"));\nconsole.log(error instanceof JobFailedError);\n${fence}\n\n${fence}\ntrue\n${fence}\n`;
  const found = lintFindings({ "reference.md": page });
  assert.deepEqual(rules(found), ["reference.md:3:tautology", "reference.md:9:fence-language"]);
  assert.match(found[0].message, /prints `error instanceof JobFailedError`, which is always true here; show the error being caught and branch on `instanceof` instead/);
  const handled = `${fence}js\nimport { JobFailedError } from "jobline";\ntry {\n  await work();\n} catch (err) {\n  if (err instanceof JobFailedError) console.log(err.job);\n}\n${fence}\n`;
  assert.deepEqual(lintFindings({ "a.md": handled }), [], "branching on instanceof is handling, not a tautology");
  const two = `${fence}js\nimport { Queue } from "jobline";\nconst queue = new Queue();\nconst fast = new Queue({ baseDelayMs: 1 });\nqueue.add("a-b", () => {}); fast.add("c-d", () => {});\n${fence}\n`;
  assert.deepEqual(lintFindings({ "a.md": two }), [], "a second instance on one page is a different object");
  const nodeTest = `${fence}js\nimport test from "node:test";\nimport { Queue } from "jobline";\ntest("adds", () => { new Queue(); });\n${fence}\n`;
  assert.deepEqual(lintFindings({ "a.md": nodeTest }), [], "node:test's test is not a placeholder");
  assert.deepEqual(lintFindings({ "a.md": nodeTest.replace('"adds", () => { new Queue(); }', '"adds", () => { const test2 = new Queue(); test2.run(); }') }).map((f) => f.rule), ["placeholder-name"]);
});

test("check-docs exits 0 when clean, 1 with page:line lines, 2 on a usage error", () => {
  const clean = docs({ "index.md": "# Jobline\n\n[Reference](reference.md)\n", "reference.md": reference });
  const ok = spawnSync(process.execPath, [script, clean, "--entry", "index.md"], { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /check-docs: 2 pages, 0 errors, 1 warning/);

  const broken = docs({ "index.md": "# Jobline\n\n[Reference](reference.md#nope)\n", "reference.md": reference, "lost.md": "# Lost\n" });
  const bad = spawnSync(process.execPath, [script, broken, "--entry", "index.md"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.ok(bad.stdout.includes(`${path.join(broken, "index.md")}:3: links: `), bad.stdout);
  assert.ok(bad.stdout.includes(`${path.join(broken, "lost.md")}:1: reachability: `), bad.stdout);

  assert.equal(spawnSync(process.execPath, [script], { encoding: "utf8" }).status, 2);
  assert.equal(spawnSync(process.execPath, [script, clean, "--package", pkgDir], { encoding: "utf8" }).status, 2, "--package needs --name");
  for (const d of [clean, broken]) fs.rmSync(d, { recursive: true, force: true });
});

test("check-docs replays samples: a mismatch is an error, an unverified output a warning", () => {
  const sample = (out) => `# Quickstart\n\nSave this as \`a.mjs\`:\n\n${fence}js\nimport { backoffDelay } from "jobline";\n\nconsole.log(backoffDelay(3));\n${fence}\n\nRun \`node a.mjs\`:\n\n${fence}text\n${out}\n${fence}\n`;
  const right = docs({ "quickstart.md": sample("400") });
  const r = checkDocs(right, { pkgDir, pkgName: "jobline" });
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  const wrong = docs({ "quickstart.md": sample("300") + `\nAdd this line:\n\n${fence}js\nconsole.log(1); // new\n${fence}\n\nRun \`node a.mjs\`:\n\n${fence}text\n400\n1\n${fence}\n` });
  const w = checkDocs(wrong, { pkgDir, pkgName: "jobline" });
  assert.deepEqual(rules(w.errors), ["quickstart.md:13:samples"]);
  assert.match(w.errors[0].message, /printed "400", but the page shows "300"/);
  assert.deepEqual(rules(w.warnings), ["quickstart.md:25:samples"]);
  const cli = spawnSync(process.execPath, [script, wrong, "--package", pkgDir, "--name", "jobline", "--json"], { encoding: "utf8" });
  assert.equal(cli.status, 1);
  assert.equal(JSON.parse(cli.stdout).errors[0].rule, "samples");
  for (const d of [right, wrong]) fs.rmSync(d, { recursive: true, force: true });
});

test("replay: a scoped package installs, an indented sample in a numbered step runs, Not run outputs are skipped", () => {
  const pkg = fs.mkdtempSync(path.join(os.tmpdir(), "check-docs-pkg-"));
  fs.writeFileSync(path.join(pkg, "package.json"), '{ "name": "@acme/jobline", "type": "module", "main": "index.js" }\n');
  fs.writeFileSync(path.join(pkg, "index.js"), "export const answer = 42;\n");
  const steps = `# Quickstart\n\n1. Save this as \`a.mjs\`:\n\n   ${fence}js\n   import { answer } from "@acme/jobline";\n   console.log(answer);\n   ${fence}\n\n2. Run \`node a.mjs\`:\n\n   ${fence}text\n   42\n   ${fence}\n\nRun \`node a.mjs\` against the live service:\n\n${fence}text\nanswer: 7\n${fence}\n\nNot run: needs the live service.\n`;
  const dir = docs({ "quickstart.md": steps });
  const runs = runSamples(readPages(dir), { pkgDir: pkg, pkgName: "@acme/jobline" });
  assert.deepEqual(runs.map((r) => r.status), ["match", "skipped"]);
  assert.deepEqual(checkDocs(dir, { pkgDir: pkg, pkgName: "@acme/jobline" }).errors, []);
  const broken = checkDocs(dir, { pkgDir: path.join(pkg, "missing"), pkgName: "@acme/jobline" });
  assert.ok(broken.errors.every((f) => f.rule === "samples"));
  fs.rmSync(pkg, { recursive: true, force: true });
  fs.rmSync(dir, { recursive: true, force: true });
});

test("replay that cannot start is one samples error", () => {
  const dir = docs({ "quickstart.md": "# Quickstart\n" });
  const r = checkDocs(dir, { pkgDir, pkgName: "../../escape/../.." });
  assert.deepEqual(r.errors.map((f) => f.rule), ["samples"]);
  assert.match(r.errors[0].message, /^replay could not start: /);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("lint: a code or shell line over 80 characters is an error; output and diagrams are exempt", () => {
  const long = "x".repeat(81);
  const page = `# R\n\n${fence}js\nimport { Queue } from "jobline";\nconst note = "${long}";\n${fence}\n\n${fence}text\n${long}\n${fence}\n\n${fence}mermaid\nflowchart LR\n  A[${long}] --> B\n${fence}\n\nNotice.\n\n${fence}sh\nnpm install ${long}\n${fence}\n`;
  const found = lintFindings({ "reference.md": page }).filter((f) => f.rule === "line-length");
  assert.deepEqual(rules(found), ["reference.md:5:line-length", "reference.md:20:line-length"]);
  assert.match(found[0].message, /over 80 characters \(97\); wrap it/);
  assert.deepEqual(lintFindings({ "a.md": `${fence}js\nconsole.log("${"y".repeat(64)}");\n${fence}\n` }).filter((f) => f.rule === "line-length"), [], "80 characters is fine");
});
