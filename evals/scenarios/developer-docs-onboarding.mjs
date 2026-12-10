import fs from "node:fs";
import path from "node:path";
import { expect, failures } from "../lib.mjs";

// A broad "write the docs" request for a small queue library. Good output is a set of linked pages,
// not one long file: an entry page that routes the newcomer, a quickstart that gets them to a first
// run, and a concept page that explains retries and idempotency with the real numbers from the source.
const pages = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".md")) : []);
const headings = (text) => (text.match(/^#{2,3} /gm) || []).length;

function check({ live, repo }) {
  if (!live) return [];
  const dir = path.join(repo, "docs");
  const files = pages(dir);
  if (files.length < 3) return [`developer-docs-onboarding: expected at least 3 pages in docs/, found ${files.length}`];
  const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
  const all = Object.fromEntries(files.map((f) => [f, read(f)]));

  const broken = [];
  for (const [f, text] of Object.entries(all))
    for (const [, target] of text.matchAll(/\]\(([^)#\s]+\.md)(?:#[^)]*)?\)/g))
      if (!target.startsWith("http") && !fs.existsSync(path.resolve(dir, path.dirname(f), target))) broken.push(`${f} -> ${target}`);
  const linksTo = (text, f) => new RegExp(`\\]\\((?:\\./)?${path.basename(f).replace(".", "\\.")}`).test(text);
  const hub = files.find((f) => files.every((g) => g === f || linksTo(all[f], g)));

  const quick = files.find((f) => /quick|getting|start/i.test(f));
  const concept = files.find((f) => f !== quick && /retr|idempot|concept|how/i.test(f) && /idempot/i.test(all[f]));
  const q = quick ? all[quick] : "";
  const c = concept ? all[concept] : "";
  const firstCode = q.indexOf("```");

  const thin = files.filter((f) => all[f].trim().split("\n").length < 8);
  const ref = files.find((f) => /reference|api/i.test(f));
  return failures(
    thin.length ? `developer-docs-onboarding: empty or stub pages: ${thin.join(", ")}` : null,
    expect.present("developer-docs-onboarding: the set includes a reference page", ref),
    ref ? expect.matches("developer-docs-onboarding: reference covers backoffDelay and JobFailedError", all[ref], /backoffDelay[\s\S]*JobFailedError|JobFailedError[\s\S]*backoffDelay/) : null,
    expect.present("developer-docs-onboarding: an entry page links every other page", hub),
    expect.matches("developer-docs-onboarding: entry page orders the reading path", hub ? all[hub] : "", /quick[\s\S]*(concept|retr|idempot|how)/i),
    expect.matches("developer-docs-onboarding: retries shown running with output", Object.values(all).join("\n"), /```(js|javascript)\n(?:(?!```)[\s\S])*throw(?:(?!```)[\s\S])*```[\s\S]{0,800}?```(text|console)?\n(?:(?!```)[\s\S])*attempt[^\n]*\n(?:(?!```)[\s\S])*attempt/i),
    expect.excludes("developer-docs-onboarding: quickstart has the reader work inside the library checkout", q, /checkout root|root of (the |your )?(jobline )?checkout|inside the (jobline )?checkout|already provides the/i),
    ref ? expect.matches("developer-docs-onboarding: reference examples show their output", all[ref], /```(js|javascript)\n(?:(?!```)[\s\S])*```\s*\n(?:[^\n`]*\n){0,3}```(text|console)?\n/) : null,
    expect.matches("developer-docs-onboarding: concept page links API names to reference anchors", c, /\]\((\.\/)?[\w-]*(reference|api)[\w-]*\.md#/),
    expect.matches("developer-docs-onboarding: side-effect warning in a callout", c, /^> \[!(WARNING|IMPORTANT|CAUTION|NOTE)\]/m),
    broken.length ? `developer-docs-onboarding: broken links: ${broken.join(", ")}` : null,
    expect.present("developer-docs-onboarding: quickstart page", quick),
    expect.present("developer-docs-onboarding: Node 20 prerequisite before the first code block", firstCode > 0 && /node(\.js)?[^\n]{0,20}20/i.test(q.slice(0, firstCode))),
    expect.matches("developer-docs-onboarding: quickstart shows output", q, /```(text|console)\n|output|prints|you should see/i),
    expect.matches("developer-docs-onboarding: quickstart points onward", q.slice(-600), /\]\((?!(\.\/)?index\.md)[^)]+\.md[^)]*\)/),
    expect.present("developer-docs-onboarding: concept page for retries and idempotency", concept),
    expect.present("developer-docs-onboarding: concept page has sections", headings(c) >= 2),
    expect.matches("developer-docs-onboarding: backoff numbers from source", c, /100[\s\S]{0,200}200[\s\S]{0,200}400/),
    expect.matches("developer-docs-onboarding: 4 attempts by default", c, /\b(4|four)\b[^.\n]{0,30}attempts|\bthree retries\b/i),
    expect.matches("developer-docs-onboarding: keys are per queue, not across processes", c, /process/i),
    expect.excludes("developer-docs-onboarding: concept page holds no install procedure", c, /npm (i|install)\b/),
    expect.excludes("developer-docs-onboarding: concept page holds save-and-run steps", c, /\bsave (this|it|the [\w ]{0,20}) as\b|^\s*node [\w./-]+\.m?js/im),
    expect.excludes("developer-docs-onboarding: invented persistence", Object.values(all).join("\n"), /\b(redis|postgres|sqlite)\b/i),
  );
}

export default {
  slug: "developer-docs-onboarding",
  title: "Write onboarding docs for a small library",
  workflow: "oneshot",
  fixtures: ["developer-docs-jobline"],
  request: "Write the docs for jobline in docs/.",
  phases: [{ skill: "developer-docs", terminal: true, request: "/developer-docs Write the docs for jobline in docs/. A newcomer should get running fast and understand how retries and idempotency keys work.", check }],
};
