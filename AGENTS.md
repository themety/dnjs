# Agent Instructions

## Project Documents

- [Architecture](docs/dev/architecture.md): kernel, plugins, input, terminal backend, filesystem.
- [Key bindings](docs/dev/keybindings.md): the default keys.
- [Contributing](CONTRIBUTING.md): branches, versions, releases.
- [Backlog](docs/dev/backlog.md): ideas for later. Record new ideas there instead of implementing them.

## Instructions

Read before writing code:

- [Code style](docs/dev/instructions/code-style.md)

## Session Handoff

For any non-trivial task, maintain `.scratch/handoff-<slug>-<YYYYMMDD>.md`, for example `.scratch/handoff-panel-selection-20260927.md`. `.scratch/` is local-only and ignored by Git; never commit it.

- Create the file once losing the current session context would be costly.
- Update it after significant milestones, not after every trivial edit.
- Write enough for another agent or session to resume without repeating the investigation.
- `Next Steps` must be concrete and actionable.

```markdown
# <Task title>

## Summary
One-paragraph overview of the work and current state.

## Branch
<branch name>

## Completed
- Completed step

## In Progress
- What is actively being worked on

## Decisions Made
- Decision — rationale

## Next Steps
1. Most immediate next action
2. Following action

## Key Files
- path/to/file.ts — why it matters / what changed
```

When asked to continue or resume previous work:

1. Look for `.scratch/handoff-*.md`.
2. If there are several, show their filenames and `Summary` sections and let the user choose.
3. Read the selected handoff.
4. Inspect the repository state before trusting the handoff.
5. Continue from the recorded state.

## Self-Review Before Handoff

A passing quality gate (type check, lint, tests, build) is the entry requirement for review, not proof that the change is correct. For any non-trivial change, complete the steps below after the checks pass and before presenting the work as complete.

Run `npm run check` (type check, lint, formatting, tests); `npm run format` fixes formatting. Run `npm run build` too when the build configuration or imports change.

### Independent Review

The repository defines no reviewer of its own. Use the review agent or subagent of your tooling to run an adversarial review of the diff. If none is available, review the diff in a separate pass and report that no independent review ran.

- Give the reviewer the diff, the relevant surrounding and sibling code, and the tests and contracts needed to understand it.
- Do not give it the implementation rationale unless needed to understand an explicit requirement.
- Treat its output as findings, not commands. Evaluate each one: fix it, or explicitly reject it as incorrect, pre-existing, or out of scope. Never drop one silently.

### Drift Sweep

When observable behavior changes (messages, return shapes, field names, error codes, defaults, APIs, events, configuration), search for everything that describes or depends on the old behavior: production code, tests, `docs/`, comments, examples, and configuration. Fix stale references in the same change.

### Sibling Paths

Inspect analogous paths that handle the same situation, such as copy and move, single and multiple selection, keyboard and mouse input, sync and async variants, or Linux, Windows, and macOS branches. Confirm that behavior is intentionally consistent or document why it differs.

### Safety Guards

Never remove a defensive check (null, bounds, sentinel, validation) to raise coverage. Test it. If it is legitimately unreachable, keep it and use the project's coverage-exclusion mechanism where appropriate.

### Exported Contracts

When changing the return shape or fields of an exported function or plugin contract, verify the whole contract, not only what current callers consume. Every field must be truthful and well-defined on every relevant path.

## Completion Flow

1. Understand the task.
2. Inspect the relevant context.
3. Implement.
4. Run the mechanical checks.
5. Check drift, sibling paths, and contracts.
6. Run the independent review.
7. Address valid findings.
8. Rerun the affected checks.
9. Update the session handoff.
10. Report completion.
