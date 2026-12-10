// Deterministic checks for a set of developer doc pages. check-docs.mjs runs them on an agent's pages before delivery,
// and the evals import the same functions (through evals/docs-checks.mjs), so the skill and its grader share one rule set.
// Every finding is { page, line, rule, message }; `pages` is always { "<path relative to the docs dir>": "<markdown>" }.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// CRLF and lone CR become LF, so offsets, line numbers and every pattern below see one kind of line end.
export const clean = (text) => String(text).replace(/\r\n?/g, "\n");
const cleanPages = (pages) => Object.fromEntries(Object.entries(pages).map(([p, t]) => [p, clean(t)]));

// Fenced code blocks, CommonMark style: ``` or ~~~ (three or more), indented under a list item or not, closed by a fence of
// the same character at least as long as the opener (so a ```` block can show a ``` block). The body is dedented by the
// opener's indent; an unclosed fence runs to the end of the page. Each: { lang, body, index, end, indent }.
export function fences(text) {
  text = clean(text);
  const out = [];
  let offset = 0;
  let open = null;
  const lines = text.split("\n");
  const close = (end) => {
    const strip = new RegExp(`^ {0,${open.indent}}`);
    out.push({ lang: open.lang, body: open.lines.length ? `${open.lines.map((l) => l.replace(strip, "")).join("\n")}\n` : "", index: open.index, end, indent: open.indent });
    open = null;
  };
  for (const line of lines) {
    const start = offset;
    offset += line.length + 1;
    if (!open) {
      const m = /^([ \t]*)(`{3,}|~{3,})(.*)$/.exec(line);
      if (!m || (m[2][0] === "`" && m[3].includes("`"))) continue;
      open = { index: start, indent: m[1].replace(/\t/g, "    ").length, marker: m[2], lang: (/^[\w-]*/.exec(m[3].trim())[0] || "").toLowerCase(), lines: [] };
      continue;
    }
    const m = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(line);
    if (m && m[1][0] === open.marker[0] && m[1].length >= open.marker.length) close(start + line.length);
    else open.lines.push(line);
  }
  if (open) close(text.length);
  return out;
}

// Fenced blocks in page order, each with its language, body, and the prose between it and the previous block.
export function blocks(text) {
  text = clean(text);
  let last = 0;
  return fences(text).map((f) => {
    const b = { lang: f.lang, body: f.body, before: text.slice(last, f.index), index: f.index, end: f.end };
    last = f.end;
    return b;
  });
}

export const lineAt = (text, index) => clean(text).slice(0, index).split("\n").length;
const blank = (s) => s.replace(/[^\n]/g, " ");
// The page with front matter, HTML comments and fenced blocks blanked out, so offsets and line numbers still match.
export function prose(text) {
  text = clean(text);
  let out = text.replace(/^---\n[\s\S]*?\n---[ \t]*$/m, (m, i) => (i === 0 ? blank(m) : m)).replace(/<!--[\s\S]*?(-->|$)/g, blank);
  for (const f of fences(text)) out = out.slice(0, f.index) + blank(out.slice(f.index, f.end)) + out.slice(f.end);
  return out;
}
// Prose with inline code contents blanked too (backticks kept), so a link or word inside code is not read as markdown.
const noInlineCode = (text) => prose(text).replace(/`[^`\n]+`/g, (m) => `\`${blank(m.slice(1, -1))}\``);

const isCode = (b) => /^(js|javascript|mjs|ts|typescript)$/.test(b.lang);
const isOutput = (b) => /^(text|console|output|txt|)$/.test(b.lang) && !/^\s*(import|const|let|await|npm|node|\$) /m.test(b.body);
const norm = (s) => s.replace(/\b\d+(\.\d+)?\s?ms\b/g, "N ms").replace(/[ \t]+$/gm, "").trim();

// Runs every sample that a page pairs with output. A block named by "Save this as `f`" or "Replace `f`" becomes that file. The
// command for an output block is, in order: a shell block right before it (setup lines such as `npm` or `cd` skipped), a
// "Run `node f args`" in the prose before it, or else the code block just before it run on its own. Blocks that elide code
// (`// ...`) cannot run, so their outputs count as unverified. An output block with `Not run:` or `Output varies` in the prose
// just before it or the two lines after it is skipped. `pkgDir` is installed as `pkgName` (a scoped name gets its scope folder).
const SHELL = /^(sh|bash|shell|zsh|console)$/;
const SETUP = /^(npm|pnpm|yarn|npx|mkdir|cd|cp|touch|export|node --version)\b/;
export function runSamples(pages, { pkgDir, pkgName }) {
  pages = cleanPages(pages);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "docs-samples-"));
  const link = path.join(work, "node_modules", pkgName);
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(path.resolve(pkgDir), link);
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
        const at = { where, page, line: lineAt(text, b.index) };
        const after = text.slice(b.end).split("\n").filter((l) => l.trim()).slice(0, 2).join("\n");
        const lead = b.before.trim().split("\n").slice(-2).join("\n");
        if (/\bNot run:|\bOutput varies\b/i.test(`${lead}\n${after}`)) { results.push({ ...at, status: "skipped" }); continue; }
        const shell = before && SHELL.test(before.lang) && !b.before.trim()
          ? before.body.split("\n").map((l) => l.replace(/^\$ /, "").trim()).filter((l) => l && !l.startsWith("#") && !SETUP.test(l))
          : null;
        const run = [...b.before.matchAll(/`node ([\w./-]+\.m?js)((?: [^`]+)?)`/g)].pop();
        // A full program with no file name, run as a named file, is that file's new version.
        if (run && before === lastCode && lastCode.index > (setAt[run[1]] ?? -1) && /^import /m.test(lastCode.body)) files[run[1]] = lastCode.body;
        // A partial change ("add this line", "change the threshold") is applied by hand; the replay cannot check its output.
        if (run && before === lastCode && lastCode.index > (setAt[run[1]] ?? -1) && !/^import /m.test(lastCode.body)) { results.push({ ...at, status: "unverified" }); continue; }
        let command;
        if (shell?.length) command = shell.join("\n");
        else if (shell) continue; // a setup-only block, not a sample
        else if (run) command = `node ${run[1]}${run[2]}`;
        else if (edited && /\brun it\b|then run/i.test(b.before)) command = `node ${edited}`;
        else if (/`(?!node )[a-z][\w-]* [^`]*`|`echo [^`]+`/.test(b.before.split("\n").slice(-3).join("\n")) && !/^import /m.test((before === lastCode ? lastCode : {}).body ?? "")) { results.push({ ...at, status: "unverified" }); continue; }
        else if (/^import /m.test(lastCode.body)) {
          const file = `sample-${results.length}.mjs`;
          if (/^\s*\/\/ \.\.\./m.test(lastCode.body)) { results.push({ ...at, status: "unverified" }); continue; }
          fs.writeFileSync(path.join(work, file), lastCode.body);
          command = `node ${file}`;
        } else continue; // a fragment, not a program
        const needs = [...command.matchAll(/\bnode ([\w./-]+\.m?js)/g)].map((m) => m[1]);
        if (needs.some((f) => f.startsWith("sample-") ? false : !files[f] || /^\s*\/\/ \.\.\./m.test(files[f]))) { results.push({ ...at, status: "unverified" }); continue; }
        for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(work, f)), { recursive: true }); fs.writeFileSync(path.join(work, f), body); }
        // A reader's terminal shows stdout and stderr interleaved, so the replay does too.
        const r = spawnSync("sh", ["-c", `{\n${command}\n} 2>&1`], { cwd: work, env, encoding: "utf8", timeout: 30_000 });
        const got = norm(r.stdout);
        const want = norm(b.body);
        results.push({ ...at, command, status: got === want ? "match" : "mismatch", want, got: got.slice(0, 400) });
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  return results;
}

// Static quality problems in code samples: code or shell lines over 80 characters, names a reader would not use, unused imports, CommonJS in an ESM package, a
// printed tautology, a shell prompt that breaks copy-paste, a fence with no language, and pages that name instances of one
// class differently (built-ins and errors excluded: `err` and `error` are both fine).
const BUILTIN = /^(Error|\w+Error|Map|Set|WeakMap|WeakSet|Date|URL|URLSearchParams|Promise|Array|Object|AbortController|RegExp|Headers|Request|Response|TextEncoder|TextDecoder|Buffer)$/;
export function lintFindings(pages) {
  pages = cleanPages(pages);
  const out = [];
  const instances = new Map(); // class -> Map(variable -> first { page, line })
  const named = new Set(); // "<class> <page>" once a page has named its first instance of the class
  for (const [page, text] of Object.entries(pages)) {
    for (const b of blocks(text)) {
      const line = lineAt(text, b.index);
      const add = (rule, message) => out.push({ page, line, rule, message });
      if (b.lang === "") add("fence-language", "a code fence has no language (use text for output)");
      if (/^(sh|bash|shell|console)$/.test(b.lang) && /^\$ /m.test(b.body)) add("shell-prompt", 'shell block starts lines with "$ ", which breaks copy-paste');
      // Code and shell lines wrap at 80 characters; output shows what the program printed, and diagrams are not read as text.
      if (!/^(text|console|output|txt|plain|plaintext|log|mermaid|)$/.test(b.lang)) {
        const long = b.body.split("\n").map((l, i) => [l.length, i]).filter(([n]) => n > 80);
        if (long.length) out.push({ page, line: line + 1 + long[0][1], rule: "line-length", message: `${long.length === 1 ? "a line" : `${long.length} lines`} in this ${b.lang} block ${long.length === 1 ? "is" : "are"} over 80 characters (${long[0][0]}); wrap it; a docs column scrolls sideways past ~80 characters` });
      }
      if (!isCode(b)) continue;
      if (!b.body.replace(/^import[\s\S]*?from\s*["'][^"']+["'];?/gm, "").trim()) continue; // imports shown on their own
      if (/\b(foo|bar|baz|qux|myJob|job\d|test\d+)\b/.test(b.body.replace(/(["'`]).*?\1/g, ""))) add("placeholder-name", "placeholder identifier (foo, bar, job1) in a sample");
      if (/\badd\(\s*["'](job\d*|test|foo|example|my-job)["']/.test(b.body)) add("placeholder-name", 'job name says nothing about the work ("job1", "test")');
      for (const [, args] of b.body.matchAll(/console\.log\(([^)]*\b(?:instanceof|typeof)\b[^)]*)\)/g)) {
        const expr = (/[\w$.[\]]+\s+instanceof\s+[\w$.]+|typeof\s+[\w$.[\]]+/.exec(args) ?? [args])[0].trim();
        add("tautology", /instanceof\s+[\w$.]*Error$/.test(expr)
          ? `prints \`${expr}\`, which is always true here; show the error being caught and branch on \`instanceof\` instead`
          : /instanceof/.test(expr)
          ? `prints \`${expr}\`, which is always true here; print what the object holds or does instead`
          : `prints \`${expr}\`, which tells the reader nothing about the API; print the value or the state that changed instead`);
      }
      if (/\brequire\(|\bvar /.test(b.body)) add("commonjs", "CommonJS require or var in an ESM package's sample");
      for (const [, names] of b.body.matchAll(/^import \{([^}]+)\}/gm))
        for (const name of names.split(",").map((n) => n.trim().split(/\s+as\s+/).pop()).filter(Boolean))
          if ((b.body.match(new RegExp(`\\b${name}\\b`, "g")) || []).length < 2) add("unused-import", `imports ${name} and never uses it`);
      for (const [, name, cls] of b.body.matchAll(/(?:const|let) (\w+) = new (\w+)\(/g)) {
        if (BUILTIN.test(cls)) continue;
        if (!instances.has(cls)) instances.set(cls, new Map());
        const names = instances.get(cls);
        // A page's first instance sets its name; a second instance on one page (`slow` beside `client`) is a different object.
        if (named.has(`${cls} ${page}`)) continue;
        named.add(`${cls} ${page}`);
        if (!names.has(name)) names.set(name, { page, line });
      }
    }
  }
  for (const [cls, names] of instances) {
    if (names.size < 2) continue;
    const [, second] = [...names.values()];
    out.push({ ...second, rule: "one-name", message: `samples name the ${cls.toLowerCase()} ${[...names.keys()].join(", ")}; use one name across pages`, global: true });
  }
  return out;
}

export const lintSamples = (pages) => lintFindings(pages).map((f) => (f.global ? f.message : `${f.page}: ${f.message}`));

// Mermaid blocks: each opens with a diagram type, each number it shows is one the source states (when `allowedNumbers`
// is given), and a sentence after it says what to notice.
const DIAGRAM = /^\s*(flowchart|graph|sequenceDiagram|stateDiagram(-v2)?|classDiagram|erDiagram|timeline)\b/;
export function diagramFindings(text, { allowedNumbers } = {}) {
  text = clean(text);
  const out = [];
  const diagrams = blocks(text).filter((b) => b.lang === "mermaid");
  for (const d of diagrams) {
    const add = (message) => out.push({ line: lineAt(text, d.index), rule: "diagram", message });
    if (!DIAGRAM.test(d.body)) add(`a mermaid block does not open with a diagram type: ${d.body.split("\n")[0]}`);
    if (allowedNumbers) {
      const labels = d.body.replace(/^\s*(flowchart|graph) \w+/m, "").replace(/\b[A-Za-z]\w*\d\b/g, "");
      for (const n of new Set(labels.match(/\b\d+\b/g) || [])) if (!allowedNumbers.includes(Number(n))) add(`diagram shows ${n}, a number the source does not state`);
    }
    const after = text.slice(d.end).trimStart();
    if (!after || /^(#|```|~~~)/.test(after)) add("a diagram has no sentence after it saying what to notice");
  }
  return { count: diagrams.length, findings: out };
}

export function diagramProblems(text, { allowedNumbers } = {}) {
  const { count, findings } = diagramFindings(text, { allowedNumbers });
  return { count, problems: findings.map((f) => f.message) };
}

// GitHub's heading slug: lower case, punctuation dropped (letters and digits in any script kept), spaces to hyphens; a
// repeated heading gets -1, -2.
export const slug = (heading) => heading
  .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, "").replace(/\s+#+\s*$/, "")
  .trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, "").replace(/ /g, "-");

// ATX (`## Title`) and setext (`Title` over `===` or `---`) headings outside code and comments.
const BLOCK_START = /^\s*([-*+]|\d+[.)])\s|^\s*[>|#]|^\s*$/;
export function headings(text) {
  text = clean(text);
  const lines = prose(text).split("\n");
  const raw = text.split("\n");
  const seen = new Map();
  const out = [];
  lines.forEach((l, i) => {
    let level = 0;
    let title = null;
    const atx = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/.exec(l);
    if (atx) { level = atx[1].length; title = raw[i].replace(/^ {0,3}#{1,6}[ \t]*/, "").replace(/[ \t]+#+[ \t]*$/, "").trim(); }
    else if (i > 0 && /^ {0,3}(=+|-+)[ \t]*$/.test(l) && !BLOCK_START.test(lines[i - 1]) && !/^ {0,3}(#{1,6})/.test(lines[i - 1])) {
      level = l.trim()[0] === "=" ? 1 : 2;
      title = raw[i - 1].trim();
      i -= 1;
    }
    if (!level) return;
    const base = slug(title);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.push({ level, text: title, slug: n ? `${base}-${n}` : base, line: i + 1 });
  });
  return out;
}

// GitHub-style heading anchors for a page, plus explicit `<a id="...">` anchors.
export const anchors = (text) => new Set([...headings(text).map((h) => h.slug), ...[...clean(text).matchAll(/<a\s+(?:id|name)=["']([^"']+)["']/gi)].map((m) => m[1])]);

// Markdown links and images outside code and comments: inline `[text](target)` and reference-style `[text][label]`,
// `[label][]` and `[label]` with a `[label]: target` definition. Each: { text, target, start, textStart, textEnd, line }.
const label = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
export function links(text) {
  text = clean(text);
  let t = noInlineCode(text);
  const out = [];
  const push = (m, inner, target) => {
    const textStart = m.index + m[0].indexOf("[") + 1;
    out.push({ text: text.slice(textStart, textStart + inner.length), target, start: m.index, textStart, textEnd: textStart + inner.length, line: lineAt(text, m.index) });
  };
  const defs = new Map();
  t = t.replace(/^ {0,3}\[([^\]\n]+)\]:[ \t]*<?([^\s>]+)>?.*$/gm, (m, name, target) => {
    if (!defs.has(label(name))) defs.set(label(name), target);
    return blank(m);
  });
  const INNER = "((?:[^[\\]\\n]|\\[[^\\]\\n]*\\])*)";
  t = t.replace(new RegExp(`!?\\[${INNER}\\]\\(\\s*(?:<([^>\\n]+)>|([^)\\s]+))(?:\\s+["'][^"']*["'])?\\s*\\)`, "g"), (m0, inner, angled, bare, index) => {
    push({ index, 0: m0 }, inner, angled ?? bare);
    return blank(m0);
  });
  for (const m of t.matchAll(new RegExp(`!?\\[${INNER}\\](?:\\[([^\\]\\n]*)\\])?`, "g"))) {
    const key = label(m[2] || m[1]);
    if (key && defs.has(key)) push(m, m[1], defs.get(key));
  }
  return out.sort((x, y) => x.start - y.start);
}

const EXTERNAL = /^([a-z][a-z0-9+.-]*:|\/\/|\/)/i; // a URL, a protocol-relative link, or a site-root path the checker cannot resolve
// Resolves a relative link from `page` to { file, anchor }, where file is relative to the docs dir (the page itself for "#x").
export function resolveLink(page, target) {
  if (EXTERNAL.test(target)) return null;
  const [file, anchor = null] = target.split("#");
  let decoded = file;
  try { decoded = decodeURI(file); } catch { /* keep the raw path */ }
  let a = anchor;
  try { a = anchor && decodeURIComponent(anchor); } catch { /* keep the raw anchor */ }
  return { file: file ? path.normalize(path.join(path.dirname(page), decoded)).split(path.sep).join("/") : page, anchor: a };
}

// Every relative link resolves to a file, and every #anchor names a heading on its target page.
export function linkFindings(pages, { dir } = {}) {
  pages = cleanPages(pages);
  const out = [];
  for (const [page, text] of Object.entries(pages)) {
    for (const l of links(text)) {
      const r = resolveLink(page, l.target);
      if (!r) continue;
      const add = (message) => out.push({ page, line: l.line, rule: "links", message });
      let target = pages[r.file];
      if (target === undefined) {
        const onDisk = dir ? path.join(dir, r.file) : null;
        if (!onDisk || !fs.existsSync(onDisk)) { add(`links to ${l.target}, which does not exist`); continue; }
        if (!r.file.endsWith(".md") || !fs.statSync(onDisk).isFile()) continue; // a source file or directory; anchors such as #L10 are not headings
        target = fs.readFileSync(onDisk, "utf8");
      }
      if (r.anchor && !anchors(target).has(r.anchor)) {
        const near = [...anchors(target)].filter((a) => a.includes(r.anchor) || r.anchor.includes(a)).slice(0, 3);
        add(`links to ${l.target}, but ${r.file === page ? "this page" : r.file} has no heading with the anchor #${r.anchor}${near.length ? ` (did you mean #${near.join(", #")}?)` : ""}`);
      }
    }
  }
  return out;
}

// Every page can be reached from the entry page by following links.
export function reachabilityFindings(pages, { entry }) {
  pages = cleanPages(pages);
  const seen = new Set([entry]);
  const queue = [entry];
  while (queue.length) {
    const page = queue.shift();
    for (const l of links(pages[page] ?? "")) {
      const r = resolveLink(page, l.target);
      if (r && pages[r.file] !== undefined && !seen.has(r.file)) { seen.add(r.file); queue.push(r.file); }
    }
  }
  return Object.keys(pages).filter((p) => !seen.has(p)).map((page) => ({ page, line: 1, rule: "reachability", message: `no chain of links reaches this page from ${entry}; link it from the reading path` }));
}

// Page type from front matter `type:`, else from the page's path (folders count: `api/queue.md` is reference). Concept
// rules apply only to a page declared or named as a concept; a page of no recognized type is "other" and gets none.
export function pageType(file, text = "") {
  const front = /^---\n([\s\S]*?)\n---/.exec(clean(text))?.[1];
  const declared = front && /^type:\s*["']?([\w /-]+?)["']?\s*$/m.exec(front)?.[1]?.toLowerCase();
  const rel = file.split(path.sep).join("/").replace(/\.[^./]+$/, "").toLowerCase();
  const name = declared ?? rel;
  const base = declared ?? rel.split("/").pop();
  if (/quick-?start|getting[- ]started|get[- ]started/.test(name)) return "quickstart";
  if (/tutorial/.test(name)) return "tutorial";
  if (/how-?to/.test(name)) return "how-to";
  if (/reference|(^|[/_ -])api([/_ -]|$)/.test(name)) return "reference";
  if (/^(index|readme|entry|landing|home)$/.test(base)) return "index";
  if (/migrat|upgrad/.test(name)) return "migration";
  if (/troubleshoot|faq|(^|[/_ -])errors?$/.test(name)) return "troubleshooting";
  if (/changelog|release-notes/.test(name)) return "changelog";
  if (/install|setup|configur|usage|example|(^|[/_ -])cli([/_ -]|$)|contribut|guide/.test(name)) return "guide";
  if (/(^|\/)concepts?\//.test(rel) && !declared) return "concept";
  if (/concept|retr|idempot|explain|how-it-works|architecture|overview|lifecycle|internals|design/.test(name)) return "concept";
  return "other";
}

// Callouts a docs site renders: GitHub alerts, Docusaurus and MkDocs admonitions, and MDX callout components.
const CALLOUT = /^>\s*\[!(WARNING|IMPORTANT|CAUTION|NOTE|TIP)\]|^:::\s*(warning|caution|danger|note|tip|info|important)\b|^[!?]{3}\+?\s+(warning|caution|danger|note|tip|info|important|attention|bug|failure)\b|<(Callout|Warning|Note|Caution|Tip|Admonition)\b/im;
// Words that name a risk outright. Words such as "again" or "duplicate" do not count: a retry page says them in passing.
const RISK = /\b(warning|caution|careful|not safe|unsafe|data loss|side effects?|gotcha|dangerous|irreversible|cannot be undone)\b/gi;
const SAVE_RUN = /\bsave (this|it|the [\w ]{0,20}) as\b/i;
const RUN_LINE = /^\s*(\$ )?(node [\w./-]+\.m?[jt]s\b|npm (i|install)\b|pnpm add\b|yarn add\b)/m;
const OPTIONAL = /^(no|false|optional|-|–|—)$/i;

// Rules by page type: concept pages explain and illustrate but hold no save-and-run steps; a concept page that names a
// risk puts the warning in a callout; reference input tables have a Default column.
export function pageFindings(pages) {
  pages = cleanPages(pages);
  const out = [];
  for (const [page, text] of Object.entries(pages)) {
    const type = pageType(page, text);
    const add = (line, rule, message) => out.push({ page, line, rule, message });
    const body = prose(text);
    if (type === "concept") {
      body.split("\n").forEach((l, i) => {
        if (SAVE_RUN.test(l)) add(i + 1, "concept-steps", 'a concept page has a save-and-run step ("save this as"); show the example and its output, and move the steps to a quickstart, tutorial or how-to');
        for (const m of l.matchAll(/`((?:node [\w./-]+\.m?[jt]s|npm (?:i|install)\b)[^`]*)`/g)) add(i + 1, "concept-steps", `a concept page tells the reader to run \`${m[1]}\`; link to the page that has the steps`);
        if (/\bnpm (i|install)\b/.test(l.replace(/`[^`]*`/g, ""))) add(i + 1, "concept-steps", "a concept page has an install step; link to the quickstart instead");
      });
      for (const b of blocks(text)) if (b.lang !== "mermaid" && RUN_LINE.test(b.body)) add(lineAt(text, b.index), "concept-steps", "a concept page has a run or install command block; link to the page that has the steps");
      // Conservative on purpose: only a word that names a risk outright ("warning", "not safe", "side effect") asks for a
      // callout; a page that says "again" or "duplicate" while explaining retries does not.
      const words = body.replace(/`[^`]*`/g, "");
      const risk = [...words.matchAll(RISK)];
      if (risk.length && !CALLOUT.test(body)) {
        const found = [...new Set(risk.map((m) => m[0].toLowerCase()))];
        add(lineAt(text, risk[0].index), "callout", `the page names a risk ("${found.join('", "')}") but has no callout; put the warning next to it in a > [!WARNING], [!IMPORTANT], [!CAUTION], [!NOTE] or [!TIP] alert (or the site's admonition)`);
      }
    }
    if (type === "reference") {
      const lines = body.split("\n");
      lines.forEach((l, i) => {
        if (!/^\s*\|(.+)\|[ \t]*$/.test(l) || !/^\s*\|?[ \t]*:?-{3,}/.test(lines[i + 1] ?? "") || /^\s*\|/.test(lines[i - 1] ?? "")) return;
        const split = (row) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.replace(/[`*_]/g, "").trim().toLowerCase());
        const cells = split(l);
        if (cells.some((c) => /default/.test(c))) return;
        // An input table either says so in its first column (Parameter, Argument, Option) or has a Required column. A
        // Name | Type | Description or Property | Type | Description table usually lists returned fields, which have no default.
        const req = cells.findIndex((c) => /^required/.test(c));
        const named = /^(param(eter)?s?|options?|arg(ument)?s?)$/.test(cells[0]);
        const required = /^(name|prop(erty|erties)?|key|field|setting)s?$/.test(cells[0]) && req >= 0;
        if (!named && !required) return;
        // A Required column with no optional row means every input is required, so a Default column would hold only "None".
        if (req >= 0) {
          const rows = [];
          for (let k = i + 2; k < lines.length && /^\s*\|/.test(lines[k]); k++) rows.push(split(lines[k]));
          if (rows.length && !rows.some((r) => OPTIONAL.test(r[req] ?? ""))) return;
        }
        add(i + 1, "default-column", `parameter table (${cells.join(" | ")}) has no Default column; add one, writing "None" for required parameters`);
      });
    }
  }
  return out;
}

// Splits backticked text into a name chain: `queue.add()` -> [queue, add], `new Queue(opts)` -> [Queue].
const CHAIN = /^(?:new\s+)?([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)(?:\(.*\))?;?$/s;
// One api-names line as a bare identifier: "`new Queue(options)`" -> Queue, "queue.add(name, fn)" -> add.
export const apiName = (line) => {
  const chain = CHAIN.exec(line.replace(/#.*/, "").replace(/`/g, "").trim())?.[1];
  return chain ? chain.split(".").pop() : null;
};

const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s/;
const ROW = /^\s*\|/;
// The lines of the paragraph, list item or table row that holds line i, in prose with headings blanked.
function unitOf(lines, i) {
  if (ROW.test(lines[i])) return [i, i];
  let a = i;
  let b = i;
  while (a > 0 && lines[a - 1].trim() && !LIST_ITEM.test(lines[a]) && !ROW.test(lines[a - 1])) a--;
  while (b < lines.length - 1 && lines[b + 1].trim() && !LIST_ITEM.test(lines[b + 1]) && !ROW.test(lines[b + 1])) b++;
  return [a, b];
}

// API names (one per line in the agent's api-names file) mentioned in backticks on a non-reference page: each has a heading
// on the reference page, and its first mention on each page sits in a paragraph, list item or table row that links to the
// reference page.
export function apiFindings(pages, { names }) {
  pages = cleanPages(pages);
  const want = new Set(names.map(apiName).filter(Boolean));
  const refs = Object.keys(pages).filter((p) => pageType(p, pages[p]) === "reference");
  if (!refs.length) return [{ page: Object.keys(pages)[0] ?? "-", line: 1, rule: "api-coverage", message: "no reference page in this set (a page named like reference.md or api.md, or front matter type: reference), so API mentions were not checked", warning: true }];
  const entries = new Map(); // name -> [{ page, slug }]
  for (const ref of refs) for (const h of headings(pages[ref])) {
    for (const token of new Set(h.text.replace(/`/g, "").match(/[A-Za-z_$][\w$]*/g) || [])) {
      if (!want.has(token)) continue;
      if (!entries.has(token)) entries.set(token, []);
      entries.get(token).push({ page: ref, slug: h.slug });
    }
  }
  const out = [];
  for (const name of want) if (!entries.has(name)) out.push({ page: refs[0], line: 1, rule: "api-coverage", message: `\`${name}\` is in the API names file but no heading on ${refs.join(" or ")} names it; write its entry (API names are bare identifiers such as \`Queue\` or \`add\`, one per line, with no receiver, \`new\` or parentheses)` });
  for (const [page, text] of Object.entries(pages)) {
    if (refs.includes(page)) continue;
    const lines = prose(text).split("\n");
    for (const h of headings(text)) {
      lines[h.line - 1] = blank(lines[h.line - 1]);
      if (/^ {0,3}(=+|-+)[ \t]*$/.test(lines[h.line] ?? "")) lines[h.line] = blank(lines[h.line]);
    }
    const body = lines.join("\n");
    const pageLinks = links(text).map((l) => ({ ...l, ref: refs.includes(resolveLink(page, l.target)?.file) }));
    const seen = new Set();
    for (const m of body.matchAll(/`([^`\n]+)`/g)) {
      const chain = CHAIN.exec(m[1].trim())?.[1].split(".");
      const name = chain && [...chain].reverse().find((s) => want.has(s));
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const line = lineAt(text, m.index);
      const entry = entries.get(name);
      if (!entry) { out.push({ page, line, rule: "api-coverage", message: `\`${name}\` has no entry on ${refs.join(" or ")}; write the entry or remove the claim` }); continue; }
      const [a, b] = unitOf(lines, line - 1);
      if (pageLinks.some((l) => l.ref && l.line >= a + 1 && l.line <= b + 1)) continue;
      const rel = path.relative(path.dirname(page), entry[0].page).split(path.sep).join("/");
      out.push({ page, line, rule: "api-link", message: `first mention of \`${m[1]}\` on this page has no link to the reference beside it; write [\`${m[1]}\`](${rel}#${entry[0].slug})` });
    }
  }
  return out;
}

// Markdown pages under `dir`, keyed by path relative to it (hidden folders and node_modules skipped).
export function readPages(dir) {
  const pages = {};
  const walk = (sub) => {
    for (const e of fs.readdirSync(path.join(dir, sub), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name.startsWith(".") || e.name === "node_modules") continue;
      const rel = sub ? `${sub}/${e.name}` : e.name;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith(".md")) pages[rel] = clean(fs.readFileSync(path.join(dir, rel), "utf8"));
    }
  };
  walk("");
  return pages;
}

// Runs every check. Returns { pages, errors, warnings }, each finding { page, line, rule, message }.
export function checkDocs(dir, { entry = null, apiNames = null, pkgDir = null, pkgName = null, allowedNumbers = null } = {}) {
  const pages = readPages(dir);
  const findings = [];
  const warnings = [];
  findings.push(...linkFindings(pages, { dir }));
  if (entry) {
    if (pages[entry] === undefined) findings.push({ page: entry, line: 1, rule: "reachability", message: `entry page ${entry} is not in ${dir}` });
    else findings.push(...reachabilityFindings(pages, { entry }));
  }
  if (apiNames) for (const f of apiFindings(pages, { names: apiNames })) (f.warning ? warnings : findings).push(f);
  findings.push(...pageFindings(pages));
  findings.push(...lintFindings(pages));
  for (const [page, text] of Object.entries(pages)) findings.push(...diagramFindings(text, { allowedNumbers }).findings.map((f) => ({ page, ...f })));
  if (pkgDir && pkgName) {
    let runs = [];
    try { runs = runSamples(pages, { pkgDir, pkgName }); } catch (error) {
      findings.push({ page: entry ?? Object.keys(pages)[0] ?? "-", line: 1, rule: "samples", message: `replay could not start: ${error.message}` });
    }
    for (const r of runs) {
      if (r.status === "mismatch") findings.push({ page: r.page, line: r.line, rule: "samples", message: `\`${r.command.split("\n").pop()}\` printed ${JSON.stringify(r.got.slice(0, 160))}, but the page shows ${JSON.stringify(r.want.slice(0, 160))}; paste the real output or fix the sample` });
      if (r.status === "unverified") warnings.push({ page: r.page, line: r.line, rule: "samples", message: "this output was not replayed (a partial change, elided code, or a command the replay cannot run); check it by hand or mark it Not run" });
    }
  } else {
    warnings.push({ page: entry ?? Object.keys(pages)[0] ?? "-", line: 1, rule: "samples", message: "samples were not replayed; pass --package <dir> --name <package-name>" });
  }
  const order = (a, b) => a.page.localeCompare(b.page) || a.line - b.line;
  return { pages: Object.keys(pages), errors: findings.sort(order).map(({ global, ...f }) => f), warnings: warnings.sort(order) };
}
