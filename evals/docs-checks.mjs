// Checks for generated developer docs that a regex over one page cannot make: run the code samples and compare their output,
// lint the samples, validate diagrams, render the pages in a browser, and send a cold reader through the set from its entry page.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Fenced blocks in page order, each with its language, body, and the prose between it and the previous block.
export function blocks(text) {
  const out = [];
  const re = /^```([\w-]*)[^\n]*\n([\s\S]*?)^```[ \t]*$/gm;
  let last = 0;
  for (const m of text.matchAll(re)) {
    out.push({ lang: m[1].toLowerCase(), body: m[2], before: text.slice(last, m.index), index: m.index });
    last = m.index + m[0].length;
  }
  return out;
}

const isCode = (b) => /^(js|javascript|mjs|ts|typescript)$/.test(b.lang);
const isOutput = (b) => /^(text|console|output|txt|)$/.test(b.lang) && !/^\s*(import|const|let|await|npm|node|\$) /m.test(b.body);
const norm = (s) => s.replace(/\b\d+(\.\d+)?\s?ms\b/g, "N ms").replace(/[ \t]+$/gm, "").trim();

// Runs every sample that a page pairs with output. A block named by "Save this as `f`" or "Replace `f`" becomes that file. The
// command for an output block is, in order: a shell block right before it (setup lines such as `npm` or `cd` skipped), a
// "Run `node f args`" in the prose before it, or else the code block just before it run on its own. Blocks that elide code
// (`// ...`) cannot run, so their outputs count as unverified. `pkgDir` is installed as `pkgName`.
const SHELL = /^(sh|bash|shell|zsh|console)$/;
const SETUP = /^(npm|pnpm|yarn|npx|mkdir|cd|cp|touch|export|node --version)\b/;
export function runSamples(pages, { pkgDir, pkgName }) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "docs-samples-"));
  fs.mkdirSync(path.join(work, "node_modules"));
  fs.symlinkSync(pkgDir, path.join(work, "node_modules", pkgName));
  fs.writeFileSync(path.join(work, "package.json"), '{ "type": "module" }\n');
  const env = { ...process.env, PATH: `${path.dirname(process.execPath)}:${process.env.PATH}` };
  const results = [];
  try {
    for (const [page, text] of Object.entries(pages)) {
      const files = {};
      const setAt = {};
      let current = null; // the file the page is building, for "replace the whole file" and "run it"
      let lastCode = null;
      let prev = null;
      let edited = null;
      for (const b of blocks(text)) {
        const before = prev;
        prev = b;
        // A prose edit ("Change `a` to `b` in `report.mjs`") is applied the way a reader would apply it.
        for (const [, from, to, inFile] of b.before.matchAll(/change `([^`]+)` to `([^`]+)`(?:[^.\n]{0,20}`([\w./-]+\.m?js)`)?/gi)) {
          const target = inFile && files[inFile] ? inFile : Object.keys(files).reverse().find((f) => files[f].includes(from));
          if (target && files[target].includes(from)) { files[target] = files[target].replace(from, to); edited = target; }
        }
        if (isCode(b)) {
          const named = b.before.match(/(?:save|create|replace|add|update|write|put)[^`\n]{0,40}`([\w./-]+\.m?js)`|`([\w./-]+\.m?js)`[^\n]{0,30}(?:with the file below|with this)/i);
          const whole = !named && current && /^import /m.test(b.body) && /(whole|entire|full) file|this version|the file below/i.test(b.before);
          const file = named ? (named[1] ?? named[2]) : whole ? current : null;
          lastCode = b;
          if (file) { files[file] = b.body; setAt[file] = b.index; current = file; edited = null; }
          continue;
        }
        if (/^#{1,6} /m.test(b.before)) lastCode = null; // a new section: code above a heading does not produce this block
        if (!isOutput(b) || !lastCode) continue;
        const where = `${page}: output block at offset ${b.index}`;
        const shell = before && SHELL.test(before.lang) && !b.before.trim()
          ? before.body.split("\n").map((l) => l.replace(/^\$ /, "").trim()).filter((l) => l && !l.startsWith("#") && !SETUP.test(l))
          : null;
        const run = [...b.before.matchAll(/`node ([\w./-]+\.m?js)((?: [^`]+)?)`/g)].pop();
        // A full program with no file name, run as a named file, is that file's new version.
        if (run && before === lastCode && lastCode.index > (setAt[run[1]] ?? -1) && /^import /m.test(lastCode.body)) files[run[1]] = lastCode.body;
        // A partial change ("add this line", "change the threshold") is applied by hand; the replay cannot check its output.
        if (run && before === lastCode && lastCode.index > (setAt[run[1]] ?? -1) && !/^import /m.test(lastCode.body)) { results.push({ where, status: "unverified" }); continue; }
        let command;
        if (shell?.length) command = shell.join("\n");
        else if (shell) continue; // a setup-only block, not a sample
        else if (run) command = `node ${run[1]}${run[2]}`;
        else if (edited && /\brun it\b|then run/i.test(b.before)) command = `node ${edited}`;
        else if (/`(?!node )[a-z][\w-]* [^`]*`|`echo [^`]+`/.test(b.before.split("\n").slice(-3).join("\n")) && !/^import /m.test((before === lastCode ? lastCode : {}).body ?? "")) { results.push({ where, status: "unverified" }); continue; }
        else if (/^import /m.test(lastCode.body)) {
          const file = `sample-${results.length}.mjs`;
          if (/^\s*\/\/ \.\.\./m.test(lastCode.body)) { results.push({ where, status: "unverified" }); continue; }
          fs.writeFileSync(path.join(work, file), lastCode.body);
          command = `node ${file}`;
        } else continue; // a fragment, not a program
        const needs = [...command.matchAll(/\bnode ([\w./-]+\.m?js)/g)].map((m) => m[1]);
        if (needs.some((f) => f.startsWith("sample-") ? false : !files[f] || /^\s*\/\/ \.\.\./m.test(files[f]))) { results.push({ where, status: "unverified" }); continue; }
        for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(work, f)), { recursive: true }); fs.writeFileSync(path.join(work, f), body); }
        // A reader's terminal shows stdout and stderr interleaved, so the replay does too.
        const r = spawnSync("sh", ["-c", `{\n${command}\n} 2>&1`], { cwd: work, env, encoding: "utf8", timeout: 30_000 });
        const got = norm(r.stdout);
        const want = norm(b.body);
        results.push({ where, command, status: got === want ? "match" : "mismatch", want, got: got.slice(0, 400) });
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  return results;
}

// Static quality problems in code samples: names a reader would not use, unused imports, CommonJS in an ESM package,
// a shell prompt that breaks copy-paste, a fence with no language, and different names for the same thing across pages.
export function lintSamples(pages) {
  const problems = [];
  const queueNames = new Set();
  for (const [page, text] of Object.entries(pages)) {
    for (const b of blocks(text)) {
      if (b.lang === "") problems.push(`${page}: a code fence has no language (use text for output)`);
      if (/^(sh|bash|shell|console)$/.test(b.lang) && /^\$ /m.test(b.body)) problems.push(`${page}: shell block starts lines with "$ ", which breaks copy-paste`);
      if (!isCode(b)) continue;
      if (!b.body.replace(/^import[\s\S]*?from\s*["'][^"']+["'];?/gm, "").trim()) continue; // imports shown on their own
      if (/\b(foo|bar|baz|qux|myJob|job\d|test\d*)\b/.test(b.body.replace(/(["'`]).*?\1/g, ""))) problems.push(`${page}: placeholder identifier (foo, bar, job1) in a sample`);
      if (/\badd\(\s*["'](job\d*|test|foo|example|my-job)["']/.test(b.body)) problems.push(`${page}: job name says nothing about the work ("job1", "test")`);
      if (/console\.log\([^)]*\b(instanceof|typeof)\b/.test(b.body)) problems.push(`${page}: prints an instanceof or typeof check, which teaches nothing`);
      if (/\brequire\(|\bvar /.test(b.body)) problems.push(`${page}: CommonJS require or var in an ESM package's sample`);
      for (const [, names] of b.body.matchAll(/^import \{([^}]+)\}/gm))
        for (const name of names.split(",").map((n) => n.trim().split(/\s+as\s+/).pop()).filter(Boolean))
          if ((b.body.match(new RegExp(`\\b${name}\\b`, "g")) || []).length < 2) problems.push(`${page}: imports ${name} and never uses it`);
      for (const [, name] of b.body.matchAll(/(?:const|let) (\w+) = new Queue\(/g)) queueNames.add(name);
    }
  }
  if (queueNames.size > 1) problems.push(`samples name the queue ${[...queueNames].join(", ")}; use one name across pages`);
  return problems;
}

// Mermaid blocks: each opens with a diagram type, and each number it shows is one the source states.
const DIAGRAM = /^\s*(flowchart|graph|sequenceDiagram|stateDiagram(-v2)?|classDiagram|erDiagram|timeline)\b/;
export function diagramProblems(text, { allowedNumbers }) {
  const problems = [];
  const diagrams = blocks(text).filter((b) => b.lang === "mermaid");
  for (const d of diagrams) {
    if (!DIAGRAM.test(d.body)) problems.push(`a mermaid block does not open with a diagram type: ${d.body.split("\n")[0]}`);
    const labels = d.body.replace(/^\s*(flowchart|graph) \w+/m, "").replace(/\b[A-Za-z]\w*\d\b/g, "");
    for (const n of new Set(labels.match(/\b\d+\b/g) || [])) if (!allowedNumbers.includes(Number(n))) problems.push(`diagram shows ${n}, a number the source does not state`);
    const after = text.slice(d.index).split(/^```[ \t]*$/m).slice(1).join("```").trimStart();
    if (!after || /^(#|```)/.test(after)) problems.push("a diagram has no sentence after it saying what to notice");
  }
  return { count: diagrams.length, problems };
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

// GitHub-style heading anchors for a page.
export const anchors = (text) => new Set((text.match(/^#{1,6} .*/gm) || []).map((h) => h.replace(/^#+ /, "").trim().toLowerCase().replace(/[^\w\- ]/g, "").replace(/ /g, "-")));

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
