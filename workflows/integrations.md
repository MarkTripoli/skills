# Integrations

Each skill here operates one external tool or platform and is useful only where that tool is. Source: `skills/integrations/`. Install a single skill with `node scripts/install.mjs <runtime> --skill <name> --yes`.

| Skill | Tool | Use it to | Needs |
|---|---|---|---|
| [`coasts`](../skills/integrations/coasts/SKILL.md) | Coasts | Run services and service-backed tests in the Coast for this worktree | The Coast CLI and a Coastfile |
| [`simview`](../skills/integrations/simview/SKILL.md) | Simulators and browsers | Make device and page work visible to the owner | The separately built [viewer](../tools/simview/README.md) |

GitHub pull requests through `gh` are the collection default and need no integration skill.
