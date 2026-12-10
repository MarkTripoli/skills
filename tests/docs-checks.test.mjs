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

test("runSamples takes the command from a shell block and skips setup lines", () => {
  const text = page("400").replace("Run \`node a.mjs\`:\n\n", "Run it:\n\n${fence}bash\nnpm install jobline\nnode a.mjs\n${fence}\n\n").replaceAll("${fence}", fence);
  const runs = runSamples({ "p.md": text }, { pkgDir, pkgName: "jobline" });
  assert.deepEqual(runs.map((r) => [r.status, r.command]), [["match", "node a.mjs"]]);
});

test("runSamples applies a prose edit and a whole-file replacement the way a reader would", () => {
  const edit = page("400") + "\nChange \`backoffDelay(3)\` to \`backoffDelay(2)\` in \`a.mjs\`, then run it:\n\n" + fence + "text\n200\n" + fence + "\n";
  assert.deepEqual(runSamples({ "p.md": edit }, { pkgDir, pkgName: "jobline" }).map((r) => r.status), ["match", "match"]);
  const whole = page("400") + "\nReplace the whole file with this version:\n\n" + fence + "js\nimport { backoffDelay } from \"jobline\";\n\nconsole.log(backoffDelay(1));\n" + fence + "\n\nRun \`node a.mjs\`:\n\n" + fence + "text\n100\n" + fence + "\n";
  assert.deepEqual(runSamples({ "p.md": whole }, { pkgDir, pkgName: "jobline" }).map((r) => r.status), ["match", "match"]);
});

test("runSamples leaves partial changes unverified and never pairs output across a heading", () => {
  const partial = page("400") + "\nAdd this line at the end:\n\n" + fence + "js\nconsole.log(1); // new\n" + fence + "\n\nRun \`node a.mjs\`:\n\n" + fence + "text\n400\n1\n" + fence + "\n";
  assert.deepEqual(runSamples({ "p.md": partial }, { pkgDir, pkgName: "jobline" }).map((r) => r.status), ["match", "unverified"]);
  const signature = page("400") + "\n## backoffDelay\n\n" + fence + "text\nbackoffDelay(n, options)\n" + fence + "\n";
  assert.deepEqual(runSamples({ "p.md": signature }, { pkgDir, pkgName: "jobline" }).map((r) => r.status), ["match"]);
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
  const intro = `${fence}js\nimport {\n  Queue,\n  backoffDelay,\n} from "jobline";\n${fence}\n`;
  assert.deepEqual(lintSamples({ "c.md": intro }), [], "a multi-line import shown on its own is not a sample");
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

test("metricsForOutput reads Claude Code stream-json", async () => {
  const { metricsForOutput } = await import("../evals/metrics.mjs");
  const stdout = [
    '{"type":"system","subtype":"init","session_id":"s1","model":"claude-opus-5-5"}',
    '{"type":"result","subtype":"success","session_id":"s1","result":"done","total_cost_usd":0.5,"usage":{"input_tokens":10,"output_tokens":20,"cache_read_input_tokens":30,"cache_creation_input_tokens":40},"modelUsage":{"claude-opus-5-5":{}}}',
  ].join("\n");
  const m = metricsForOutput(stdout, 1000);
  assert.equal(m.answer, "done");
  assert.deepEqual(m.tokens, { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 });
  assert.equal(m.cost.total, 0.5);
  assert.deepEqual(m.coverage.models, ["anthropic/claude-opus-5-5"]);
  assert.equal(m.coverage.complete, true);
});

test("claudeArgs lets the session read the run's installed skills and keeps the prompt off the command line", async () => {
  const { claudeArgs, CLAUDE_TOOLS } = await import("../evals/lib.mjs");
  const args = claudeArgs("sonnet", { addDirs: ["/runs/stamp/.dist"] });
  assert.deepEqual(args.slice(-4), ["--add-dir", "/runs/stamp/.dist", "--allowedTools", CLAUDE_TOOLS], "--add-dir before --allowedTools; both variadic, so nothing follows");
  assert.deepEqual(args.slice(0, 3), ["-p", "--model", "sonnet"]);
  assert.ok(!claudeArgs("opus").includes("--add-dir"));
  assert.ok(!args.includes("--dangerously-skip-permissions"));
});
