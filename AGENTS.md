# canon

## Route each request

Use [the Matt-first workflow](docs/workflow.md) when a request starts or changes scope. A commit summary needs no Linear issue. If a later request asks you to plan a fix, the new request triggers the workflow even in the same chat.

If the request calls for a Canon feature, fix, or code review, read the workflow and find or create the Canon Linear issue before you plan, edit, or choose a skill. Name the issue in your first update after the lookup. Use the lab skills below for Canon-specific rules.

Name each branch and worktree you create after its work. Use short kebab-case, and start with the Canon issue key when there is one, for example `apf-138-branch-naming`. MUST NOT use random or generated names. If the platform assigns a branch and limits pushes to it, push there and offer the owner a descriptive branch.

<context>

A design lab you build with an agent. It holds:

- **Specimens** (`src/specimens/<slug>`): kept components, one idea each, shown in the gallery at `/` with a workbench at `#/s/<slug>`.
- **Drafts** (`src/drafts/<slug>`): new work waiting for a keep or toss. They show under "To judge" in the gallery.
- **Films** (`film.ts` next to a specimen, or `src/films/<slug>/storyboard.ts`): code-defined videos that drive the real component, rendered frame by frame to mp4.
- **Taste** (`TASTE.md`): Owner-approved guidance for Canon’s own interface.

</context>

<instructions>

- Read `GRID.md`, `DESIGN_SYSTEM.md`, and `canon.design-system.json` before building or reviewing. For Canon interface changes, apply `TASTE.md` before design and during review.
- Create work with `pnpm lab new <slug>`. MUST NOT hand-create a draft folder: the command writes the registry entry, component, and film in the shape the lab and renderer expect.
- New work starts as a draft. Only the owner keeps or tosses it, in the gallery or by asking you to run `pnpm lab keep` / `pnpm lab toss`. MUST NOT judge for them.
- Record draft decisions in `LEDGER.md`. Propose taste rules only from feedback about Canon’s own interface. Add a rule only after the owner approves it.
- Use `--json` when you need to read a command's result.
- `pnpm lab grid <slug>` MUST pass before handing work over.
- Films MUST stay deterministic: state comes from `useFilmFrame()` and the timeline, never `Math.random`, timers, or wall-clock time. `pnpm lab check <film>` MUST pass before a render is called done.
- UI uses the shadcn components in `src/components/ui` and the tokens in `src/index.css`. Hardcoded visual values and bypassing a shared component require an issue and owner approval. Change the theme there, not per component. Canon interface icons come from Central Icons through `src/components/ui/icons.tsx`. Use 20 px icons by default with the 1.5 px stroke preset. Use 32 px square icon buttons in the workbench.
- Canon base interface text is 14 px. Use `text-sm` for this size.
- Read a still after rendering it. "It rendered" is not "it looks right".
- DialKit (`dialkit`) is installed for live tuning. Use `useDialKit` while values are being tuned, and bake the final numbers into plain constants before a film is called done, because films must be deterministic.
- The lab's version is `version` in `package.json`; releases and what to do about them are in `CHANGELOG.md`.
- Ask before adding a dependency.

| Task | Load |
| --- | --- |
| Owner asks what to do, how it works, or is new | `.agents/skills/lab-start/SKILL.md` |
| Update or upgrade the lab, or "what changed" | `.agents/skills/lab-update/SKILL.md` |
| Connect a design system, import or retheme a source component, or update a connected draft | `.agents/skills/lab-source/SKILL.md` |
| Build or refine a component | `.agents/skills/lab-component/SKILL.md` |
| Without-versus-with explainer | `.agents/skills/lab-explainer/SKILL.md` |
| Make, retime, or render a film | `.agents/skills/lab-film/SKILL.md` |
| Propose new ideas | `.agents/skills/lab-ideas/SKILL.md` |

</instructions>

<commands>

```bash
pnpm dev                                  # lab at :5420, films at /film.html?film=<film>
pnpm lab help                             # every command
pnpm lab new <slug> [--kind component|explainer|breakdown] [--name ".."] [--idea ".."] [--size 480x320]
pnpm lab list [--json]
pnpm lab keep <slug>
pnpm lab toss <slug> --reason "one line"
pnpm lab grid <slug>
pnpm lab check <film> [--theme light|dark]
pnpm lab still <film> <seconds> [--theme light|dark]
pnpm lab render <film> [--theme light|dark] [--height 2160] [--no-sound] [--sheet 2]
pnpm lab export <film> [--theme light|dark|both] [--height 2160] [--no-sound]
pnpm typecheck && pnpm lint && pnpm build
```

</commands>
