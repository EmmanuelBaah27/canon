import { lstat, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ApprovedDesignSystem, RepositoryConnection } from '@canon/core';
import { getRepositorySource, readGit } from './connect';
import { discoverPromotionCandidates, type PromotionProposal } from './discover';

export async function approvePromotion(connection: RepositoryConnection, approved: ApprovedDesignSystem, id: string, reviewed: PromotionProposal) {
  if (connection.kind !== 'local') throw new Error('Connect a local checkout to create a promotion branch.');
  const { root, commit } = await getRepositorySource(connection);
  const candidates = await discoverPromotionCandidates(connection, approved.manifest.components);
  const candidate = candidates.find((entry) => entry.id === id);
  if (approved.sourceCommit !== commit || !candidate?.proposal || JSON.stringify(candidate.proposal) !== JSON.stringify(reviewed)) {
    throw new Error('The proposal changed. Reconnect and review it again.');
  }
  const baseRef = `refs/heads/${connection.defaultBranch}`;
  const currentBase = async () => (await readGit(root, ['rev-parse', '--verify', `${baseRef}^{commit}`])).trim();
  if (await currentBase() !== commit) throw new Error('Reconnect from the current default branch before approving.');
  const branch = `codex/promote-${candidate.name.toLowerCase()}-${id.slice(0, 10)}`;
  const temp = await mkdtemp(join(tmpdir(), 'canon-promote-'));
  try {
    const index = join(temp, 'index');
    await readGit(root, ['read-tree', commit], 30_000, index);
    const { path, code, entry } = candidate.proposal;
    for (const [file, text, name] of [[path, code, 'component.tsx'], ...(entry ? [[entry.path, entry.code, 'entry']] : [])]) {
      const input = join(temp, name);
      await writeFile(input, text, { flag: 'wx', mode: 0o600 });
      const blob = (await readGit(root, ['hash-object', '-w', '--no-filters', '--', input])).trim();
      // Keep the entry file's committed mode; the new component is a regular file.
      const mode = file === path ? '100644' : (await readGit(root, ['ls-tree', commit, '--', file])).split(' ')[0];
      await readGit(root, ['update-index', '--add', '--cacheinfo', `${mode},${blob},${file}`], 30_000, index);
    }
    const tree = (await readGit(root, ['write-tree'], 30_000, index)).trim();
    const next = (await readGit(root, ['-c', 'commit.gpgSign=false', 'commit-tree', tree, '-p', commit, '-m', `Add ${candidate.name} to the design system`])).trim();
    if (await currentBase() !== commit) throw new Error('The default branch moved. Reconnect and review the proposal again.');
    try {
      await readGit(root, ['update-ref', `refs/heads/${branch}`, next, '0'.repeat(commit.length)]);
    } catch (error) {
      const existing = await readGit(root, ['log', '-1', '--format=%T %P', `refs/heads/${branch}`, '--']).catch(() => '');
      if (existing.trim() !== `${tree} ${commit}`) throw error;
    }
    return { branch };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export async function mergePromotion(connection: RepositoryConnection, approved: ApprovedDesignSystem, id: string) {
  if (connection.kind !== 'local') throw new Error('Connect a local checkout to merge the addition.');
  const { root, commit } = await getRepositorySource(connection);
  const candidates = await discoverPromotionCandidates(connection, approved.manifest.components);
  const candidate = candidates.find((entry) => entry.id === id);
  if (approved.sourceCommit !== commit || !candidate?.proposal) throw new Error('The proposal changed. Reconnect and review it again.');

  const { path, code, entry } = candidate.proposal;
  const target = `refs/heads/${connection.defaultBranch}`;
  const branch = `refs/heads/codex/promote-${candidate.name.toLowerCase()}-${id.slice(0, 10)}`;
  const next = (await readGit(root, ['rev-parse', '--verify', `${branch}^{commit}`])).trim();
  const lineage = (await readGit(root, ['rev-list', '--parents', '-n', '1', next])).trim();
  const changes = await readGit(root, ['diff-tree', '-r', '--no-commit-id', '--name-status', '-z', commit, next]);
  const expected = [`A\0${path}\0`, ...(entry ? [`M\0${entry.path}\0`] : [])].sort((a, b) => (a.slice(2) < b.slice(2) ? -1 : 1)).join('');
  if (lineage !== `${next} ${commit}` || changes !== expected ||
      !/^100644 blob /.test(await readGit(root, ['ls-tree', next, '--', path])) ||
      await readGit(root, ['show', `${next}:${path}`]) !== code ||
      (entry && await readGit(root, ['show', `${next}:${entry.path}`]) !== entry.code)) {
    throw new Error('The approval branch no longer matches the reviewed addition.');
  }
  for (const file of [path, ...(entry ? [entry.path] : [])]) {
    const filter = await readGit(root, ['check-attr', '-z', 'filter', '--', file]);
    if (filter !== `${file}\0filter\0unspecified\0` && filter !== `${file}\0filter\0unset\0`) {
      throw new Error('This checkout applies a Git filter to the proposed files. Merge the reviewed branch through your Git workflow.');
    }
  }
  if ((await readGit(root, ['symbolic-ref', '--quiet', 'HEAD'])).trim() !== target ||
      (await readGit(root, ['rev-parse', '--verify', 'HEAD^{commit}'])).trim() !== commit) {
    throw new Error(`Check out the approved revision on ${connection.defaultBranch} before merging.`);
  }
  if (await readGit(root, ['status', '--porcelain', '--untracked-files=all'])) {
    throw new Error('Save or commit your checkout changes before merging.');
  }
  // Status omits ignored files, and a merge would replace one at the destination.
  for (let part = path; part && part !== '.'; part = part.slice(0, Math.max(part.lastIndexOf('/'), 0))) {
    const entry = await lstat(join(root, part)).catch(() => undefined);
    if (entry && (part === path || !entry.isDirectory())) {
      throw new Error(`${part} already exists in your checkout. Move it, then merge again.`);
    }
  }
  await readGit(root, ['merge', '--ff-only', '--no-edit', '--no-autostash', '--no-overwrite-ignore', '--', next]);
  return next;
}
