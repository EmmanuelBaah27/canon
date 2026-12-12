# Daily recaps

A scheduled task writes one recap a day at 6am, covering the day before: `docs/recaps/YYYY-MM-DD.md`. Days with no Canon sessions or commits get no file. Tracked in CAN-50.

The task is a Claude desktop app scheduled task on the owner's machine, not part of the repo. [scheduled-task.md](scheduled-task.md) has its prompt and setup steps.

`pnpm recap [--date YYYY-MM-DD]` collects the raw material: the owner's and agent's words from every Canon Claude Code session that day, and every commit on any branch. The agent adds Linear CAN issues updated that day.

## What a recap is for

Linear says what moved. Git says what changed. The recap keeps what neither holds: why the day went the way it did. Write for a reader, human or agent, who arrives cold a month later and needs to know what isn't obvious.

## Format

```markdown
# 2026-12-12

## How it started
What the owner asked for first, in their words where it matters, and what prompted it.

## Approach
The path taken and why. Name the options weighed and the one chosen.

## What changed course
Wrong turns, surprises, owner corrections, scope changes. Say what triggered each.

## What was learned
Non-obvious facts about the codebase, tools, or the owner's taste. One bullet each, specific enough to act on.

## Left open
Unfinished threads, decisions waiting on the owner, with issue keys.
```

## Rules

- Prefer the non-obvious. Skip anything a reader gets from `git log` or the Linear issue title.
- Quote the owner only for decisions and corrections, and keep quotes short.
- Name issues (`CAN-12`), branches, and files so the reader can follow up.
- Leave out a section that has nothing in it, rather than padding it.
- Never invent intent. If the transcript doesn't say why, don't guess.
- Propose `TASTE.md` rules only through the owner, as `AGENTS.md` requires. A recap may note "possible taste rule" but never adds one.
