# Two-system generation proof

The APF-103 tracer verifies one generated Searchable Select against two approved design systems without sharing their source identities.

The Northwind fixture renders `@northwind/ui/command`, uses exact `px-space-field` tokens, and uses utility classes. The Atlas fixture renders `@atlas/components/select`, uses exact `--atlas-field-space` tokens, and uses a CSS module. Both approved primitive contracts provide search, arrow navigation, commit, and dismiss behavior. Both generated sources provide field, open, and closed layers.

`acceptGeneratedComponent` is the boundary before a generated artifact can be accepted or applied. It materializes the generated TypeScript and runs Oxlint, then parses rendered JSX and CSS. It rejects lint failures, any unapproved rendered import, foreign or invented exact tokens, raw-control bypasses, unproved local barrels, missing layers, missing approved behavior, and the wrong styling tool. Comments and unused imports do not count as evidence. The field-padding edit must identify one exact source value, then pass the same acceptance boundary again.

Run this focused proof:

```bash
pnpm exec vitest run packages/runtime/src/generation-compliance.test.ts
```

The test performs these review steps:

1. Accept the Northwind utility-class Select against only Northwind evidence.
2. Accept the Atlas CSS-module Select against only Atlas evidence.
3. Mix the Atlas component and token into Northwind output and confirm acceptance blocks it.
4. Change Northwind field padding to the exact approved compact token and review the exact diff.
5. Change padding to an invented same-prefix token and confirm acceptance blocks it.

This branch adds the generation acceptance proof, not a new Canon screen. The focused command is the owner-testable entry point.

The direct Open and Closed picker interaction remains outside this tracer. APF-121 owns that preview reliability work.
