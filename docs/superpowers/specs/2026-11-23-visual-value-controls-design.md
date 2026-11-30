# Visual value controls for Canon

Implementation status: the current build is a development checkpoint. It covers the Canon and Mande preview examples, source-derived color controls, border width, and the demonstrated draft revision flows. The multi-layer workbench, general extraction pipeline, semantic token approval, and source write-back remain planned. The acceptance checks below describe the full design.

This spec defines the first release. A user selects a component layer, edits its visual values on the canvas, and copies the result. A token is a named design value. Canon reads the available tokens from the connected system's `@theme` CSS.

## Canvas controls

Use the shared workbench header, canvas, and footer for every draft. Show the plain draft name beside the Lab link. Order header actions by purpose. Show Anatomy, Film, Undo and Redo, the source action, Toss and Keep, and Theme in that order when available. Use the draft status to decide when Keep and Toss appear.

The left panel has Layers and Issues tabs. Layers shows nested parts. Issues replaces the floating `IssuesRail`. It lists render mismatches, values without tokens, values without controls, and design findings.

The controls panel shows one level of always-visible sections for the selected layer. Layout holds spacing and geometry. Typography holds text size, weight, and color. Background, Border, and Icon each hold their own controls. Surface holds radius and elevation. Behavior holds supported component settings and motion. Show a component setting only when the preview supports it. Leave settings such as `asChild` and slots to the example unless Canon can edit them in the live preview. Show a group only when it contains controls. A label can own inherited typography and text color in the panel. The edit still targets the source definition that sets those values. Spacing stays with its container. It shows values for the active variant and labels each control with its target file. Each control has a changed dot, Reset, and a lock toggle. The panel shows controls without explanatory copy.

Show Variant, Size, and State only when the selected layer defines those options. Apply a toolbar change to that layer and keep its setting when another layer is selected. A layer with preview options is selectable even when it has no visual editors. Derive the options from source prefixes, state props, or `cva` variants. Keep variant, state, breakpoint, and theme context when editing a source value. Use a Light/Dark switch to select values for `dark:` variants.

## Edit rules

Apply each edit to the value's definition. Button padding targets `button.tsx` and applies to every use of that definition in the canvas. Draft Card padding targets the draft file. Do not add per-instance `className` overrides.

Keep an existing arbitrary value intact until the user edits it. On first touch, snap it to the nearest supported value. For example, `scale-[0.96]` becomes `scale-95` if 0.95 is the closest supported value. If the source already references a token, preserve that token exactly. For example, convert `[font-size:var(--text-compact)]` to `text-compact`.

If the user unlocks a control, preview the exact value with an inline style. Label it “not a token” and record its proposed name, category, and value. If the system has no scale for a value, list it in Issues. For example, `bg-(image:--primary-raised)` has no control. Reset restores the source value and clears the pending change and proposal for that control.

### Opacity

Show the color token and its opacity as separate controls. For `bg-primary/90`, show `primary` and 90%. Apply the opacity to the background color only. The opacity control moves from 0% to 100% in 5-point steps. Preserve existing off-step values until first touch, then apply the snap rule.

Keep opacity separate in the data model so a later release can support named numeric tokens such as `--opacity-muted: 0.5`. On export, preserve the color class's opacity modifier form for supported steps. Treat unlocked opacity values as proposals until they have approved tokens.

## Property editor contract

Chat edits create a new revision of the same draft that DialKit edits. After each revision, extract the affected properties again and check the rendered component. If a chat edit adds a border, show Border once Canon finds its definition and confirms the stroke renders. If Undo removes that definition, remove Border and stop applying its preview settings. Keep the rest of the controls in place.

For a local revision-enabled draft, Codex chat adds the next numbered source file under `src/drafts/<slug>/revisions/`. Each file renders the component and accepts preview overrides. The open draft loads the new revision when Vite detects the file. Undo selects the prior revision. It keeps the source files available for Redo. The Button checkpoint adds a Background editor while the draft is open.

For an imported draft with an exact renderer, record each chat edit separately from the pinned source. Bind new edits to the draft ID, source commit, path, and export. Apply the ordered class edits up to the selected revision to both the preview module and property discovery. If an edit does not match one source location, show the failure. Undo steps back one revision. Redo steps forward. A new chat revision becomes active in the open draft. Keep the connected repository unchanged.

The trusted local checkpoint renders Canon's pinned component exports using the matching theme and dependency lockfile. The Kbd checkpoint adds a stroke to the real imported component. Undo removes the stroke and its Border group.

For an approved external local checkout, bundle pinned source with the checkout's installed dependencies. Keep the external build configuration out of the bundler. Load the external theme into a sandboxed frame without same-origin access. Its content security policy blocks scripts without the preview nonce and blocks normal network resource requests. The sandbox does not prevent self-navigation. Send DialKit values to that frame for preview only. Show a build error and keep the last working frame when a revision fails to build.

The Mande Skeleton checkpoint verifies that a chat edit adds Border, the real component previews width and a Mande primitive color, and Undo removes Border while leaving Background available. The first external renderer supports local React and Tailwind checkouts with installed dependencies. Remote dependency setup and arbitrary framework adapters are separate work.

Group fields by the design decision they serve. Use one editor for each decision across components. Finding a CSS value does not by itself justify a control.

Each editor defines the source evidence it needs, the fields it can show, and the values each field accepts. Enable a field only when Canon can preview it and identify the source range to patch. If a state inherits a value, show the value and let the user return to its definition. Adding an absent property or state override requires a separate action.

Border is the first shared editor. Input and Button qualify because their source defines a border. A Card without a border does not qualify.

Separate color trials from token selection. A primitive token names a color value. A semantic token names a purpose. Keep the current source token visible. Let users try primitive colors from the connected design system without changing the source. Keep primitive trials separate from semantic choices so the same color does not appear twice in one picker.

When the user selects a primitive, record a semantic token proposal in the draft. Show the proposal and its source patch in Review source edits. Apply both only after approval. If the user returns to the current color, remove the pending proposal. Group the primitive palette by family and show shades for the selected family. Imported Input and Button use this flow with Canon's Tailwind palette.

Reuse the color editor for Border, Background, Text, and Icon when the source defines the color. Keep each property's trial and proposal separate. If an icon inherits text color, use Text to change it. Show a separate Icon editor only when the source defines an independent icon color.

Keep the selected state's prefixes when applying a color or turning the border off. Turning it back on restores the prior width and color. Show Width when the source defines a width and the renderer can apply a supported value. Keep width changes in the draft until the user exports or approves them.

## Preview examples

The design system can declare picker labels and groups. Keep the original prop values for preview and export. If the system supplies no groups, show the source options in a flat list.

A preview example supplies content for the real component. A design system can declare the component, exact prop values that match, and the example ID. The example provides children and an accessible label when needed. If several examples match, use the one that matches the most props. If equally specific examples tie, report the conflict in Issues and continue to the next preview source.

Canon resolves preview content automatically. Use a matching declared example first. If no example matches and a usage of the component is already open, reuse its content and props. Otherwise, generate the preview from the component's source and prop types. Use the component's defaults when they produce a usable preview. Do not search the repository for a usage.

For a generated starter, supply simple content that fits the component's contract. If the contract calls for an icon, use a compatible icon from the connected system's installed library when available. Otherwise, use a built-in preview glyph if the contract accepts it. Give icon-only controls an accessible label. A name such as `icon-sm` alone does not establish an icon requirement.

Label generated content “Generated example.” Keep it in the preview and out of copied patches. If Canon cannot render a usable preview, show the reason in Issues and leave source inspection available. Disable controls that require render verification for that component. Do not ask the user to write an example or choose preview content.

Canon declares its bindings in `src/design-system/visual-editor.json`. The Button binding maps four explicit size values to the `saveIcon` example. The example supplies a save icon and its accessible label. The Size picker groups are separate from this binding.

Resolve imported example IDs inside the connected preview renderer. The local demo uses the same binding shape. Loading imported examples and generating starters belong to the connected renderer phase.

Test a declared match with a usage already open, reuse of an open usage with no match, and automatic generation when no usage is open. Make sure generation uses component defaults when they suffice and supplies starter content when needed. Include overlapping example rules and a component that cannot render safely. Make sure Canon handles both without user input.

## Runtime pipeline

Build the units in `packages/runtime/src/visual/`. Read TypeScript source to determine what can be edited. Use the rendered page to make sure that each edit works and report visible values the extractor missed.

| Unit | Job |
| --- | --- |
| `extract` | Find source values and record their file, exact range, and context. |
| `tailwind-map`, `scales` | Map class syntax to properties and read token scales from the connected system. |
| `controls`, `patch` | Build controls and replace the selected source value while preserving other classes and prefixes. |
| `preview`, `render-check` | Load the edited module on the canvas and compare the render with the intended edit. |
| `copy` | Produce the parameters and the code diff from pending edits. |

Each `VisualSlot` has an ID, source path, range, variant, state, property, raw syntax, resolved value, and optional token reference. Track breakpoint and theme when present. The kind covers spacing, size, radius, elevation, color, type, or motion. The form distinguishes scale classes, arbitrary classes, inline styles, CSS, motion references, and motion literals. For a color with an opacity modifier, track both values and compose them into a single replacement for that class.

The Vite `load` hook serves the edited source through `<file>?visual`. The `/__lab/visual/edits` endpoint holds pending edits in memory. The lab interface loads the original modules. If the source no longer matches the recorded range, report an issue and skip that replacement. If the render differs from the intended edit, report the mismatch in Issues.

## Copy and scope

Copy parameters includes token changes and lists unlocked values only as proposed tokens. Copy code produces a diff for supported changes to the definition files. It excludes preview styles and proposed raw values. Leave unrelated source text intact.

This release copies changes. The external preview checkpoint supports compatible local checkouts. A later phase expands exact rendering to other connected repositories. Write-back comes after that, with separate approval for the tokens and the component patch. Canvas layout, per-component state switches, and zoom also come later.

Films continue to use fixed constants so each frame renders the same way on repeat. Keep `useDialKit` for tuning outside visual value controls.

## Acceptance checks

1. Create one Canon draft with `pnpm lab new`. Compose Canon Button, Canon Input, and a draft-local Card with Header, Content, and Footer.
2. Select nested layers and their source-defined states. Exercise Button variants, sizes, hover, active, and `scale-[0.96]`. Exercise Input's `md:text-sm`, focus-visible, disabled, and invalid states.
3. Change spacing, color, opacity, and motion. Check Card elevation and nested radius, where the inner radius equals the outer radius minus the inset.
4. Make sure that each edit renders on the canvas and that the lab interface retains its original appearance. Exercise reset, unlock, off-step opacity, and an unsupported value.
5. Apply Copy code to a clean source copy and run `pnpm lab grid <slug>`. Make sure that Copy code excludes proposed values and that Copy parameters lists them only as proposals.
