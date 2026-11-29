# Canon Drafts and Preview Canvas Implementation Plan

> **Roadmap plan:** Broader than v1. Do not execute until the MVP plan is complete and real usage justifies this expansion.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the managed local runtime, temporary/kept draft lifecycle, strict token-aware preview model, and collapsible left Issues rail.

**Architecture:** `packages/runtime` owns local sessions, draft state, issues, and a localhost API. `apps/canvas` is a React/Vite client consuming that API. Temporary draft storage is session-scoped; only `Keep draft` writes persistent revisions under `.canon/drafts`.

**Tech Stack:** TypeScript, Node.js, Fastify, WebSocket, React, Vite, Zod, Vitest, Testing Library, Playwright, axe-core.

**Spec:** `docs/superpowers/specs/2026-11-09-canon-repository-component-workflow-design.md`

## Global Constraints

- Unkept drafts are deleted immediately when their preview closes.
- Preview overrides never mutate source manifests or repository files.
- Enforce design-system tokens for every category named by the spec outside preview configuration.
- One unified Issues count; category chips appear only for active categories.
- Only blockers auto-expand the left rail; resolved issues disappear immediately.
- The runtime is host-managed and local; no user deployment or AI backend.

## Review Focus

- Browser closes without a clean shutdown: temporary draft data must not reappear as a kept draft.
- A kept draft is reopened after its source index changed: preserve its revision and add a source discrepancy issue.
- An override uses a literal equal to an existing token: offer replacement with that token rather than treating it as canonical.
- A blocker appears after the user manually collapses the rail: auto-expand once for the new blocker without an expansion loop.
- A component has contradictory or unreachable states: show them as blockers and prevent approval.

---

### Task 1: Session and draft domain services

**Files:**
- Create: `packages/runtime/package.json`
- Create: `packages/runtime/src/session-store.ts`
- Create: `packages/runtime/src/draft-store.ts`
- Test: `packages/runtime/src/draft-store.test.ts`

**Interfaces:**
- Consumes: source manifests from Plan 1.
- Produces: `DraftStore.createTemporary`, `.recoverOpenSession`, `.keep`, `.saveRevision`, `.closePreview`, `.compareRevisions`.

- [ ] **Step 1: Write failing lifecycle tests** for temporary creation, crash recovery, immediate close deletion, explicit keep, revision history, and comparison.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement session-scoped and persistent stores** with atomic writes and explicit kept status.
- [ ] **Step 4: Run tests** and verify no close path retains an unkept draft.
- [ ] **Step 5: Commit** with `git commit -m "feat: add Canon draft lifecycle"`.

### Task 2: Component contract and state-machine model

**Files:**
- Create: `packages/runtime/src/component-contract.ts`
- Create: `packages/runtime/src/state-machine.ts`
- Create: `packages/runtime/src/edge-cases.ts`
- Test: `packages/runtime/src/state-machine.test.ts`

**Interfaces:**
- Produces: `deriveComponentContract(manifest)`, `validateStateMachine(machine)`, `deriveEdgeCaseMatrix(contract)`.

- [ ] **Step 1: Write failing tests** for events, guards, async outcomes, cancellation, compound states, unreachable states, contradictions, long/empty/localized content, responsive extremes, and input modalities.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement derivation and validation** with unresolved state evidence represented as blocker issues.
- [ ] **Step 4: Run focused tests** and verify every Review Focus state case passes.
- [ ] **Step 5: Commit** with `git commit -m "feat: model component states and edge cases"`.

### Task 3: Token enforcement and preview overrides

**Files:**
- Create: `packages/runtime/src/token-policy.ts`
- Create: `packages/runtime/src/preview-config.ts`
- Test: `packages/runtime/src/token-policy.test.ts`

**Interfaces:**
- Produces: `auditTokenUsage(contract, tokenIndex)`, `applyPreviewOverride(draft, override)`, `resolveOverride(id, action)`.

- [ ] **Step 1: Write failing tests** for all required token categories, hardcoded values, missing motion tokens, intentional preview literals, replacement with an existing token, revert, and token proposal.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement strict audits and non-destructive overrides**; never mutate the source manifest.
- [ ] **Step 4: Run tests** and verify unresolved overrides prevent integration readiness.
- [ ] **Step 5: Commit** with `git commit -m "feat: enforce design system tokens in drafts"`.

### Task 4: Unified issue service

**Files:**
- Create: `packages/runtime/src/issues.ts`
- Test: `packages/runtime/src/issues.test.ts`

**Interfaces:**
- Produces: `IssueService.add`, `.resolve`, `.list`, `.count`, `.filters`, `.subscribe`.

- [ ] **Step 1: Write failing tests** for unified counts, dynamic category filters, immediate removal on resolution, severity-independent counting, and blocker-only auto-expand events.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement issue storage and subscription events.**
- [ ] **Step 4: Run tests** and verify rail semantics exactly match the spec.
- [ ] **Step 5: Commit** with `git commit -m "feat: add unified Canon issue service"`.

### Task 5: Managed local runtime API

**Files:**
- Create: `packages/runtime/src/server.ts`
- Create: `packages/runtime/src/routes.ts`
- Create: `packages/runtime/src/events.ts`
- Test: `packages/runtime/src/server.test.ts`

**Interfaces:**
- Produces: `startCanonRuntime({projectRoot, port?})`, REST endpoints for connections/components/drafts/issues, and WebSocket issue/draft events.

- [ ] **Step 1: Write failing API tests** for start/stop, local-only binding, draft close deletion, keep, override resolution, and blocker events.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement the local server and typed routes** over prior services.
- [ ] **Step 4: Run API tests** and verify the runtime leaves no process after stop.
- [ ] **Step 5: Commit** with `git commit -m "feat: add managed Canon runtime"`.

### Task 6: Canvas shell and left Issues rail

**Files:**
- Create: `apps/canvas/package.json`
- Create: `apps/canvas/src/App.tsx`
- Create: `apps/canvas/src/components/IssuesRail.tsx`
- Create: `apps/canvas/src/components/PreviewCanvas.tsx`
- Create: `apps/canvas/src/components/DraftToolbar.tsx`
- Test: `apps/canvas/src/components/IssuesRail.test.tsx`
- E2E: `apps/canvas/e2e/draft-review.spec.ts`

**Interfaces:**
- Consumes: runtime REST/WebSocket API.
- Produces: repository catalogue, preview states, `Keep draft`, left collapsible Issues rail, filters, focus-on-issue, and close behavior.

- [ ] **Step 1: Write failing component tests** for collapsed count, active-category chips, blocker-only expansion, manual collapse, focus target, and resolved removal.
- [ ] **Step 2: Write failing E2E tests** for importing a fixture component, creating an override, keeping one draft, and immediately discarding another on close.
- [ ] **Step 3: Run tests** and verify failures.
- [ ] **Step 4: Implement the canvas using Canon tokens and components**; the Dialkit reference governs placement/behavior, not copied visual styling.
- [ ] **Step 5: Run unit, accessibility, and E2E tests** and verify the full draft-review flow passes.
- [ ] **Step 6: Commit** with `git commit -m "feat: add Canon preview canvas"`.
