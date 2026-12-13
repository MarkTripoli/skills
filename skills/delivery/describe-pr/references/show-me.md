# Teach how the system works

Draw the behavior a reviewer needs to predict. For a new system, orient the reader first. For an existing system, keep the caller or consumer in view and mark what changes.

| Review question | Useful view |
|---|---|
| Where does this subsystem fit? | Context sketch or data flow with entry points, boundaries, state owners, and external dependencies. |
| How does the rule work? | Worked example, decision table, or state diagram. Follow a meaningful input through decisions and effects. |
| Why does order matter? | Sequence diagram or timeline. Show the changed handoff, commit, or wait. |
| What does a record represent? | Small relationship diagram or annotated records. Show identity, ownership, and a relevant read or write. |

Name real components and what they own. Label what crosses an arrow or boundary. If one condition changes the outcome, show both branches with the condition beside the decision. Mark illustrative values as examples. A compact table, pseudocode, or diagram is sufficient; use a sentence for a simple local change. Use descriptive alt text for a hosted image and confirm it renders on GitHub.

Before saving, ask whether the reviewer could predict a nearby case without opening the diff. Add a missing rule to the view, not another explanation below it.

## Example: payment retry

An invoice scheduler passes an invoice ID to the payment worker. Both the first run and retries use that invoice ID as the lookup key. If the ledger already has a completed attempt, the worker returns it without calling the provider. Otherwise the worker calls the provider and records the result. Show the ledger lookup at the branch.

That explains the rule. A recorded replay showing one provider charge belongs in Evidence.
