# Canon delivery workflow

Use Matt Pocock’s workflow for product and engineering work. Canon’s lab skills provide rules for drafts, source imports, films, and design. Read the applicable lab skill from [AGENTS.md](../AGENTS.md) when you reach that work.

## Route the work

[Workbench design in Linear](https://linear.app/peu-commun/project/workbench-design-8744ef9a60fc), in the Canon team (`CAN`), tracks active work, status, dependencies, and review evidence. Git holds specs and lasting technical decisions. Before you start, find the existing Linear issue or create one in Canon.

Apply this rule to the latest request, even in a chat that started with a different task. A request to summarize a commit needs no issue. If the user then asks for a plan to fix what you found, find or create the issue before writing the plan. Name the issue in your first update after the lookup.

If the chat points to an old folder, locate the active Canon checkout. Read its `AGENTS.md` and this workflow before proceeding.

1. If a material product decision is open, use `grilling`. Check the source and existing decisions before asking the owner.
2. If the work spans several sessions, use `to-spec` to record the agreed behavior and acceptance checks.
3. Split the spec into Canon issues with `to-tickets`. Use Linear’s blocked-by relations to show which issues must finish first.
4. Use `implement` for each ready ticket. If the change is small and the intent is clear, start with implementation. Add a regression test when needed.
5. Review the change against the spec and Canon’s rules. Run the checks that prove the behavior. Report what passed and what remains open. Scale review to risk: automated checks for docs and small fixes, the owner in the gallery for visual work, and a review by a different model than the author for logic, data, film engine, or design system code.

If a skill is missing from the chat’s skill list, look for its `SKILL.md` in the local Matt skill directory at `/Users/emmanuelbaah/.agents/skills/`. The four paths are `grilling/SKILL.md`, `to-spec/SKILL.md`, `to-tickets/SKILL.md`, and `implement/SKILL.md`, relative to that directory. Use the file for the current step and respect any requirement for the owner to invoke it. If the file is unavailable, say which skill is missing and follow the applicable step with the tools you have.

Name the Matt step in your update when you start it. Keep ordinary engineering notes in the ticket. They need no separate approval.

## Link commits to Linear

Find or create a Canon issue before planning or editing product work. A read-only commit summary needs no issue.

Include the Canon issue ID in the subject or body of each commit. For example, use `CAN-12`. Canon issues before the CAN team used `APF-###`, and the check still accepts those keys on older branches. Run `pnpm verify:workflow origin/main` before opening a pull request.

Name each branch and worktree after its work in short kebab-case, starting with the issue key, for example `can-12-component-promotion`. MUST NOT use random or generated names. If the platform assigns a branch and limits pushes to it, push there and offer the owner a descriptive branch.

GitHub runs the Canon Workflow check for pull requests and merge groups. It checks new commits and skips merge commits. It checks the ID format. Confirm in Linear that the issue belongs to Canon and covers the work.

## Tracers and review

A tracer is a small checkpoint the owner can try from start to finish. Give each tracer a visible outcome and a way to verify it. Keep working tracers together in the current Canon preview. Show the first working tracer early.

When a tracer is ready for review, add the preview link, steps to try, test results, and any decision the owner needs to make to its Linear issue. If there is no useful preview, explain why and link to the verification evidence.

Continue independent work during review. If feedback blocks a dependent ticket, wait for that decision before starting the ticket. The agent handles routine choices about implementation, test boundaries, and equivalent behavior. The owner decides material changes to the experience and sensitive changes.

## Daily recaps

A local scheduled task on the owner's machine writes yesterday's recap to `docs/recaps/YYYY-MM-DD.md` at 6am. It covers how the work started, the approach taken, what changed course, and what was learned. Read recent recaps when picking up work you did not start. [docs/recaps/README.md](recaps/README.md) defines the format. [docs/recaps/scheduled-task.md](recaps/scheduled-task.md) has the task's prompt and setup steps. `pnpm recap` prints the raw material for a day.

## Canon checkpoints

- For a component draft, use the lab command and verification rules in [AGENTS.md](../AGENTS.md). The owner alone decides Keep or Toss.
- For a connected draft, use [the source workflow](../.agents/skills/lab-source/SKILL.md). Get approval before integrating changes into the connected repository.
- For Canon’s workbench, use Linear for current status and the [workbench plan](superpowers/plans/2026-11-29-canon-connected-workbench.md) for technical context.
- Before handoff, report the exact preview or check that proves the tracer. The owner controls Ship.
