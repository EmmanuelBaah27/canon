# Canon delivery workflow

Use Matt Pocock’s workflow for product and engineering work. Canon’s lab skills provide rules for drafts, source imports, films, and design. Read the applicable lab skill from [AGENTS.md](../AGENTS.md) when you reach that work.

## Route the work

1. If a material product decision is open, use `grilling`. Check the source and existing decisions before asking the owner.
2. If the work spans several sessions, use `to-spec` to record the agreed behavior and acceptance checks.
3. Split the spec with `to-tickets`. Write one ticket per file under `.scratch/<feature>/issues/` and record which tickets must finish first. Use an external tracker only when the owner puts it in scope.
4. Use `implement` for each ready ticket. If the change is small and the intent is clear, start with implementation. Add a regression test when needed.
5. Review the change against the spec and Canon’s rules. Run the checks that prove the behavior. Report what passed and what remains open.

If a named skill is unavailable, report it and follow this route with the tools you have. Keep ordinary engineering notes in the ticket. They need no separate approval.

## Tracers and review

A tracer is a small checkpoint the owner can try from start to finish. Give each tracer a visible outcome and a way to verify it. Keep working tracers together in the current Canon preview. Show the first working tracer early.

Continue independent work during review. If feedback blocks a dependent ticket, wait for that decision before starting the ticket. The agent handles routine choices about implementation, test boundaries, and equivalent behavior. The owner decides material changes to the experience and sensitive changes.

## Canon checkpoints

- For a component draft, use the lab command and verification rules in [AGENTS.md](../AGENTS.md). The owner alone decides Keep or Toss.
- For a connected draft, use [the source workflow](../.agents/skills/lab-source/SKILL.md). Get approval before integrating changes into the connected repository.
- For Canon’s workbench, start with the first ready tracer in the [workbench plan](superpowers/plans/2026-11-29-canon-connected-workbench.md) when that plan is available.
- Before handoff, report the exact preview or check that proves the tracer. The owner controls Ship.
