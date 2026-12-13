// Builds a runtime-specific install tree from the canonical skills. Used by scripts/build-runtimes.mjs (CLI)
// and scripts/install.mjs (installer). Throws on a malformed adapter or skill; the callers report.
//
// Output: <dest>/skills/<name>/ (SKILL.md with the runtime's notes inserted after line 6),
//         <dest>/agents/ (one worker definition per agent-* skill, in the runtime's format, when it has one),
//         codex only: skills/<name>/agents/openai.yaml and <dest>/config.snippet.toml.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanSkills } from "./layout.mjs";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const RUNTIMES = ["claude-code", "codex", "oh-my-pi", "pi"];

// Worker definition format per runtime; pi has no worker mechanism, so its tree carries none.
export const WORKER_FORMAT = { "claude-code": "md", "oh-my-pi": "md", codex: "toml" };

export const WORKER_MODEL_RUNTIMES = ["claude-code", "oh-my-pi", "codex"];
export const PINNED_WORKERS = ["agent-implementer", "agent-outline-implementer"];
const CLAUDE_ALIAS = /^(fable|opus|sonnet|haiku)(\[[^\]]*\])?$/;
const CLAUDE_FAMILY = /^(fable|opus|sonnet|haiku)(?![a-z])/i;
export function runtimeModel(runtime, id) {
  if (runtime === "claude-code") {
    const bare = id.replace(/^anthropic\//, "");
    return /^claude-/.test(bare) || CLAUDE_ALIAS.test(bare) ? bare : null;
  }
  if (runtime === "codex") {
    const bare = id.replace(/^(openai|openai-codex)\//, "");
    return /claude/i.test(bare) || CLAUDE_FAMILY.test(bare) || bare.includes("/") ? null : bare;
  }
  return WORKER_MODEL_RUNTIMES.includes(runtime) ? id : null;
}

const manualIndexMutation = Object.freeze({
  schema: 'skills.task-index/v1', validate: 'full-existing-index-and-relative-nonsymlink-artifact-path',
  allocation: 'reserve-generation-and-next-contiguous-four-digit', staging: '.artifact-staging/<uuid>.md',
  reservation: '.artifact-reservations/<uuid>.json-exclusive-create', digest: 'sha256-exact-utf8',
  recordFields: Object.freeze(['id', 'iteration', 'path', 'sha256', 'type', 'status', 'summary']),
  supersedes: 'prior-current-or-omit-first', current: 'new-record-id', generationIncrement: 1,
  publish: 'exclusive-hard-link-staging-to-semantic-path', write: 'exclusive-sibling-temp-atomic-rename',
  rollback: 'remove-published-artifact-if-index-write-fails', cleanup: 'remove-staging-and-reservation-after-success', onConflict: 'abort',
});
export const TASK_ARTIFACT_DISTRIBUTION = Object.freeze({
  canonical: Object.freeze({ mode: 'manual-index-mutation', contract: manualIndexMutation }),
  plugin: Object.freeze({ mode: 'manual-index-mutation', contract: manualIndexMutation }),
  runtime: Object.freeze({ mode: 'adjacent-helper', required: false }),
  portable: Object.freeze({ mode: 'adjacent-helper', required: false }),
});
const BASE_HELPERS = Object.freeze(["task-artifacts.mjs", "task-root.mjs", "publication-proof.mjs", "publication-proof-policy.mjs"]);
export const ADJACENT_HELPERS = Object.freeze([...BASE_HELPERS, "contract.mjs"]);
const CONTRACT_CONSUMERS = new Set([
  "agent-implementation-reviewer", "babysit", "deliver", "describe-pr", "fix-bug", "fix-code-review",
  "implement-outline", "implement-plan", "iterate-evidence", "iterate-implementation", "record-evidence",
  "reproduce-bug", "resolve-pr-reviews", "review-code", "test-app", "verify-implementation",
]);
export const adjacentHelpers = skillName => CONTRACT_CONSUMERS.has(skillName) ? ADJACENT_HELPERS : BASE_HELPERS;

export function parseAdapter(content, file) {
  const title = /^# (.+)$/m.exec(content)?.[1]?.trim();
  const sections = [];
  for (const line of content.split("\n")) {
    if (line.startsWith("## ")) sections.push([line.slice(3).trim(), []]);
    else if (sections.length > 0) sections[sections.length - 1][1].push(line);
  }
  for (const section of sections) section[1] = section[1].join("\n").trim();
  const names = sections.map(([name]) => name);
  if (!title || names[0] !== "Skill notes" || names[1] !== "Install") {
    throw new Error(`${path.relative(repoRoot, file)}: expected an H1 title and H2 sections "Skill notes" then "Install" first (found ${names.join(", ") || "none"})`);
  }
  const notes = sections[0][1];
  const noteLines = notes.split("\n").length;
  if (noteLines > 12) throw new Error(`${path.relative(repoRoot, file)}: Skill notes must be at most 12 lines (found ${noteLines})`);
  return { title, notes };
}

export function parseSkill(file) {
  const content = fs.readFileSync(file, "utf8");
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(content);
  if (!fm) throw new Error(`${file}: missing frontmatter`);
  const name = /^name:\s*(.*)$/m.exec(fm[1])?.[1]?.trim();
  const description = /^description:\s*(.*)$/m.exec(fm[1])?.[1]?.trim();
  if (!name || !description) throw new Error(`${file}: frontmatter needs name and description`);
  return { content, name, description, body: content.slice(fm[0].length) };
}

function titleCase(name) {
  return name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

// The purpose sentence: strip YAML quotes, and "Child worker role that " (capitalising the next word).
export function shortDescription(text, max = 80) {
  const purpose = text.replace(/^(["'])(.*)\1$/, "$2").replace(/^Child worker role that (\w)/, (_, c) => c.toUpperCase());
  const sentence = purpose.split(/(?<=\.)\s/)[0].trim();
  return sentence.length <= max ? sentence : `${sentence.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

const quote = (value) => JSON.stringify(value);

function tomlMultiline(value) {
  return `"""\n${value.replace(/\\/g, "\\\\").replace(/"""/g, '\\"\\"\\"')}\n"""`;
}

const noDsStore = (src) => { const base = path.basename(src); return base !== ".DS_Store" && base !== "__pycache__" && !base.endsWith(".pyc"); };

export function copyTaskArtifactHelper(skillTarget) {
  const references = path.join(skillTarget, "references");
  fs.mkdirSync(references, { recursive: true });
  for (const name of adjacentHelpers(path.basename(skillTarget))) fs.copyFileSync(path.join(repoRoot, "shared", name), path.join(references, name));
}

// Returns { skills: [names], workers }. `skillNames` narrows an installer build; omitted builds the collection.
export function buildRuntime(runtime, dest, { skillNames, workerModel = null } = {}) {
  if (!RUNTIMES.includes(runtime)) throw new Error(`unknown runtime "${runtime}"; choose one of ${RUNTIMES.join(", ")}`);
  const runtimeFile = path.join(repoRoot, "runtimes", `${runtime}.md`);
  if (!fs.existsSync(runtimeFile)) throw new Error(`missing runtime adapter ${path.relative(repoRoot, runtimeFile)}`);
  const adapter = parseAdapter(fs.readFileSync(runtimeFile, "utf8"), runtimeFile);

  const layout = scanSkills(path.join(repoRoot, "skills"));
  if (layout.problems.length) throw new Error(layout.problems.map((p) => `${path.relative(repoRoot, p.path)}: ${p.message}`).join("\n"));
  const requested = skillNames ? new Set(skillNames) : null;
  const available = new Set(layout.skills.map((skill) => skill.name));
  const unknown = requested ? [...requested].filter((name) => !available.has(name)) : [];
  if (unknown.length) throw new Error(`unknown skill${unknown.length === 1 ? "" : "s"}: ${unknown.join(", ")}`);
  const selected = requested ? layout.skills.filter((skill) => requested.has(skill.name)) : layout.skills;
  const selectedNames = new Set(selected.map((skill) => skill.name));

  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(path.join(dest, "skills"), { recursive: true });
  if (WORKER_FORMAT[runtime]) fs.mkdirSync(path.join(dest, "agents"), { recursive: true });

  const snippet = [];
  let workers = 0;
  for (const { name, dir: source } of selected) {
    const target = path.join(dest, "skills", name);
    fs.cpSync(source, target, { recursive: true, filter: noDsStore });
    copyTaskArtifactHelper(target);

    const skill = parseSkill(path.join(source, "SKILL.md"));
    const lines = skill.content.split("\n");
    if (lines.length < 7 || lines[6] !== "") throw new Error(`${name}/SKILL.md: expected line 6 to be the shared sentence followed by a blank line`);
    const inserted = [...lines.slice(0, 6), "", `Runtime: ${adapter.title}.`, adapter.notes, ...lines.slice(6)];
    fs.writeFileSync(path.join(target, "SKILL.md"), inserted.join("\n"));
    relinkSkillTree({ targetDir: target, sourceDir: source, destSkills: path.join(dest, "skills"), skills: layout.skills, selected: selectedNames });

    if (runtime === "codex") {
      fs.mkdirSync(path.join(target, "agents"), { recursive: true });
      fs.writeFileSync(path.join(target, "agents", "openai.yaml"), ["interface:", `  display_name: ${quote(titleCase(name))}`, `  short_description: ${quote(shortDescription(skill.description))}`, ""].join("\n"));
    }

    if (!name.startsWith("agent-") || !WORKER_FORMAT[runtime]) continue;
    workers += 1;
    const workerDir = path.join(dest, "agents");
    const relinked = mapInstalledLinks(skill.body.trim(), { fromDir: source, toDir: WORKER_FORMAT[runtime] === "md" ? workerDir : null, destSkills: path.join(dest, "skills"), skills: layout.skills, selected: selectedNames });
    const body = [`Runtime: ${adapter.title}.`, adapter.notes, "", relinked].join("\n");
    const pin = workerModel && PINNED_WORKERS.includes(name) ? runtimeModel(runtime, workerModel) : null;
    if (WORKER_FORMAT[runtime] === "md") {
      fs.writeFileSync(path.join(dest, "agents", `${name}.md`), ["---", `name: ${name}`, ...(pin ? [`model: ${quote(pin)}`] : []), `description: ${skill.description}`, "---", "", body, ""].join("\n"));
    } else {
      fs.writeFileSync(path.join(dest, "agents", `${name}.toml`), [`name = ${quote(name)}`, `description = ${quote(skill.description)}`, ...(pin ? [`model = ${quote(pin)}`] : []), `developer_instructions = ${tomlMultiline(body)}`, ""].join("\n"));
      snippet.push(`[agents.${name}]`, `config_file = "./agents/${name}.toml"`, "");
    }
  }

  if (runtime === "codex") fs.writeFileSync(path.join(dest, "config.snippet.toml"), snippet.join("\n"));

  return { skills: selected.map((skill) => skill.name), workers };
}

// Plugin workers remain in the repository, so their links can reach canonical files.
export function rewriteRelativeLinks(body, fromDir, toDir) {
  return body.replace(/(\]\()([^)\s#]+)(#[^)\s]*)?(\))/g, (whole, open, target, anchor = "", close) => {
    if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(target)) return whole;
    const resolved = path.resolve(fromDir, target);
    if (!fs.existsSync(resolved)) return whole;
    return `${open}${path.relative(toDir, resolved).split(path.sep).join("/")}${anchor}${close}`;
  });
}

const PUBLISHED = "https://github.com/MarkTripoli/skills/blob/main";
export function mapInstalledLinks(text, { fromDir, toDir, destSkills, skills, selected }) {
  return text.replace(/(\]\()([^)\s#]+)(#[^)\s]*)?(\))/g, (whole, open, target, anchor = "", close) => {
    if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(target)) return whole;
    const resolved = path.resolve(fromDir, target);
    if (!fs.existsSync(resolved)) return whole;
    const owner = skills.find((skill) => resolved === skill.dir || resolved.startsWith(skill.dir + path.sep));
    if (owner && selected.has(owner.name) && toDir) {
      const installed = path.join(destSkills, owner.name, path.relative(owner.dir, resolved));
      return `${open}${path.relative(toDir, installed).split(path.sep).join("/")}${anchor}${close}`;
    }
    const relative = path.relative(repoRoot, resolved);
    if (relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return whole;
    return `${open}${PUBLISHED}/${relative.split(path.sep).join("/")}${anchor}${close}`;
  });
}

export function relinkSkillTree({ targetDir, sourceDir, destSkills, skills, selected }) {
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && entry.name.endsWith(".md")) {
        const source = path.join(sourceDir, path.relative(targetDir, file));
        fs.writeFileSync(file, mapInstalledLinks(fs.readFileSync(file, "utf8"), { fromDir: path.dirname(source), toDir: path.dirname(file), destSkills, skills, selected }));
      }
    }
  };
  visit(targetDir);
}
