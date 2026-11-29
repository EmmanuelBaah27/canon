# Canon Integration, Verification, and Sync Implementation Plan

> **Roadmap plan:** Broader than v1. Do not execute until the MVP plan is complete and real usage justifies this expansion.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn approved drafts into safe repository branches, generate missing verification harnesses, gate pull requests, and detect upstream component changes without automatic overwrites.

**Architecture:** `packages/integration` produces immutable integration manifests and delegates Git writes to repository adapters. Verification is command-driven and repository-native; a harness generator fills missing test infrastructure. Sync compares source commits and opens refresh drafts through the runtime.

**Tech Stack:** TypeScript, Node.js, Zod, Vitest, `simple-git`, host GitHub connector or `gh` when available, Playwright, axe-core.

**Spec:** `docs/superpowers/specs/2026-11-09-canon-repository-component-workflow-design.md`

## Global Constraints

- Source repository is the default destination; an explicit alternate destination triggers full compatibility checks.
- Branch creation requires recorded `Approve integration` authorization.
- Token and component changes use separate linked branches.
- Pull requests require a separate confirmation after all gates pass.
- Missing verification infrastructure is generated; unresolved harness assumptions are blockers.
- Upstream changes create issues and refresh drafts, never automatic updates.

## Review Focus

- Destination changes after approval: invalidate authorization and require a new approval.
- Source files change between approval and branch write: stop before mutation and return a drift blocker.
- Token PR is rejected or changed: keep the component branch blocked and recompute compatibility.
- Local repository has no remote: finish branch creation and report PR unavailability without failure.
- Generated verification harness conflicts with existing test conventions: report a blocker instead of installing a second framework silently.

---

### Task 1: Integration manifest and approval record

**Files:**
- Create: `packages/integration/package.json`
- Create: `packages/integration/src/integration-manifest.ts`
- Create: `packages/integration/src/approval.ts`
- Test: `packages/integration/src/approval.test.ts`

**Interfaces:**
- Produces: `createIntegrationManifest(draft, destination)`, `approveIntegration(manifest, actor)`, `assertApprovalCurrent(manifest, repoState)`.

- [ ] **Step 1: Write failing tests** for visible source/destination/revision/commit, timestamped approval, destination change invalidation, and source drift invalidation.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement immutable manifests and approval records.**
- [ ] **Step 4: Run tests** and verify stale approvals cannot authorize writes.
- [ ] **Step 5: Commit** with `git commit -m "feat: add integration approval manifests"`.

### Task 2: Destination compatibility and override resolution

**Files:**
- Create: `packages/integration/src/compatibility.ts`
- Create: `packages/integration/src/override-resolution.ts`
- Test: `packages/integration/src/compatibility.test.ts`

**Interfaces:**
- Produces: `checkDestinationCompatibility`, `planOverrideResolutions`, `createLinkedProposals`.

- [ ] **Step 1: Write failing tests** for source defaults, alternate destinations, missing tokens/primitives, dependency conflicts, revert, replace-with-existing-token, and token proposals.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement compatibility and linked proposal planning.**
- [ ] **Step 4: Run tests** and verify unresolved overrides remain blockers.
- [ ] **Step 5: Commit** with `git commit -m "feat: plan compatible component integration"`.

### Task 3: Linked branch writer

**Files:**
- Create: `packages/integration/src/branch-writer.ts`
- Test: `packages/integration/src/branch-writer.test.ts`

**Interfaces:**
- Produces: `writeTokenBranch`, `writeComponentBranch`, `rebaseComponentAfterTokenMerge`.

- [ ] **Step 1: Write failing fixture tests** for clean writes, dirty worktree, branch collision, file drift, stacked token/component branches, token merge rebasing, and local branch-only completion.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement preflight checks and exact-ID branch tracking** without destructive Git commands.
- [ ] **Step 4: Run tests** and verify no repository mutation occurs after a failed preflight.
- [ ] **Step 5: Commit** with `git commit -m "feat: write linked integration branches"`.

### Task 4: Verification harness detection and generation

**Files:**
- Create: `packages/integration/src/harness/detect.ts`
- Create: `packages/integration/src/harness/generate.ts`
- Create: `packages/integration/src/harness/templates.ts`
- Test: `packages/integration/src/harness/generate.test.ts`

**Interfaces:**
- Produces: `detectVerificationCapabilities(repo)`, `generateVerificationHarness(gaps, conventions)`.

- [ ] **Step 1: Write failing fixture tests** for repositories with full, partial, and absent visual/a11y/state/edge-case infrastructure plus conflicting test frameworks.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement convention detection and the smallest repository-native harness generation.**
- [ ] **Step 4: Run tests** and verify a conflicting framework produces a blocker rather than an install.
- [ ] **Step 5: Commit** with `git commit -m "feat: generate verification harnesses"`.

### Task 5: Verification orchestrator

**Files:**
- Create: `packages/integration/src/verification.ts`
- Test: `packages/integration/src/verification.test.ts`

**Interfaces:**
- Produces: `verifyIntegration(manifest): VerificationReport` covering build, types, tests, accessibility, visual/responsive, variants, state machines, edge cases, tokens, dependencies, and exports.

- [ ] **Step 1: Write failing tests** for every required gate, command timeout, missing command, flaky output, and issue conversion.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement ordered command execution and structured reports** using generated or existing harnesses.
- [ ] **Step 4: Run tests** and verify any failed gate blocks PR readiness.
- [ ] **Step 5: Commit** with `git commit -m "feat: gate integrations with verification"`.

### Task 6: Pull-request confirmation and publication

**Files:**
- Create: `packages/integration/src/pull-request.ts`
- Test: `packages/integration/src/pull-request.test.ts`

**Interfaces:**
- Produces: `preparePullRequest`, `confirmAndOpenPullRequest`.

- [ ] **Step 1: Write failing tests** for missing confirmation, failed verification, token/component dependency links, host GitHub connection, `gh` fallback, and no-remote local repositories.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement preparation separately from the confirmed external write.**
- [ ] **Step 4: Run tests** and verify no PR opens without the second confirmation.
- [ ] **Step 5: Commit** with `git commit -m "feat: add confirmed pull request publication"`.

### Task 7: Upstream discrepancy and Review update

**Files:**
- Create: `packages/integration/src/upstream-sync.ts`
- Test: `packages/integration/src/upstream-sync.test.ts`

**Interfaces:**
- Produces: `checkUpstream`, `summarizeDiscrepancy`, `reviewUpdate`.

- [ ] **Step 1: Write failing tests** for unchanged commits, API/token/state/dependency/visual/behavior diffs, project-open checks, manual checks, and refresh-draft creation without overwrite.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement discrepancy issues and `Review update` through the runtime draft APIs.**
- [ ] **Step 4: Run integration tests** and verify integrated files remain unchanged until a refresh draft passes the full workflow.
- [ ] **Step 5: Commit** with `git commit -m "feat: review upstream component updates"`.
