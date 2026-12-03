# Extraction baseline

This benchmark uses nine fixed component architectures. Each case records and checks the expected layer, control, and source rule. It also records the actual mapping or structured gap reason.

The baseline passed 2 of 9 cases on 2026-12-03. Direct utility classes and inline style bindings passed. The other seven cases did not meet the full contract.

The shared repairs raise the result to 6 of 9 cases:

| Architecture | Baseline | After repair | Evidence |
| --- | --- | --- | --- |
| Direct utilities | Pass | Pass | Canon returns the exact range for the track. |
| Local wrapper | Fail | Pass | Canon follows one local helper and returns its surface range. |
| Forwarded props | Fail | Pass | Canon reports that dynamic class ownership is ambiguous. |
| Shared expression | Fail | Fail | Canon reports the shared class expression but cannot prove one editable owner. |
| Shared stylesheet | Fail | Fail | Canon finds declarations but cannot assign them to one component layer. |
| Repeated parts | Fail | Pass | Canon reports the repeated `data-slot` value and count. |
| Portal content | Fail | Pass | Canon returns the portal panel range without running the module. |
| Inherited external style | Fail | Fail | Canon finds the class but cannot prove its inherited declarations. |
| Inline style | Pass | Pass | Canon returns the property and token expression. |

The remaining gaps need safe source ownership for shared expressions or across files. Canon must not guess this relation from a class name alone.

Chat cannot repair these missed mappings yet. `APF-104` tracks the chat repair flow. A repair must add source evidence, rerun extraction, and keep the issue open if the mapping still fails.

Run `pnpm exec vitest run packages/runtime/src/extraction-benchmark.test.ts` to measure the current result.
