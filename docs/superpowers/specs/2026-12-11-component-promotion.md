# Component promotion after three uses in product code

[CAN-24](https://linear.app/peu-commun/issue/CAN-24/prompt-for-design-system-promotion-after-three-uses-in-product-code) tracks delivery. [CAN-25](https://linear.app/peu-commun/issue/CAN-25/prompt-after-three-uses-in-product-code), CAN-26 and CAN-27 cover the prompt, approval, and catalog refresh.

## Problem Statement

Canon lists components from an approved design system. It does not flag a component created outside that system when it appears multiple times in product code.

## Solution

When Canon finds the same component in three places in the connected product’s code, including within the same screen or file, prompt the owner to review it for inclusion in the connected design system. After the owner approves the addition and it merges into the design-system repository, show it in Canon’s Components catalog when Canon refreshes the connection or reconnects.

## User Stories

1. As the owner, I want a prompt at the third use in product code so that I can review the component while it is still easy to consolidate.
2. As the owner, I want links to the three uses so that I can decide whether one shared component serves all of them.
3. As the owner, I want to see the destination and proposed component before I approve it so that I control what enters the design system.
4. As the owner, I want the component to appear after merge so that I can find it through the same connection as the rest of the design system.

## Implementation Decisions

- Scan committed product source on connection and refresh. Read source without executing it. Use the explicitly connected product source if it lives in a different repository from the design system.
- Count each source location where product code uses the component. Three uses in one file or screen meet the threshold. One source location that renders multiple instances at runtime counts once. Exclude tests, stories, demos, and generated files. Count uses with a traceable component identity. Skip ambiguous matches.
- Show the candidate name, the evidence for each use, and the target design system. Prompt if the first scan already finds three or more uses. Keep one candidate per component and destination across refreshes.
- Show the proposed component and destination before approval. Use the existing integration approval flow for repository changes. Keep draft verdicts separate from promotion approval.
- Add the component to the destination’s approved component paths and export it using that repository’s conventions. Include a manifest change when discovery requires it. Use the existing catalog discovery on the refreshed, approved revision after merge.

## Testing Decisions

Use the connected repository and Components catalog as the main test entry points. Reuse committed repository fixtures and the existing browser flow for connecting a design system.

1. Start with two uses in the same file. Confirm there is no prompt.
2. Add a third use to the same file and refresh. Confirm that one prompt shows the three locations and the destination. Refresh again and confirm the prompt does not duplicate.
3. Confirm the candidate leaves the destination untouched before approval. Approve the proposal and confirm the unmerged component stays out of the connected catalog.
4. Merge the addition, then refresh or reconnect to the approved revision. Confirm the new component appears and can open as a connected draft.

## Out of Scope

Detecting lookalike code without a traceable identity, replacing the original product uses, and merging changes automatically.

## Further Notes

The catalog remains tied to the approved design-system revision.
