# Canon Repository Component Workflow

## Intent

Create both the Canon product capabilities and a project-local Codex skill that enforces a reliable workflow for bringing components from connected repositories into Canon as editable drafts, experimenting with them safely, and integrating approved work back into source control without losing design-system fidelity.

The repository remains the source of truth. Canon is the review and experimentation environment. It must never silently approximate a component, overwrite integrated work, persist repository credentials, or write preview-only values back to source.

## Goals

- Connect GitHub repositories and local repository paths to a Canon project.
- Discover and index components with their complete visual, behavioral, and technical context.
- Reconstruct selected components as temporary Canon drafts, with versioned persistence only when explicitly kept.
- Preserve exact design-system tokens and shared primitives in faithful drafts.
- Allow intentional experimentation through non-destructive preview configuration.
- Surface every active discrepancy through one collapsible Issues rail in the preview canvas.
- Integrate approved changes through controlled branches and separately confirmed pull requests.
- Detect upstream changes and offer reviewable refresh drafts.
- Provide the repository registry, indexing engine, draft lifecycle, preview canvas, Issues rail, integration controls, verification harness generation, and update detection required to execute the workflow rather than documenting it only.

## Non-goals

- Storing GitHub tokens, passwords, SSH keys, or other repository credentials.
- Updating source repositories while a component is still being explored in Canon.
- Automatically overwriting an integrated component when its source changes.
- Silently hardcoding, approximating, or substituting design-system values.
- Solving arbitrary cross-design-system translation without explicit token and primitive decisions.

## V1 Delivery Boundary

The complete document remains the long-term product direction. V1 is intentionally limited to proving one safe end-to-end path:

> Connect the Mande repository, discover Checkbox, create a faithful temporary draft, experiment with preview overrides, resolve active issues, and create an approved source-repository branch.

V1 includes:

- one active connected repository at a time, using either a local path or GitHub URL;
- component discovery and dependency collection sufficient for the selected component;
- temporary drafts, explicit `Keep draft`, and immediate deletion on unkept close;
- strict token enforcement and preview-only overrides;
- the collapsible left Issues rail;
- source-repository integration only;
- explicit approval before branch creation;
- read-only indexing, safe argument-array command execution, canonical path validation, and an isolated verification worktree;
- build, typecheck, existing repository tests, and basic accessibility verification when those commands already exist.

Deferred until evidence from v1 justifies them:

- multiple simultaneous repository connections and cross-repository destinations;
- generated verification harnesses;
- linked or stacked token and component pull requests;
- pull-request creation;
- SBOM generation and advanced supply-chain policy;
- container-grade execution sandboxing;
- Claude adapter parity;
- automatic state-machine inference beyond states evidenced by source, stories, or tests;
- automatic upstream checks on project opening and advanced incremental dependency indexing;
- hosted review and collaboration.

## Skill Scope and Triggering

The deliverable has two inseparable parts:

1. Canon product functionality implementing repository connections, indexing, draft management, preview and Issues UI, integration, verification, and update detection.
2. A project-local skill committed with Canon so every collaborator and agent invokes those capabilities through the same workflow and gates.

The skill applies when a request involves:

- connecting, removing, refreshing, or inspecting a component repository;
- importing or updating a repository component in Canon;
- creating or editing a component draft or preview configuration;
- integrating an approved component or token change into a repository;
- reviewing an upstream component discrepancy.

The skill must treat Canon as the destination and connected repositories as sources unless the user explicitly changes those roles.

### Host and invocation model

Canon is not a standalone AI product and does not ship its own model, inference service, prompt API, or AI backend. Claude or Codex supplies repository reasoning and code generation. Canon supplies the enforcing skill, deterministic local tools, schemas, preview canvas, Git workflow, and verification orchestration.

- In Codex, `$canon` is the explicit v1 entry point. Clear natural-language requests may also trigger the project skill implicitly.
- The first invocation starts the local Canon runtime and opens the canvas with repository connections, the component catalogue, kept drafts, active issues, and a connection action.
- Keep the core workflow and deterministic tools host-portable. Host-specific adapters may expose the appropriate skill or command entry in Claude and Codex.
- A custom `/canon` chat-product slash command is not required for v1.

### Runtime and hosting model

V1 is local-first and requires no user-managed hosting, deployment, public URL, hosting account, database, or separate server setup.

1. Claude or Codex starts a managed local Canon preview process.
2. The process serves the canvas on localhost, or through the host environment's managed preview mechanism when running in a cloud workspace.
3. Repository indexes, kept drafts, manifests, and preview configuration remain in project storage.
4. Temporary drafts are deleted immediately when their previews close.
5. The preview process stops when the Canon session ends; kept project data remains available for the next session.

A future hosted review portal may publish selected read-only component snapshots, collect reviewer annotations, and later import unresolved feedback into the local Issues rail. That portal, multi-user collaboration, remote persistence, hosted authentication, and comment-driven draft creation are explicitly deferred and must not expand v1.

### Canon interface foundation

Canon must use its own small, neutral workbench design system. It must not inherit Mande or any connected repository's visual language, because the application chrome must remain distinct from components being inspected and transformed.

The foundation uses accessible React primitives with Canon-owned CSS-variable tokens. It includes:

- foundations for neutral and semantic colors, typography, spacing, sizing, radius, borders, elevation, opacity, motion, and layering;
- accessible primitives for Button, IconButton, Input, Select, Switch, SegmentedControl, TokenPicker, Slider, Chip, Tooltip, Popover, Tabs, and Accordion;
- workbench patterns for AppShell, RepositorySidebar, ComponentCatalogue, PreviewCanvas, Dialkit, IssuesRail, StateGrid, DiffView, and ApprovalSummary.

The visual language should be neutral, compact, and technical: grayscale application chrome, one restrained accent, semantic colors reserved for issue meaning, minimal elevation, and restrained motion. Use Radix primitives where their behavior fits; style every surface with Canon tokens rather than connected-system tokens or arbitrary values.

Each foundation component must define its variants, states, accessibility behavior, token usage, and concise usage guidance before application composition. Component previews remain visually isolated so the connected component's native theme is not affected by Canon chrome.

## Domain Model

### Repository connection

Non-secret metadata describing a GitHub URL or local path, provider, repository identity, ownership, license, default branch, selected component roots, last indexed commit, and sync status. Authentication stays with the existing GitHub/Codex connection or local Git configuration.

### Source manifest

The indexed source contract for a component: repository, path, commit, exports, API, tokens, shared primitives, assets, direct and transitive dependencies, stories, tests, documentation, variants, states, transitions, edge cases, and accessibility behavior.

### Canon draft

A Canon-owned, editable reconstruction of a source component. New drafts are temporary by default. Canon may autosave temporary state only for crash recovery while its preview remains open. Closing an unkept preview immediately deletes the draft and its preview configuration. `Keep draft` converts it into persistent, versioned Canon storage. The live source implementation is authoritative; disagreements with stories, tests, or documentation become issues.

### Preview configuration

A non-destructive experimentation layer applied on top of a faithful draft. It may intentionally override source tokens or behavior for evaluation. Overrides are never canonical and never flow into a repository without an explicit resolution.

### Issue

An active concern associated with a component, state, token, dependency, repository connection, verification result, or upstream change. All issues share one top-level bucket and count. An issue retains its type and severity internally.

### Integration proposal

A reviewed set of repository changes derived from an approved draft. Design-system token changes and component changes are separate but linked proposals.

## End-to-End Workflow

### 1. Source management

1. Accept a GitHub repository URL or local repository path.
2. Use external GitHub/Codex or local Git authentication; never store credentials in Canon.
3. Record repository identity, ownership, license, branch, and commit.
4. Auto-detect likely component roots and allow the user to narrow or correct them.
5. Support multiple connected repositories, but run only one indexing job at a time.
6. Represent missing paths, expired access, missing branches, moved repositories, and insufficient permissions as recoverable issues without deleting drafts.

### 2. Discovery and indexing

1. On first connection, index component exports, stories, tests, token files, assets, utilities, and shared primitives.
2. Resolve direct and transitive component dependencies.
3. Treat the live implementation as authoritative. Record disagreements from stories, tests, and documentation as issues.
4. Cache the index. On project open, perform lightweight commit checks across all connections.
5. Re-index only changed files and affected dependents. Full re-indexing is explicit or follows configuration changes.

### 3. Draft construction

1. Pin the import request to a source commit.
2. Require enough source evidence to reconstruct code, API, tokens, dependencies, assets, states, behavior, accessibility, and edge cases. Missing required evidence blocks the draft from approval.
3. Preserve exact design-system token and shared-primitive references.
4. Extract and preview:
   - ordinary states such as default, hover, focus, pressed, selected, disabled, loading, success, warning, error, and empty where applicable;
   - transitions, events, guards, async outcomes, reset, and cancellation behavior;
   - compound states such as disabled plus loading or error plus focus;
   - content extremes including empty, long, localized, missing-asset, and large-value cases;
   - layout extremes including narrow and wide containers, wrapping, overflow, and responsive behavior;
   - keyboard, pointer, touch, invalid-input, repeated-action, and interrupted-flow cases;
   - focus order, announcements, contrast, reduced motion, and target sizing.
5. Treat undefined, unreachable, or contradictory states as blockers.
6. Autosave temporary drafts only for crash recovery while their previews remain open.
7. Delete an unkept draft and its preview configuration immediately when its preview closes.
8. Persist revisions, enable revision comparison, and retain the draft beyond the open preview only after the user explicitly chooses `Keep draft`.

### 4. Design-system enforcement

Faithful drafts and repository integration must strictly use approved system tokens or shared primitives for:

- color;
- typography and typefaces;
- radius;
- spacing;
- sizing;
- borders;
- elevation and shadows;
- opacity;
- motion;
- layering;
- layout, breakpoints, grids, and containers;
- iconography;
- component states;
- accessibility behavior.

When a relevant token or primitive is missing, Canon must report a design-system gap. It must not invent or approximate a canonical value.

Preview configuration may deliberately break these rules for experimentation. Every active override must be resolved before component integration by choosing one action:

1. revert to the original source token;
2. replace the override with an existing system token;
3. propose a new or updated system token.

New or updated tokens are explored in preview first. They become canonical only after repository approval.

### 5. Preview Issues rail

- Place the rail on the left side of the preview canvas, following the existing Dialkit behavioral pattern. Exact visual styling is not copied; it must use Canon's own design-system tokens and components.
- Keep it collapsible.
- Show a single collapsed indicator such as `Issues · 4`; do not split the count by type or severity.
- Use category filter chips inside the expanded rail. Chips appear only for categories with active issues.
- Include at least overrides, token gaps, source conflicts, validation failures, dependency issues, source updates, and information.
- Selecting an issue focuses its affected component, state, or token and shows source value, preview value, reason, integration impact, and resolution action.
- Only a blocker auto-expands the rail. Warnings, overrides, and informational notices update the indicator without interrupting review.
- If the user manually collapses the rail, keep the indicator visible and live.
- Remove resolved issues immediately; no issue history is required in the rail.

### 5a. Dialkit control derivation

Dialkit must derive its controls from source evidence rather than presenting a generic property panel.

The control inventory is:

> public component properties + token-bound visual properties + declared variants and states + safe preview-environment controls − internal implementation details − derived values − non-editable invariants

For each selected component, Dialkit must:

1. Inspect public types, defaults, unions, enums, required fields, slots, stories, tests, and documentation.
2. Trace token usage across color, typography, radius, spacing, sizing, borders, elevation, opacity, motion, layout, and iconography.
3. Extract evidenced variants, states, transitions, and responsive behavior.
4. Classify each editable value as a property tweak, structural change, or invariant.
5. Choose the narrowest suitable control:
   - boolean → switch;
   - small enum → segmented control;
   - large enum → select;
   - token reference → token picker;
   - token-scaled number → token picker with an optional preview override;
   - free numeric range → slider or number field;
   - text content → text input;
   - icon → approved icon picker;
   - component slot → component or slot picker;
   - variant or state → variant or state selector;
   - responsive value → breakpoint control;
   - motion → duration and easing token controls;
   - complex value → a purpose-built editor, otherwise no control.

Canonical controls must present system tokens before raw values. Custom values exist only as preview overrides and create issues. Internal IDs, refs, framework plumbing, and derived layout values remain hidden. Accessibility invariants cannot be casually disabled. Structural controls must be separated from ordinary property tweaks and activate migration plus expanded verification requirements.

When source evidence is ambiguous, Dialkit must create an issue instead of guessing. Omit empty sections rather than showing placeholders.

The Advanced section contains advanced or structural controls and is expanded by default whenever it exists. If the selected component has no advanced controls, omit the section entirely.

### 6. Review and integration preparation

1. Drafts remain entirely inside Canon until approved. Do not create repository branches or modify files during exploration. Temporary drafts disappear immediately when closed unless explicitly kept.
2. Before integration, refresh repository state and detect dirty worktrees, file drift, branch collisions, export conflicts, incompatible dependency versions, and changed source commits.
3. Represent unresolved integration conflicts as blockers with explicit recovery actions.
4. If a preview needs a new or changed token, prepare two linked proposals:
   - a design-system token proposal;
   - a component proposal that depends on the token proposal.
5. The token proposal must be accepted before the component proposal can pass integration.

### 7. Repository integration

1. Default the integration destination to the component's source repository.
2. Show the destination explicitly in the integration summary before approval.
3. Allow the user to select a different connected destination repository or state that choice conversationally. A changed destination triggers fresh compatibility, dependency, token, and primitive checks.
4. Treat the explicit `Approve integration` action as the auditable authorization to create branches. Persist the approval event with draft revision, source commit, destination, and timestamp in the integration manifest.
5. After approval, create branches automatically.
6. Keep token and component work on separate linked branches. The token branch starts from the destination default branch. The component branch is stacked on the token branch while it depends on unmerged token work; after the token change merges, rebase or retarget the component branch onto the updated default branch.
7. Preserve repository paths, aliases, exports, utilities, installed dependency conventions, component APIs, and accessibility behavior.
8. Require a separate user confirmation before opening each pull request.
9. When a local repository has no pull-request-capable remote, support branch-only completion and add a notice that pull-request creation is unavailable until a remote is configured.
10. Never transmit credentials or broaden repository permissions.

### 8. Verification

Extraction records the source contract. Verification independently proves that the draft and repository changes conform to that contract.

Before a pull request may open, require:

- build success;
- typecheck success;
- repository tests;
- accessibility checks;
- visual and responsive comparison;
- variant and state coverage;
- state-machine transition and guard coverage;
- compound-state and edge-case coverage;
- exact token and primitive conformance;
- dependency and export resolution.

When the destination lacks visual, accessibility, state-machine, edge-case, or other required verification infrastructure, Canon must generate the smallest repository-native harness needed to run the required checks. Generated harness code is part of the integration proposal and must use existing repository tools and conventions where available. If Canon cannot produce a working harness without unresolved assumptions, that becomes a blocker.

Any failure returns to the Canon draft as an issue. Blockers prevent pull-request creation.

### 9. Upstream maintenance

1. Check connected repository commits when the project opens and on manual refresh.
2. When an integrated component differs from its source, add an issue with the old commit, new commit, and summarized API, token, state-machine, dependency, visual, and behavioral differences.
3. Offer `Review update`.
4. `Review update` creates a refresh draft containing the upstream diff while leaving the integrated component unchanged.
5. Apply the same review, token, integration, and verification gates to refresh drafts.
6. Never update integrated work automatically.

## Permission and Failure Boundaries

- Repository reads are allowed only through existing authenticated connections or local Git access.
- Draft creation and preview experimentation do not authorize repository writes.
- Branch creation occurs only after an explicit `Approve integration` action whose source, destination, revision, and commit are visible to the user and persisted in the integration manifest.
- Pull-request creation always requires a separate confirmation.
- A failed or interrupted operation must preserve existing drafts and record enough state to resume safely.
- The skill must stop when required evidence, access, token mapping, state definition, conflict resolution, or verification is incomplete.

## Acceptance Criteria

The Canon subsystem and its enforcing skill are complete when another Codex instance can use them to:

1. connect one or more GitHub or local repositories without storing credentials;
2. discover and index components and their dependency closure;
3. create a faithful temporary Canon draft from a selected component, delete it immediately when its unkept preview closes, and persist revisions only after `Keep draft`;
4. enforce all defined token and primitive categories outside preview configuration;
5. surface active issues in the specified left-hand rail behavior;
6. resolve preview overrides explicitly;
7. default integration to the source repository while allowing an explicit alternate destination;
8. prepare separate linked token and component branches;
9. generate missing repository-native verification harnesses and block pull-request creation until required verification passes;
10. detect upstream discrepancies and create a refresh draft through `Review update`;
11. recover safely from repository-access, indexing, draft, integration, and verification failures.

## Builder Discretion

The builder may choose:

- the exact on-disk manifest schema;
- cache and incremental-index implementation details;
- the draft revision storage mechanism;
- the precise command-detection strategy for builds, tests, typechecks, and accessibility checks;
- internal issue identifiers and ordering within a selected filter;
- the skill's supporting script and reference-file split, provided the workflow and gates remain enforceable and discoverable.
