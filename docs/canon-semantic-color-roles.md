# Canon semantic color roles

This proposal covers Canon’s own interface. A connected design system supplies its own roles. Proposed names and splits need review before they change code.

APF-140 moved every role onto Peralta primitives. The role names below still hold, but the Light and Dark shades in these tables predate that change. Current values, generated from the token files, are in [TOKENS.md](../design-systems/canon/TOKENS.md#color-roles).

A role needs a specific interface job. Keep two roles that need to change independently, even when they share a shade. Include a text pairing for any surface that controls its own text color.

The examples show how Canon uses these roles today. The role descriptions guide other uses.

## Shade families

Choose a numbered shade such as `blue-700` or `neutral-700` for an exact color. Choose a named role such as `primary`, `muted`, or `highlight-background` for a color that follows the theme. The neutral roles share one numbered neutral palette.

| Shade families | Approved palette |
| --- | --- |
| `destructive` | Red |
| `success` | Green |
| `warning` | Orange (Peralta orange-2) |
| `decorative-yellow`, `decorative-purple`, `decorative-pink` | Yellow, purple (Peralta brand), and pink (Peralta magenta) |

Each family offers every shade defined in its palette. Surface, text, and outline roles keep their own names and theme values.

## Decoration

Use these defaults for visual emphasis and soft fills in graphics and illustrations. Choose a numbered decorative shade when the design calls for a specific hue.

| Role | Interface job | Light | Dark |
| --- | --- | --- | --- |
| `decorative-accent` | Visual emphasis in graphics and illustrations | purple-700 | purple-300 |
| `decorative-background` | Soft fill behind decorative content | purple-50 | purple-900 |

## Surfaces and text

| Current role | Interface job | Light | Dark | Proposal |
| --- | --- | --- | --- | --- |
| `canvas` | Work area surface, such as the specimen canvas | neutral-100 | neutral-950 | Keep |
| `background` | Base interface surface, such as the workbench shell | neutral-50 | neutral-950 | Keep |
| `foreground` | Default text and icons | neutral-900 | neutral-50 | Keep |
| `card` | Contained surface set apart from its surroundings | white | neutral-900 | Keep |
| `card-foreground` | Text and icons on contained surfaces | neutral-900 | neutral-50 | Keep |
| `popover` | Floating surface, such as an open dropdown menu | white | neutral-800 | Keep |
| `popover-foreground` | Text and icons on floating surfaces | neutral-900 | neutral-50 | Keep |
| `muted` | Subtle background fill | neutral-100 | neutral-900 | Keep |
| `muted-foreground` | Secondary text and icons | neutral-600 | neutral-400 | Keep |
| `muted-strong` | Muted background fill with more contrast than `muted` | neutral-200 | neutral-800 | Keep |

## Actions and focus

| Current role | Interface job | Light | Dark | Proposal |
| --- | --- | --- | --- | --- |
| `primary` | Main action fill, such as the main button in a dialog | blue-600 | blue-300 | Keep |
| `primary-foreground` | Text and icons on primary action fills | white | neutral-950 | Keep |
| `secondary` | Fill for a lower-priority action | neutral-100 | neutral-900 | Keep |
| `secondary-foreground` | Text and icons on secondary action fills | neutral-900 | neutral-50 | Keep |
| `accent` | General emphasis fill retained for existing drafts | neutral-100 | neutral-800 | Keep for compatibility |
| `accent-foreground` | Text and icons on accent fills | neutral-900 | neutral-50 | Keep for compatibility |
| `highlight-background` | Fill for the item you are on, such as a focused menu item | neutral-100 | neutral-700 | Keep |
| `highlight-foreground` | Text and icons on highlighted items | neutral-900 | neutral-50 | Keep |
| `pressed-background` | Fill while pressing an interactive surface | neutral-100 | neutral-800 | Keep |
| `border` | General outlines and dividers | neutral-900 at 9% opacity | white at 7.5% opacity | Keep |
| `input` | Field color retained for existing drafts | neutral-900 at 12% opacity | white at 11% opacity | Keep for compatibility |
| `input-border` | Resting outline for a field or outlined control | neutral-900 at 12% opacity | white at 11% opacity | Keep |
| `input-background` | Fill for a field where the theme or state calls for one | neutral-900 at 12% opacity | white at 11% opacity | Keep |
| `focus-ring` | Outline that marks keyboard focus | neutral-500 | neutral-500 | Keep |
| `ring` | Outline color retained for existing drafts | neutral-500 | neutral-500 | Keep for compatibility |

## Feedback

Use the pairs below for feedback on a soft background. For a solid `signal` fill, use `signal-foreground` as the text color.

| Current role | Interface job | Light | Dark | Proposal |
| --- | --- | --- | --- | --- |
| `destructive` | Destructive actions and error text | red-600 | red-500 | Keep |
| `success` | Successful outcome or positive status | green-800 | green-300 | Keep |
| `warning` | Marks a condition that needs attention, such as a warning badge | orange-800 | orange-300 | Keep |
| `signal` | Informational emphasis | blue-600 | blue-500 | Keep |
| `signal-foreground` | Text and icons on signal fills | neutral-50 | neutral-950 | Keep |

Badges use these soft backgrounds. Each fill uses an approved palette shade. Informational and destructive feedback use dedicated text shades for contrast on these fills.

| Background role | Paired text role | Light fill / text | Dark fill / text |
| --- | --- | --- | --- |
| `destructive-background` | `destructive-text` | red-50 / red-700 | red-950 / red-500 |
| `success-background` | `success` | green-50 / green-800 | green-950 / green-300 |
| `warning-background` | `warning` | orange-50 / orange-800 | orange-900 / orange-300 |
| `signal-background` | `signal-text` | blue-50 / blue-700 | blue-900 / blue-300 |

## Component roles

| Current role | Interface job | Light | Dark | Proposal |
| --- | --- | --- | --- | --- |
| `tooltip` | Surface for brief contextual help | neutral-900 | neutral-800 | Keep as component roles |
| `tooltip-foreground` | Text and icons on a contextual help surface | neutral-50 | neutral-50 | Keep as component roles |
| `slider-thumb-border` | Resting outline of the slider handle | neutral-500 | neutral-500 | Keep as a component role |
| `slider-thumb-halo` | Outer highlight when hovering or pressing the slider handle | neutral-500 | neutral-500 | Keep as a component role |
| `switch-track-off` | Track fill when a switch is off | neutral-900 at 12% opacity | white at 11% opacity | Keep as a component role |

## Review order

Review light and dark previews before applying any new shade.
