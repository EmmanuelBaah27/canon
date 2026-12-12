# Canon Design System

This is the binding interface system for Canon. `canon.design-system.json` identifies its sources; `TASTE.md` records approved preferences for Canon’s own interface; `GRID.md` defines measurable layout rules. Agents must read all four before changing product UI.

## Namespace boundary

The tokens and components here govern Canon chrome: the gallery, specimen shell, canvas, navigation, repository setup, issue review, dialogs, and controls. They never style a connected component preview. Connected repository tokens and rules govern only that isolated preview and never style Canon chrome.

## Tokens

Tokens live in `design-systems/canon/tokens/` in the [W3C Design Tokens format](https://www.designtokens.org/) (2025.10). Each token holds its value, its theme values, and its documentation: a `$description`, plus Canon data such as `status` under `$extensions["dev.canon"]`. `canon.resolver.json` layers the dark theme over the light foundation.

`pnpm lab tokens` generates `src/index.css` (from those files and `index.template.css`) and [`TOKENS.md`](design-systems/canon/TOKENS.md), so a value and its documentation change together. Never edit `src/index.css` by hand. `pnpm verify:design` (run by `pnpm build` and CI) fails when a token is invalid, undocumented, or out of step with the generated files. Use semantic Tailwind names backed by the generated `@theme` variables rather than literal CSS values.

| Category | Contract |
| --- | --- |
| Color | Semantic surface, content, action, feedback, border, and focus tokens in both themes |
| Typography | Inter for interface text. Canon base text is 14 px (`text-sm`). Use `font-medium` for medium weight. JetBrains Mono is for code and measured data. |
| Spacing and size | The 8px grid and 4px in-control half-step from `GRID.md`; named control, dialog, picker, and issue-rail geometry |
| Radius | Radius primitives (`radius-sm` to `radius-4xl`) with semantic roles on top: `shape-control`, `shape-field`, `shape-surface`, `shape-overlay`. Pick by job; nested radius follows outer minus inset |
| Elevation | `hairline`, `raised`, `raised-hover`, `floating`, `window`, and `inset` |
| Motion | Named product durations and easings; product motion remains under 300ms and respects reduced motion |
| Layer | Named stacking roles; component-local stacking may use the documented Tailwind scale |
| Icons | Central Icons, using 20 px by default, with the 1.5 px stroke preset and inherited color. Workbench icon buttons are 32 px square |

Hardcoded visual values require a design-system issue and owner approval. Structural CSS values and computed runtime geometry are allowed when they do not encode a visual decision. Unknown behavioral values create non-blocking notices when no system rule exists.

Before writing Canon interface code, find the shared components in `src/components/ui`. Match each visual choice to an existing token in [`TOKENS.md`](design-systems/canon/TOKENS.md). If a token or shared component is missing, get owner approval for a design-system change before writing that part of the UI.

Run `pnpm verify:design` after each interface edit. `pnpm build` runs the design check before TypeScript and Vite. It includes local edits and branch changes since the common commit with `origin/main`. If that commit is unavailable, it checks local edits against `HEAD`.

The design check runs on changed Canon interface code. The check covers static Tailwind classes, literal inline styles, CSS declarations, and raw `button` or `input` elements outside their shared components. It does not inspect connected source or resolve every dynamic value. Run the grid check and review the real preview too.

If the owner approves an exception, record the verifier's exact fingerprint and the approval reference in `scripts/design-policy.json`. GitHub Actions reads exceptions from the base commit, so the change under review cannot approve its own exception. The hosted check is `Design System Compliance`.

## Components

All reusable product controls live in `src/components/ui`. Use an existing component before introducing another implementation.

| Component | Variants and sizes | Required states and accessibility |
| --- | --- | --- |
| Badge | informative, success, destructive, warning, neutral (default) | focus and invalid when interactive; semantic text remains visible |
| Button | default, outline, secondary, ghost, destructive, link; xs, sm, default, lg and icon sizes | hover, active, focus, disabled, invalid; native button or Slot semantics |
| Dropdown menu | item, checkbox, radio, sub-menu and destructive item | roving keyboard focus, checked state, disabled state, Escape dismissal |
| Dialog | modal content with overlay, title, description and close control | focus trap, labelled title, Escape dismissal, focus return |
| Icon button | ghost or outline; default (32 px), sm, xs, lg; muted or foreground icon | `label` is required and names the button; tooltip repeats the label with an optional shortcut (`Kbd`); `tooltip={false}` when a menu or visible text already explains it |
| Inline message | default, muted, error, success; default (14 px, page) and sm (12 px, dialogs, cards, previews) | errors announce as alerts and show a circle-info icon by default; other tones announce as status; error text uses `destructive-text` |
| Input | native input types | placeholder, focus, disabled, invalid; always receives an accessible label at use site |
| Kbd | key and key group | supplementary text only; never the sole control label |
| Select menu | outline or ghost trigger; sm or default; optional prefix, leading node (swatch), description and trailing meta per item | one choice from a short list; current value shown in the trigger and checked on the right in the menu; radio semantics and roving keyboard focus |
| Separator | horizontal and vertical | decorative by default; semantic separator when requested |
| Slider | horizontal and vertical, single or multiple thumb | keyboard adjustment, focus, disabled, accessible name at use site |
| Switch | small and default | checked, unchecked, focus, disabled, invalid; accessible name at use site |
| Toggle | default, outline, segmented; sm, default, lg | pressed, hover, focus, disabled, invalid |
| Tabs | underline; list, trigger and content | selected text and 2 px underline on a 1 px divider; rounded hover container; focus ring on the label; arrow-key navigation; list needs an accessible name |
| Toggle group | single or multiple selection, horizontal or vertical | group label, pressed state and keyboard navigation |
| Tooltip | delayed or immediate | supplements a named trigger; never contains required interactive content |

## Contribution contract

1. Extend an existing component when the interaction and semantics match.
2. Add a shadcn/Radix primitive directly to `src/components/ui` when a genuinely new semantic control is required.
3. Consume tokens through the generated `src/index.css`, and add new ones in `design-systems/canon/tokens/` with a `$description`; do not create feature-local palettes, spacing scales, radii, shadows, or motion constants.
4. Define variants, sizes, default/hover/active/focus/disabled/error states, keyboard behavior, and screen-reader naming.
5. Test the real component and inspect light and dark themes.
6. Record API contracts here and measurable layout rules in `GRID.md`. If the owner approves a Canon interface preference, record it in `TASTE.md`.

Owner-approved draft deviations do not alter this system. Adding or changing a token or component is a separate design-system change with its own review.
