// Checks for generated developer docs that a regex over one page cannot make: run the skill's own checker (links, reachability,
// API links, page rules, sample replay and lint, diagrams), render the pages in a browser, and send a cold reader through the set.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { anchors } from "../skills/writing/developer-docs/scripts/lib/doc-checks.mjs";

// The sample replay, lint, diagram and anchor checks ship inside the skill, which runs them on its own pages; the evals grade
// with the same code.
export { anchors, blocks, diagramProblems, lintSamples, runSamples } from "../skills/writing/developer-docs/scripts/lib/doc-checks.mjs";

export const CHECK_DOCS = fileURLToPath(new URL("../skills/writing/developer-docs/scripts/check-docs.mjs", import.meta.url));

// Runs the skill's shipped checker on a generated docs folder and returns one failure line per checker error.
// `api` is a list of public names; it is written to a temporary file for --api.
export function checkerProblems(label, docsDir, { entry = null, api = null, pkgDir = null, pkgName = null, numbers = null } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "docs-checker-"));
  try {
    const args = [CHECK_DOCS, docsDir, "--json"];
    if (entry) args.push("--entry", entry);
    if (api) { fs.writeFileSync(path.join(tmp, "api-names.txt"), `${api.join("\n")}\n`); args.push("--api", path.join(tmp, "api-names.txt")); }
    if (pkgDir) args.push("--package", pkgDir, "--name", pkgName);
    if (numbers) args.push("--numbers", numbers.join(","));
    const r = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 300_000 });
    let result;
    try { result = JSON.parse(r.stdout); } catch { return [`${label}: check-docs did not run: ${(r.stdout + r.stderr).slice(-300)}`]; }
    return result.errors.map((f) => `${label}: check-docs: ${f.page}:${f.line}: ${f.rule}: ${f.message}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// Renders each page in a browser with marked and mermaid, screenshots it into `shotsDir`, and measures what a reader meets:
// diagrams that fail to render, code blocks and tables wider than the column, and the longest run of plain paragraphs.
export function renderPages(pages, { shotsDir, maxWallWords = 220 }) {
  const probe = spawnSync("agent-browser", ["--version"], { encoding: "utf8" });
  if (probe.status !== 0) return ["rendered check needs agent-browser on PATH"];
  fs.mkdirSync(shotsDir, { recursive: true });
  const session = `docs-eval-${process.pid}`;
  const ab = (...args) => spawnSync("agent-browser", ["--session", session, ...args], { encoding: "utf8", timeout: 60_000 });
  const problems = [];
  try {
    ab("viewport", "1024", "900");
    for (const [page, text] of Object.entries(pages)) {
      const html = path.join(shotsDir, page.replace(/\.md$/, ".html").replace(/\//g, "-"));
      fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>
body{font:16px/1.6 system-ui;max-width:820px;margin:2rem auto;padding:0 1rem}pre{background:#f6f8fa;padding:12px;overflow-x:auto}
table{border-collapse:collapse;display:block;overflow-x:auto}td,th{border:1px solid #ddd;padding:4px 8px}</style>
<div id="doc"></div><script src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js"></script>
<script type="module">import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.esm.min.mjs";
const md=${JSON.stringify(text)};const doc=document.getElementById("doc");doc.innerHTML=marked.parse(md);
doc.querySelectorAll("code.language-mermaid").forEach(c=>{const p=document.createElement("pre");p.className="mermaid";p.textContent=c.textContent;c.parentElement.replaceWith(p)});
mermaid.initialize({startOnLoad:false});let err=[];for(const el of doc.querySelectorAll("pre.mermaid")){try{await mermaid.run({nodes:[el]})}catch(e){err.push(String(e.message||e).slice(0,120))}}
window.__done={err};</script>`);
      ab("open", `file://${html}`);
      ab("wait", "--fn", "window.__done !== undefined");
      const r = ab("eval", `(() => {
        const doc = document.getElementById("doc"), w = doc.clientWidth;
        const wide = [...doc.querySelectorAll("pre:not(.mermaid), table")].filter(e => e.scrollWidth > e.clientWidth + 2).map(e => e.textContent.trim().split("\\n")[0].slice(0, 60));
        let run = 0, wall = 0;
        for (const el of doc.children) { if (el.tagName === "P") { run += el.textContent.split(/\\s+/).length; wall = Math.max(wall, run); } else run = 0; }
        const mermaidBlocks = doc.querySelectorAll("pre.mermaid").length, svgs = doc.querySelectorAll("pre.mermaid svg").length;
        return JSON.stringify({ err: (window.__done || {}).err || ["page did not finish rendering"], wide, wall, mermaidBlocks, svgs });
      })()`);
      ab("screenshot", "--full", path.join(shotsDir, page.replace(/\.md$/, ".png").replace(/\//g, "-")));
      let m;
      try { m = JSON.parse(JSON.parse(r.stdout.trim())); } catch { try { m = JSON.parse(r.stdout.trim()); } catch { problems.push(`${page}: could not measure the rendered page: ${(r.stdout + r.stderr).slice(0, 200)}`); continue; } }
      if (m.err.length) problems.push(`${page}: diagram failed to render: ${m.err.join("; ")}`);
      if (m.svgs < m.mermaidBlocks) problems.push(`${page}: ${m.mermaidBlocks - m.svgs} diagram(s) did not render`);
      for (const w of m.wide) problems.push(`${page}: scrolls sideways at an 820px column: ${w}`);
      if (m.wall > maxWallWords) problems.push(`${page}: ${m.wall} words of unbroken paragraphs; break with a heading, list, code, table or callout`);
    }
  } finally {
    ab("close");
  }
  return problems;
}

// Sends a cold reader through the set: a fresh agent with only the docs (no source) starts at the entry page, follows links,
// and answers each task with the page and section it found the answer in. The check verifies the answers, that each cited
// section exists, and that the reported path follows real links and is at most `maxHops` pages long.
export function coldReader(pages, { entry, tasks, maxHops = 3, minutes = 6 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "docs-reader-"));
  try {
    for (const [f, text] of Object.entries(pages)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
    const prompt = `You are a developer new to this library. The current directory holds only its docs. Start at ${entry}. For each task below,
open pages only by following links from pages you have already opened, starting from ${entry}, and stop when you find the answer.
Do not run code or read anything outside this directory. Answer from the docs alone.

Tasks:
${tasks.map((t, i) => `${i + 1}. ${t.ask}`).join("\n")}

Reply with only a JSON array, one object per task in order: {"answer": "<short answer>", "source": "<page.md>#<heading-anchor>", "path": ["${entry}", "<each page you opened for this task, in order>"]}`;
    const r = spawnSync("omp", ["-p", "--no-session", "--no-skills", `--max-time=${minutes}m`, prompt], { cwd: dir, encoding: "utf8", timeout: (minutes + 1) * 60_000 });
    const json = (r.stdout.match(/\[[\s\S]*\]/) || [])[0];
    let replies;
    try { replies = JSON.parse(json); } catch { return [`cold reader did not return JSON: ${(r.stdout + r.stderr).slice(-300)}`]; }
    const links = (f) => new Set([...(pages[f] || "").matchAll(/\]\((?:\.\/)?([^)#\s]+\.md)/g)].map((m) => path.normalize(path.join(path.dirname(f), m[1]))));
    const problems = [];
    tasks.forEach((t, i) => {
      const a = replies[i] || {};
      const label = `cold reader task ${i + 1} (${t.ask})`;
      if (!t.expect.test(String(a.answer))) problems.push(`${label}: wrong or missing answer: ${a.answer}`);
      const [file, anchor] = String(a.source || "").replace(/^\.\//, "").split("#");
      if (!pages[file]) problems.push(`${label}: cites a page that does not exist: ${a.source}`);
      else if (!anchor || !anchors(pages[file]).has(anchor)) problems.push(`${label}: no section anchor for the answer (${a.source}); the fact has no heading a reader can land on`);
      const p = Array.isArray(a.path) ? a.path.map((x) => String(x).replace(/^\.\//, "")) : [];
      if (p.length > maxHops) problems.push(`${label}: took ${p.length} pages to find (max ${maxHops})`);
      for (let k = 1; k < p.length; k++) if (!p.slice(0, k).some((prev) => links(prev).has(p[k]))) problems.push(`${label}: reached ${p[k]} without a link from an earlier page`);
    });
    return problems;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
