# Canon Foundation and Repository Indexing Implementation Plan

> **Roadmap plan:** Broader than v1. Do not execute until the MVP plan is complete and real usage justifies this expansion.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the local TypeScript foundation that connects GitHub or local repositories, discovers component systems, and produces incremental source manifests with complete dependency closure.

**Architecture:** An npm-workspace monorepo separates stable domain contracts in `packages/core` from Git and indexing behavior in `packages/repository`. A small `canon` CLI exercises the same APIs later consumed by the canvas runtime. All state is project-local JSON; credentials remain external.

**Tech Stack:** Node.js, TypeScript, npm workspaces, Zod, Vitest, `simple-git`, `fast-glob`, TypeScript compiler API.

**Spec:** `docs/superpowers/specs/2026-11-09-canon-repository-component-workflow-design.md`

## Global Constraints

- Canon stores no GitHub tokens, passwords, SSH keys, or repository credentials.
- Support GitHub URLs and local repository paths.
- Support multiple connections but run one indexing job at a time.
- The live implementation is authoritative when code conflicts with stories, tests, or docs.
- Use incremental commit checks and re-index changed files plus dependents.
- Persist repository identity, ownership, license, branch, commit, component roots, and sync status.

## Review Focus

- A repository path disappears after connection: preserve metadata and return a recoverable access issue.
- A GitHub URL requires credentials unavailable to the process: report external-auth failure without collecting secrets.
- A monorepo exports one component through multiple barrels: emit one canonical component record without losing aliases.
- A component has a cyclic local dependency: terminate traversal and report the cycle in its source manifest.
- Two connection requests arrive together: queue them and prove only one indexer runs at once.

---

### Task 1: Workspace and domain contracts

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `packages/core/package.json`
- Create: `packages/core/src/index.ts`
- Create: `packages/core/src/schemas.ts`
- Test: `packages/core/src/schemas.test.ts`

**Interfaces:**
- Produces: `RepositoryConnection`, `SourceManifest`, `ComponentRecord`, `IssueRecord`, and their Zod schemas.

- [ ] **Step 1: Write failing schema tests** asserting that connection metadata rejects credential fields, manifests require a source commit, and issue records require type, severity, target, and resolution metadata.
- [ ] **Step 2: Run `npm test --workspace @canon/core`** and verify failure because the schemas do not exist.
- [ ] **Step 3: Implement the workspace and exported schemas** in the listed files; use discriminated unions for local and GitHub connections.
- [ ] **Step 4: Run `npm test --workspace @canon/core`** and verify all schema tests pass.
- [ ] **Step 5: Commit** with `git commit -m "feat: add Canon domain contracts"`.

### Task 2: Project-local connection registry

**Files:**
- Create: `packages/repository/package.json`
- Create: `packages/repository/src/connection-registry.ts`
- Test: `packages/repository/src/connection-registry.test.ts`

**Interfaces:**
- Consumes: `RepositoryConnection` and schema from Task 1.
- Produces: `ConnectionRegistry.open(projectRoot)`, `.add(input)`, `.list()`, `.update(id, patch)`, `.remove(id)`.

- [ ] **Step 1: Write failing tests** for local and GitHub metadata persistence under `.canon/connections.json`, duplicate normalization, missing-path preservation, and credential-field rejection.
- [ ] **Step 2: Run the repository workspace test** and verify failure because `ConnectionRegistry` is missing.
- [ ] **Step 3: Implement atomic JSON writes and schema validation** without reading credential stores.
- [ ] **Step 4: Run the tests** and verify persistence and recovery cases pass.
- [ ] **Step 5: Commit** with `git commit -m "feat: add repository connection registry"`.

### Task 3: Git source adapters

**Files:**
- Create: `packages/repository/src/git-source.ts`
- Create: `packages/repository/src/local-git-source.ts`
- Create: `packages/repository/src/github-git-source.ts`
- Test: `packages/repository/src/git-source.test.ts`

**Interfaces:**
- Produces: `GitSource.inspect()`, `.fetch()`, `.changedFiles(from, to)`, `.readFileAtCommit(path, commit)`.

- [ ] **Step 1: Write failing fixture-repository tests** for branch/commit identity, dirty worktree detection, changed-file calculation, unavailable local paths, and authentication failures that contain no credential prompts.
- [ ] **Step 2: Run the focused tests** and verify failure because adapters are missing.
- [ ] **Step 3: Implement local and GitHub adapters** behind `GitSource`; GitHub cloning/fetching must use the host's existing Git configuration.
- [ ] **Step 4: Run focused tests** and verify every Review Focus access case passes.
- [ ] **Step 5: Commit** with `git commit -m "feat: add Git source adapters"`.

### Task 4: Component discovery and dependency closure

**Files:**
- Create: `packages/repository/src/discovery.ts`
- Create: `packages/repository/src/dependency-graph.ts`
- Create: `packages/repository/src/manifest-builder.ts`
- Test: `packages/repository/src/discovery.test.ts`
- Test: `packages/repository/src/dependency-graph.test.ts`
- Test fixtures: `packages/repository/test/fixtures/component-repos/`

**Interfaces:**
- Produces: `discoverRepository(source, options): Promise<DiscoveryResult>` and `buildSourceManifest(component, graph): SourceManifest`.

- [ ] **Step 1: Create failing fixture tests** covering barrel exports, aliases, stories/tests/docs, token files, assets, nested components, utilities, transitive dependencies, and a dependency cycle.
- [ ] **Step 2: Run focused tests** and verify expected failures.
- [ ] **Step 3: Implement root detection, TypeScript import/export analysis, canonical component identity, and cycle-safe dependency closure.**
- [ ] **Step 4: Implement manifest construction** with code-authoritative discrepancy issues.
- [ ] **Step 5: Run focused tests** and verify manifests include every dependency and discrepancy.
- [ ] **Step 6: Commit** with `git commit -m "feat: discover repository component contracts"`.

### Task 5: Sequential and incremental index coordinator

**Files:**
- Create: `packages/repository/src/index-coordinator.ts`
- Create: `packages/repository/src/index-store.ts`
- Test: `packages/repository/src/index-coordinator.test.ts`

**Interfaces:**
- Produces: `IndexCoordinator.enqueue(connectionId)`, `.checkAll()`, `.reindexChanged(connectionId)`, and persisted `.canon/index/*.json` manifests.

- [ ] **Step 1: Write failing tests** for single-job concurrency, cached unchanged commits, changed-file dependent invalidation, full re-index after root configuration change, and disappeared repositories.
- [ ] **Step 2: Run focused tests** and verify failures.
- [ ] **Step 3: Implement the queue and atomic index store** using the Git adapters and manifest builder.
- [ ] **Step 4: Run focused and workspace tests** and verify one-at-a-time execution plus incremental behavior.
- [ ] **Step 5: Commit** with `git commit -m "feat: add incremental repository indexing"`.

### Task 6: Repository CLI vertical slice

**Files:**
- Create: `packages/cli/package.json`
- Create: `packages/cli/src/index.ts`
- Test: `packages/cli/src/index.test.ts`

**Interfaces:**
- Produces: `canon repo add`, `canon repo list`, `canon repo index`, and `canon components list`.

- [ ] **Step 1: Write failing CLI tests** using a temporary project and fixture repository.
- [ ] **Step 2: Run CLI tests** and verify commands are unavailable.
- [ ] **Step 3: Implement commands** as thin adapters over the registry and coordinator; return structured JSON with `--json`.
- [ ] **Step 4: Run `npm test` and `npm run typecheck`** and verify the full foundation passes.
- [ ] **Step 5: Run a manual fixture smoke test** connecting a local repo and listing indexed components.
- [ ] **Step 6: Commit** with `git commit -m "feat: expose repository indexing CLI"`.
