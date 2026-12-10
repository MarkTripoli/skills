import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { anchors, diagramProblems, lintSamples, runSamples } from "../evals/docs-checks.mjs";

const pkgDir = path.resolve("evals/fixtures/developer-docs-jobline");
const fence = "```";
const page = (out) => `Save this as \`a.mjs\`:

${fence}js
import { backoffDelay } from "jobline";

console.log(backoffDelay(3));
${fence}

Run \`node a.mjs\`:

${fence}text
${out}
${fence}
`;

test("runSamples replays a named file and compares its output", () => {
  assert.deepEqual(runSamples({ "p.md": page("400") }, { pkgDir, pkgName: "jobline" }).map((r) => r.status), ["match"]);
  assert.deepEqual(runSamples({ "p.md": page("300") }, { pkgDir, pkgName: "jobline" }).map((r) => r.status), ["mismatch"]);
});

test("runSamples counts an elided sample as unverified", () => {
  const text = page("400").replace("console.log", "// ...\nconsole.log");
  assert.deepEqual(runSamples({ "p.md": text }, { pkgDir, pkgName: "jobline" }).map((r) => r.status), ["unverified"]);
});

test("lintSamples flags placeholder names, unused imports, prompts and mixed queue names", () => {
  const bad = `${fence}js\nimport { Queue, backoffDelay } from "jobline";\nconst foo = new Queue();\n${fence}\n\n${fence}sh\n$ npm install jobline\n${fence}\n`;
  const other = `${fence}js\nimport { Queue } from "jobline";\nconst queue = new Queue();\nqueue.add("send-invoice", () => {});\n${fence}\n`;
  const problems = lintSamples({ "a.md": bad, "b.md": other });
  for (const want of [/placeholder identifier/, /imports backoffDelay/, /"\$ "/, /name the queue foo, queue/]) assert.ok(problems.some((p) => want.test(p)), `${want} in ${problems}`);
  assert.deepEqual(lintSamples({ "b.md": other }), []);
});

test("diagramProblems checks the diagram type, its numbers, and the sentence after it", () => {
  const good = `${fence}mermaid\nflowchart LR\n  A[attempt 1] -->|wait 100 ms| B[attempt 2]\n${fence}\n\nNotice the delay doubles.\n`;
  assert.deepEqual(diagramProblems(good, { allowedNumbers: [1, 2, 100] }), { count: 1, problems: [] });
  const bad = `${fence}mermaid\nA --> B[wait 150 ms]\n${fence}\n\n## Next\n`;
  assert.equal(diagramProblems(bad, { allowedNumbers: [100] }).problems.length, 3);
});

test("anchors follow GitHub's heading slugs", () => {
  assert.deepEqual([...anchors("# Title\n## 1. Retry the fetch after a timeout\n## `add()`\n")], ["title", "1-retry-the-fetch-after-a-timeout", "add"]);
});
