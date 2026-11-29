# Canon Connected Workbench Implementation Plan

> Use the Matt-first route for multi-session work. Use `to-spec` to capture settled product decisions, `to-tickets` to split the work into end-to-end checkpoints, and `implement` for each ready ticket. This document is an engineering aid. It does not require separate approval.

Goal: Connect the recovered workbench layout to Canon's real component previews and DialKit controls.

Architecture: One workbench selection owns the arrangement, layer, and preview props. The canvas, Layers tab, and DialKit read that selection. Canvas position and zoom stay separate from the draft and its panels.

Tech stack: React, TypeScript, Vite, Tailwind, DialKit, and Playwright.

Spec: [Visual value controls](../specs/2026-11-23-visual-value-controls-design.md).
Visual reference: [Recovered HTML prototype](../references/connected-component-workbench.html).

## Global constraints

- Keep the existing specimen shell and imported preview isolation.
- Use Canon’s shared components and named design-system tokens from `src/index.css` for all new workbench interface styles. This includes colors, spacing, radii, typography, shadows, focus, and motion.
- Use the connected design system’s tokens inside its preview. A primitive color trial stays in the draft preview until the owner approves a semantic token.
- If a new visual value needs a token, use the design-system review process in `DESIGN_SYSTEM.md`. Use raw values for measured canvas geometry only when the value does not encode a visual choice.
- Apply each edit to the value's definition.
- Keep variant, state, breakpoint, and theme context when editing a source value.
- Preserve draft revisions, Undo and Redo, proposals, and copy behavior.
- Keep panel styling and icon changes separate from the functional checkpoint.

## Delivery workflow

A tracer is a small checkpoint the user can try from start to finish. Build each tracer through the preview, interaction, and verification. Keep working checkpoints together in the current Canon preview. Show the user a working tracer early. Continue independent work during review and wait only for feedback that blocks a dependent decision.

Ask the user about material changes to the experience and sensitive decisions. Handle routine engineering choices without waiting for approval. The user controls Ship.

## Review focus

- If a selected layer is absent from the next arrangement, select the closest available parent.
- If the user opens Issues, preserve the selected layer and its DialKit controls.
- If a component has a size but no state, show size and omit the empty state picker.
- If the pointer is over a panel, let the panel scroll. If the pointer is over the canvas, pan or zoom only the canvas.
- If an external preview fails, show a useful issue. Keep normal preview source labels off the canvas.

### Task 1: Wire the Layers panel

Files: `src/lab/specimen-page.tsx`, `src/canon/workbench-selection.ts`, `src/canon/workbench-layers.tsx`, `src/canon/dialkit.tsx`, and `tests/e2e/connected-workbench.spec.ts`.

Interface: `WorkbenchSelection` contains `arrangementId`, `layerId`, and `previewProps`. Each source-backed layer has a stable ID, parent ID, and source definition. `selectLayer(layers, requestedId, previousId)` returns the selected layer ID.

- [ ] Add a failing test that selects two source-backed parts, edits one through DialKit, and sees that part update on the real preview.
- [ ] Use a verified compound component with at least two editable parts and a third part with no supported editor. Keep all three visible in Layers.
- [ ] Wire Layers and canvas selection to the same ID. Resolve the DialKit editor from that part's source definition.
- [ ] Put Issues and Layers in one panel. Make sure that tab changes preserve selection, including when an issue appears.
- [ ] Run the focused browser test. Show the working selection and edit as the first tracer after it passes.

### Task 2: Add preview configuration at the top of the canvas

Files: `src/lab/specimen-page.tsx`, `src/canon/workbench-selection.ts`, `src/canon/workbench-toolbar.tsx`, `src/canon/connected-preview.tsx`, and `tests/e2e/connected-workbench.spec.ts`.

Interface: The toolbar receives source-declared preview axes and `onPreviewPropsChange(props)`. The same props select the rendered arrangement and the applicable DialKit values. Keep inferred presentation labels separate from source prop values.

- [ ] Add a failing test for a real Button with the Default variant and Large size. Make sure that the rendered component receives those values.
- [ ] Put arrangement, variant, size, and state in the top-center toolbar when the source provides them. Keep editable property controls in DialKit.
- [ ] Keep the current layer if it still exists after a configuration change. Otherwise, use the closest available parent.
- [ ] Test a component with no state axis and a selection whose layer disappears.
- [ ] Run the focused browser test. Commit the preview configuration checkpoint after it passes.

### Task 3: Pan and zoom inside the canvas

Files: `src/lab/specimen-page.tsx`, `src/lab/workbench-viewport.tsx`, `src/lab/workbench-viewport.test.ts`, and `tests/e2e/connected-workbench.spec.ts`.

Interface: `WorkbenchViewport` owns a transform with `x`, `y`, and `scale`. The panel shell stays outside that transform. Keep `FitFrame` available for other specimen pages.

- [ ] Add failing tests for cursor-centered zoom, Fit, and wheel panning.
- [ ] Support trackpad panning, Space-drag, pinch, zoom buttons, and Fit. Track input directly during a gesture.
- [ ] Consume gestures only over the canvas. Preserve page zoom, panel scrolling, text entry, and keyboard control use.
- [ ] Verify the same panel bounds before and after pan and zoom. Verify pointer and keyboard access in both themes.
- [ ] Run the viewport and browser tests. Commit the canvas checkpoint after they pass.

### Task 4: Clean up the canvas and verify the complete flow

Files: `src/canon/connected-preview.tsx`, `src/canon/external-preview-frame.tsx`, `src/canon/issues-rail.tsx`, and `tests/e2e/connected-workbench.spec.ts`.

- [ ] Add a failing test that checks the canvas omits routine source and example labels. Keep source details available on demand.
- [ ] Show preview failures in Issues. Keep the last usable preview and its controls while a new revision loads.
- [ ] Verify layer selection, configuration, a DialKit edit, Undo, and zoom together on one real imported component.
- [ ] Run `pnpm typecheck`, the browser suite, and the grid check for the chosen draft. Commit after the checks pass.

### Task 5: Match the panel styling

Files: `src/index.css`, `src/canon/workbench-layers.tsx`, `src/canon/issues-rail.tsx`, and `src/canon/dialkit.tsx`.

- [ ] Read the installed DialKit stylesheet. Identify the visual properties Canon can share, including surface, border, radius, spacing, and disclosure motion.
- [ ] Map approved values to Canon panel tokens. Use those tokens for Layers and Issues. Keep DialKit on its supported styling interface.
- [ ] Review light and dark themes, keyboard focus, narrow layouts, and reduced motion.
- [ ] Migrate Canon's own interface from Lucide to Central Icons. Check the existing Mande package, `@central-icons-react/all`, as the starting point. Confirm dependency approval before installation. Keep imported components' icon dependencies separate.
- [ ] Update the icon rule in `DESIGN_SYSTEM.md` and `AGENTS.md` when the migration lands. Match the size and accessible label of each icon control.
- [ ] Run the shell and browser checks. Commit the styling pass separately.

### Task 6: Enforce design tokens before merge

Start this work with the first interface change. Extend the check as the workbench grows.

- [ ] Add `pnpm verify:design` for changed Canon interface files. Reject new raw visual values, unknown token references, and bypasses of shared controls that the check covers.
- [ ] Test valid token use, a raw value, an unknown token, a shared-control bypass, and a measured canvas value. Allow a visual exception only when the owner approves the exact occurrence.
- [ ] Keep Canon interface checks separate from connected-draft validation. Verify that neither system supplies styles to the other.
- [ ] Run the verifier in GitHub Actions. Confirm that GitHub requires it before calling it a merge gate.

## Checkpoint verification

- The end-to-end Button test covers layer selection, variant changes, a label edit, Review edits, Undo, Redo, and zoom.
- The `visual-value-controls` draft passes `pnpm lab grid visual-value-controls`.
- Canon's interface uses Central Icons. The workbench tests cover docked and floating panels, both themes, keyboard focus, and reduced motion.
- The active GitHub ruleset for `main` requires the `Design System Compliance` check.
- Local repository approval is saved for the approved commit. After a server restart, Review edits restores the approval and rediscovers the same component. Applying a patch still requires approval and a matching checkout.
