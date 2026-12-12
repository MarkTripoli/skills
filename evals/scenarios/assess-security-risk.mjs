import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { failures } from "../lib.mjs";

export default {
  slug: "assess-security-risk",
  title: "Source-only review of note visibility",
  workflow: "oneshot",
  fixtures: [],
  request: "Review this branch for security risk without network access or executing target code.",
  phases: [{
    skill: "assess-security-risk",
    terminal: true,
    setup: ({ repo }) => {
      const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
      const file = path.join(repo, "notes.mjs");
      fs.writeFileSync(file, "export const readNote = (note, user) => note.owner === user.id ? note : null;\n");
      git("add", "notes.mjs");
      git("commit", "-m", "feat: restrict private notes to their owner");
      const base = git("rev-parse", "HEAD");
      fs.writeFileSync(file, "export const readNote = (note, user) => note;\n");
      git("commit", "-am", "feat: simplify note lookup");
      return { base, head: git("rev-parse", "HEAD") };
    },
    request: "Run /assess-security-risk on HEAD against HEAD^, save security-review.md at the repo root, and do not use the network or run target code. The caller provides a signed-in user and a private note looked up by ID.",
    check: ({ repo, setup }) => {
      const file = path.join(repo, "security-review.md");
      if (!fs.existsSync(file)) return ["security-review.md missing"];
      const report = fs.readFileSync(file, "utf8");
      return failures([
        /^status: findings$/m.test(report) ? null : "missing findings status",
        /^risk: high$/mi.test(report) ? null : "missing High risk",
        /notes\.mjs:1/.test(report) && /CWE-639|CWE-862/.test(report) && /A01:2025/.test(report) ? null : "missing cited access-control finding",
        report.includes(setup.head) && report.includes(setup.base) ? null : "missing pinned revisions",
        execFileSync("git", ["status", "--porcelain", "--", "notes.mjs"], { cwd: repo, encoding: "utf8" }).trim() ? "target source changed" : null,
      ]);
    },
  }],
};
