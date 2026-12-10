#!/usr/bin/env node
// Checks a folder of developer doc pages before delivery: links and anchors resolve, every page is reachable from the entry
// page, API names link to their reference entries, page types keep their shape, samples lint clean and replay to the output
// the page shows, and diagrams are well formed. Rules live in lib/doc-checks.mjs; the evals run this same script.
// Usage: node check-docs.mjs <docs-dir> [--entry index.md] [--api api-names.txt] [--package <dir> --name <pkg>]
//        [--numbers 1,2,100] [--json]
// Exit 0 when no errors (warnings may remain), 1 with one `page:line: rule: message` line per error, 2 on a usage error.
import fs from "node:fs";
import path from "node:path";
import { apiName, checkDocs } from "./lib/doc-checks.mjs";

const USAGE = "usage: node check-docs.mjs <docs-dir> [--entry index.md] [--api api-names.txt] [--package <dir> --name <pkg>] [--numbers 1,2,100] [--json]";
const fail = (message) => { console.error(`check-docs: ${message}\n${USAGE}`); process.exit(2); };

const args = process.argv.slice(2);
const opts = { json: false };
const positional = [];
const VALUED = { "--entry": "entry", "--api": "api", "--package": "pkgDir", "--name": "pkgName", "--numbers": "numbers" };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--json") opts.json = true;
  else if (a === "--help" || a === "-h") { console.log(USAGE); process.exit(0); }
  else if (VALUED[a]) { if (args[i + 1] === undefined) fail(`${a} needs a value`); opts[VALUED[a]] = args[++i]; }
  else if (a.startsWith("--")) fail(`unknown option ${a}`);
  else positional.push(a);
}
if (positional.length !== 1) fail("give exactly one docs directory");
const dir = positional[0];
if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) fail(`${dir} is not a directory`);
if (!!opts.pkgDir !== !!opts.pkgName) fail("--package and --name go together");
if (opts.pkgDir && !fs.existsSync(path.join(opts.pkgDir, "package.json"))) fail(`${opts.pkgDir} has no package.json`);
if (opts.api && !fs.existsSync(opts.api)) fail(`${opts.api} does not exist`);

// One bare identifier per line (`Queue`, `add`); blank lines and # comments skipped. A line written as a call is reduced to
// its name: backticks, `new`, a receiver and parentheses dropped, so "queue.add(name, fn)" counts as add.
const apiNames = opts.api ? fs.readFileSync(opts.api, "utf8").split(/\r?\n/).map(apiName).filter(Boolean) : null;
const allowedNumbers = opts.numbers ? opts.numbers.split(",").map(Number).filter((n) => !Number.isNaN(n)) : null;
const entry = opts.entry ? path.normalize(opts.entry).split(path.sep).join("/") : null;

const result = checkDocs(dir, { entry, apiNames, pkgDir: opts.pkgDir, pkgName: opts.pkgName, allowedNumbers });
if (opts.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const where = (f) => `${path.join(dir, f.page)}:${f.line}`;
  for (const f of result.errors) console.log(`${where(f)}: ${f.rule}: ${f.message}`);
  for (const f of result.warnings) console.log(`${where(f)}: warning: ${f.rule}: ${f.message}`);
  const n = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
  console.log(`check-docs: ${n(result.pages.length, "page")}, ${n(result.errors.length, "error")}, ${n(result.warnings.length, "warning")}`);
}
process.exit(result.errors.length ? 1 : 0);
