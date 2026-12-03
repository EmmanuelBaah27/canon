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

## Check agent output

1. Prepare the system contracts from reviewed component and token evidence. Keep the contracts separate from the agent output.
2. Save the contracts as a JSON array. Use the fields in `ApprovedGenerationSystem`.
3. Ask the agent to return a JSON object with a `files` map from relative paths to source text.
4. Run `pnpm check:generated approved-systems.json northwind artifact.json`.
5. If the check passes, review the generated files in the connected repository workflow.

The command uses the selected contract and rejects output from the other system. The contracts file supplies trusted input. This command does not grant design system approval or write generated files to the connected repository.

## Check generated drafts in Canon

1. Commit `canon.generation.json` with the reviewed contracts in `systems`.
2. List each generated component path in `targets`. Give each target a `system` ID and a `stylesheets` array.
3. Include `canon.generation.json` in the connected design system's approved `rules`.
4. Open the component with **New component draft**.

Canon reads the contract and listed source files from the approved commit. If a generated file fails the check, Canon stops draft creation and shows the reason. Run `pnpm exec playwright test tests/e2e/generated-intake.spec.ts tests/e2e/searchable-select.spec.ts` to verify this flow.

The direct Open and Closed picker interaction remains outside this tracer. APF-121 owns that preview reliability work.
