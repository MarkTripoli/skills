---
name: agent-slack-control-plane
description: Protocol for operating Slack visibility on agent work in one of two modes (a direct feature thread for a /deliver task, or per-ticket threads in a Jira orchestration run). Use when /deliver, /describe-pr, /resolve-pr-reviews or a Jira orchestration run that enables Slack needs Slack status or owner steering; not for implementing product work.
---

Read the [writing guide](https://github.com/MarkTripoli/skills/blob/main/shared/WRITING.md) and the [collection conventions](https://github.com/MarkTripoli/skills/blob/main/shared/CONVENTIONS.md) before drafting, revising, or replying; a checkout of the collection has both under `shared/`.

# Agent Slack Control Plane

Choose one mode for a task, in this order, and keep it across stages.

1. `task.md` has `slack_thread_ts`, or a new `deliver` task with an existing Slack token file: feature-thread mode. Read [references/feature-thread.md](../skills/delivery/agent-slack-control-plane/references/feature-thread.md#feature-thread-mode). It posts rarely and reads only owner answers to its own blockers.
2. A Jira orchestration run that explicitly enables Slack visibility and steering: Jira-run mode. Read [references/jira-run.md](../skills/delivery/agent-slack-control-plane/references/jira-run.md). Slack is a control surface and public progress log; the orchestration ledger remains the source of truth.
3. Otherwise: no Slack; say so once.

## Token file

Load Slack settings immediately before each Slack API call, in the same shell command, from the operator-controlled file `${SLACK_AGENT_ENV_FILE:-$HOME/.config/agent-slack/env}`:

```bash
set -a; . "${SLACK_AGENT_ENV_FILE:-$HOME/.config/agent-slack/env}"; set +a
```

The file lives outside every repository and is readable only by the operator (`chmod 600`). It supplies:

- `SLACK_AGENT_BOT_TOKEN`: the bot OAuth token (`xoxb-…`). Required by both modes.
- `SLACK_AGENT_CHANNEL_ID`: the channel ID that feature-thread mode posts to, for example `C012ABC34`. Jira-run mode ignores it and uses the channel the orchestrator supplies.
- `SLACK_AGENT_OWNER_ID`: optional. The project owner's Slack member ID, for example `U012ABC34`, not a display name. It lets feature-thread mode [read blocker answers](../skills/delivery/agent-slack-control-plane/references/feature-thread.md#wait-for-the-answer) from the thread. Jira-run mode ignores it and uses the owner ID the orchestrator supplies.

Both modes require `curl` and `node`. Run `bash <skill-dir>/scripts/slack-post.sh post <message-file> [channel]` for a parent, `reply <message-file> <channel> <thread-ts>` for a blocker, or `update <message-file> <channel> <ts>` for the existing root. Run `bash <skill-dir>/scripts/slack-read.sh <channel> <thread-ts> <oldest-ts>` only for an authorized thread. These helpers source the operator token file and reject Slack API errors. Never print, log, commit, copy, rotate or request the token; never source repository-controlled `.env`. Missing settings degrade Slack, not product delivery unless expressly gated.

## API and failure rules

Use the bot OAuth token (`xoxb-…`) with `Authorization: Bearer "$SLACK_AGENT_BOT_TOKEN"`. `chat.postMessage` and `chat.update` are required API operations and need the `chat:write` scope. Owner steering and feature-thread blocker answers also use `conversations.replies`, which needs `channels:history` for a public channel or `groups:history` for a private one. Validate errors from Slack's JSON response rather than treating a successful HTTP connection as a successful post/read.

Classify missing scope, bot-not-in-channel, invalid token, an invalid supplied channel ID, or API failure as a Slack harness/configuration issue. Record the exact Slack error and the smallest owner action needed, then continue the product workflow with Slack disabled or degraded. Do not mark a ticket, implementation subagent, or the run goal `blocked` for this unless the prompter explicitly made Slack a delivery gate. Do not make unrequested Slack app, scope, channel-membership, credential, or workspace changes to recover.

All Slack operations target the supplied channel ID. Do not perform discovery or request discovery scopes such as `groups:read`. Reply polling, when enabled, uses only the access Slack requires for that configured channel.

## Handoff

The orchestration ledger and final report include the configured channel, optional project-owner member ID, each ticket's thread permalink, latest status timestamp, last processed reply timestamp, accepted instructions, rejected instructions with reasons, and any non-blocking Slack-control-plane configuration issue.

## Post a blocker

Feature-thread mode follows [its blocker protocol](../skills/delivery/agent-slack-control-plane/references/feature-thread.md#post-a-blocker); ordinary gates and handoffs are not blockers.
