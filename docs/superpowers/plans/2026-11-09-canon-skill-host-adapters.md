# Canon Skill and Host Adapters Implementation Plan

> **Roadmap plan:** Broader than v1. Do not execute until the MVP plan is complete and real usage justifies this expansion.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Package the completed local Canon toolset behind a project-local skill with explicit `$canon` entry in Codex and a portable host adapter contract for Claude.

**Architecture:** The skill contains concise enforcing instructions and routes deterministic work to the CLI/runtime built by the earlier plans. Host adapters start and stop the local runtime, open the canvas through host-native preview support, and preserve the same command contract without adding an AI backend.

**Tech Stack:** Codex project skills, Markdown, YAML skill metadata, TypeScript host launcher, Vitest, shell smoke tests.

**Spec:** `docs/superpowers/specs/2026-11-09-canon-repository-component-workflow-design.md`

## Global Constraints

- `$canon` is the explicit Codex v1 entry; clear natural-language requests may invoke the skill implicitly.
- No model, inference service, AI API, hosted database, deployment, or user-managed server.
- Host adapters manage the local runtime and preview lifecycle.
- The skill must enforce the design's authorization boundaries and stop conditions.
- A hosted review portal is deferred.

## Review Focus

- Runtime is already running when `$canon` starts: reuse it instead of launching a duplicate.
- Runtime startup fails or its port is occupied: surface a recoverable issue and avoid stale process metadata.
- User asks to integrate without a reviewed draft: route them back to draft creation and approval.
- User says “add a Mande component to Canon”: preserve Canon as destination and Mande as source.
- Natural-language invocation is ambiguous: ask one destination/source clarification rather than mutating either repository.

---

### Task 1: Host-neutral launcher contract

**Files:**
- Create: `packages/host/package.json`
- Create: `packages/host/src/launcher.ts`
- Create: `packages/host/src/host-adapter.ts`
- Test: `packages/host/src/launcher.test.ts`

**Interfaces:**
- Produces: `HostAdapter.openPreview(url)`, `HostAdapter.reportStatus(message)`, `startCanonSession(projectRoot, adapter)`, `stopCanonSession(sessionId)`.

- [ ] **Step 1: Write failing tests** for start, reuse, port collision, startup failure, preview opening, and clean stop.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement launcher state under `.canon/runtime.json`** with stale-process detection.
- [ ] **Step 4: Run tests** and verify no duplicate or orphan runtimes.
- [ ] **Step 5: Commit** with `git commit -m "feat: add Canon host launcher"`.

### Task 2: Project-local Canon skill

**Files:**
- Create: `.codex/skills/canon/SKILL.md`
- Create: `.codex/skills/canon/agents/openai.yaml`
- Create: `.codex/skills/canon/references/workflow.md`
- Create: `.codex/skills/canon/references/issue-policy.md`
- Create: `.codex/skills/canon/references/authorization.md`
- Test: `.codex/skills/canon/tests/scenarios.md`

**Interfaces:**
- Consumes: `canon` CLI/runtime commands from Plans 1–3.
- Produces: automatic routing plus explicit `$canon` workflow.

- [ ] **Step 1: Write realistic scenario expectations** for connect, import, override, keep/discard, integrate, alternate destination, PR confirmation, and Review update.
- [ ] **Step 2: Initialize the skill** with the bundled skill initializer and replace all scaffolding.
- [ ] **Step 3: Write concise SKILL.md routing and enforcement rules**; put detailed workflow, issue, and authorization guidance in the named references.
- [ ] **Step 4: Run `quick_validate.py .codex/skills/canon`** and verify the skill package passes.
- [ ] **Step 5: Exercise scenarios against the local CLI/runtime** and record observable results rather than wording checks.
- [ ] **Step 6: Commit** with `git commit -m "feat: add project-local Canon skill"`.

### Task 3: Codex adapter and `$canon` entry

**Files:**
- Create: `packages/host/src/codex-adapter.ts`
- Test: `packages/host/src/codex-adapter.test.ts`
- Modify: `.codex/skills/canon/SKILL.md`

**Interfaces:**
- Produces: `CodexHostAdapter` and documented `$canon` startup behavior.

- [ ] **Step 1: Write failing adapter tests** for preview opening, commentary status, local/cloud preview URL handling, and runtime shutdown.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement the Codex adapter** without custom chat-product slash commands.
- [ ] **Step 4: Run tests and a manual `$canon` smoke scenario** from connection through temporary draft close.
- [ ] **Step 5: Commit** with `git commit -m "feat: add Codex Canon adapter"`.

### Task 4: Claude portability adapter

**Files:**
- Create: `packages/host/src/claude-adapter.ts`
- Test: `packages/host/src/claude-adapter.test.ts`
- Create: `.claude/skills/canon/SKILL.md`

**Interfaces:**
- Produces: `ClaudeHostAdapter` using the same launcher/runtime contract and a host-native skill entry.

- [ ] **Step 1: Write failing contract tests** proving Claude and Codex adapters start the same runtime and expose the same workflow actions.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Implement the Claude adapter and thin skill entry** without duplicating core workflow policy.
- [ ] **Step 4: Run contract tests** and verify host parity.
- [ ] **Step 5: Commit** with `git commit -m "feat: add Claude Canon adapter"`.

### Task 5: End-to-end acceptance suite

**Files:**
- Create: `tests/e2e/canon-workflow.spec.ts`
- Create: `tests/fixtures/mande-like-system/`
- Create: `tests/fixtures/destination-system/`

**Interfaces:**
- Consumes: all prior plans.
- Produces: executable acceptance proof for the design spec.

- [ ] **Step 1: Write the end-to-end scenario** connecting a Mande-like source, indexing Checkbox, creating a temporary draft, adding a missing motion-token override, keeping the draft, preparing linked token/component branches, generating missing test harnesses, passing verification, requiring PR confirmation, detecting an upstream change, and creating a refresh draft.
- [ ] **Step 2: Add negative scenarios** for immediate unkept discard, unavailable source, contradictory state machine, alternate destination incompatibility, stale approval, and failed verification.
- [ ] **Step 3: Run the suite** and verify failures identify unimplemented integration seams.
- [ ] **Step 4: Fix only integration seams** without broadening the accepted scope.
- [ ] **Step 5: Run `npm test`, `npm run typecheck`, and the full E2E suite** and verify all pass.
- [ ] **Step 6: Validate both project skills** and confirm no hosted service is required.
- [ ] **Step 7: Commit** with `git commit -m "test: verify Canon workflow end to end"`.
