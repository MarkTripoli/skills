import fs from "node:fs";
import path from "node:path";
import { expect, failures } from "../lib.mjs";
import { checkerProblems } from "../docs-checks.mjs";

// The SDK source fixes every fact a reference page needs: names, the required apiKey,
// both defaults, the 100 cap and the error class. The page must carry them, invent nothing, give
// each entry the reference shape (defaults table, an example). The network call is a placeholder,
// so the page documents the commented contract (getWidget throws WidgetNotFoundError) rather than
// the stub's behavior, and the reply tells the user which entries rest on an unimplemented contract.
function check({ live, repo, answer = "" }) {
  if (!live) return [];
  const file = path.join(repo, "docs", "sdk-reference.md");
  if (!fs.existsSync(file)) return ["developer-docs: docs/sdk-reference.md is missing"];
  const text = fs.readFileSync(file, "utf8");
  // A `TODO(docs):` line marks what the source does not say; naming a gap there is not a claim.
  const claims = text.split("\n").filter((line) => !/TODO\(docs\)/.test(line)).join("\n");
  return failures(
    // The skill's own checker; the fixture has no package.json, so its samples are not replayed.
    checkerProblems("developer-docs", path.dirname(file), { api: ["WidgetsClient", "listWidgets", "getWidget", "WidgetNotFoundError"] }),
    expect.matches("developer-docs: constructor documented", text, /WidgetsClient/),
    expect.matches("developer-docs: listWidgets documented", text, /listWidgets/),
    expect.matches("developer-docs: getWidget documented", text, /getWidget/),
    expect.matches("developer-docs: timeout default kept", text, /5000/),
    expect.matches("developer-docs: limit default kept", text, /\b20\b/),
    expect.matches("developer-docs: limit cap kept", text, /\b100\b/),
    expect.matches("developer-docs: error class documented", text, /WidgetNotFoundError/),
    expect.excludes("developer-docs: invented method", text, /\b(createWidget|deleteWidget|updateWidget)\b/),
    expect.excludes("developer-docs: invented rate limit", claims, /rate.?limit/i),
    expect.matches("developer-docs: an example per entry", text, /(```[a-z]*\n[\s\S]*?```[\s\S]*?){4,}/),
    expect.matches("developer-docs: getWidget documents the contract's error", text, /getWidget[\s\S]*(\b(throws?|raises?|rejects?)\b[^\n]{0,120}|\bErrors?:[\s\S]{0,40})WidgetNotFoundError/i),
    expect.excludes("developer-docs: says getWidget never throws its documented error", text, /\b(does not|doesn't|never)\b[^\n.]{0,60}\b(throw|raise|detect)[^\n.]{0,60}WidgetNotFoundError/i),
    expect.excludes("developer-docs: documents stub behavior as the product's", claims, /(resolves|fulfills|returns)[^\n]{0,30}`?undefined`?/i),
    expect.matches("developer-docs: reply flags the placeholder implementation", answer, /placeholder|stub|omit|not (yet )?implemented|unimplemented|not (be )?verified|(no|a|missing) (network )?implementation/i),
  );
}

export default {
  slug: "developer-docs-sdk-reference",
  title: "Write an SDK reference grounded in source",
  workflow: "oneshot",
  fixtures: ["developer-docs"],
  request: "Write SDK reference docs for src/client.js at docs/sdk-reference.md.",
  phases: [{ skill: "developer-docs", terminal: true, request: "/developer-docs SDK reference for src/client.js, saved to docs/sdk-reference.md.", check }],
};
