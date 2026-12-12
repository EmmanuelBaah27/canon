import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ApprovedDesignSystem } from '@canon/core';
import { connectRepository } from './connect';
import { discoverPromotionCandidates } from './discover';
import { approvePromotion, mergePromotion } from './promote';

const fixture = fileURLToPath(new URL('../test/fixtures/mande-system', import.meta.url));
let sandbox: string;
let repository: string;
function git(...args: string[]): string {
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-C', repository, ...args], { encoding: 'utf8' }).trim();
}
beforeEach(async () => {
  sandbox = await mkdtemp(join(tmpdir(), 'canon-promote-test-'));
  repository = join(sandbox, 'mande-system');
  await cp(fixture, repository, { recursive: true });
  await mkdir(join(repository, 'app'), { recursive: true });
  await writeFile(join(repository, 'app/Screen.tsx'), 'function Note() { return <p>Hi</p> }\nexport function Screen() { return <><Note /><Note /><Note /></> }\n');
  await writeFile(join(repository, '.gitignore'), 'src/components/Note.tsx\n');
  git('init', '--initial-branch=main');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('add', '.');
  git('commit', '-m', 'fixture');
});
afterEach(async () => {
  await rm(sandbox, { recursive: true, force: true });
});

describe('promotion merge', () => {
  it('adds the component and its entry export in one reviewed merge', async () => {
    await writeFile(join(repository, '.gitignore'), '');
    git('commit', '-qam', 'no ignores');
    const connection = await connectRepository({ kind: 'local', path: repository });
    const approved = { sourceCommit: git('rev-parse', 'HEAD'), manifest: { components: ['src/components'] } } as unknown as ApprovedDesignSystem;
    const [candidate] = await discoverPromotionCandidates(connection, approved.manifest.components);
    await approvePromotion(connection, approved, candidate.id, candidate.proposal!);
    await mergePromotion(connection, approved, candidate.id);

    expect(await readFile(join(repository, 'src/components/Note.tsx'), 'utf8')).toBe(candidate.proposal!.code);
    expect(await readFile(join(repository, 'src/index.ts'), 'utf8')).toContain("export { Note } from './components/Note';");
  });

  it('refuses to overwrite an ignored local file at the destination', async () => {
    const connection = await connectRepository({ kind: 'local', path: repository });
    const approved = { sourceCommit: git('rev-parse', 'HEAD'), manifest: { components: ['src/components'] } } as unknown as ApprovedDesignSystem;
    const [candidate] = await discoverPromotionCandidates(connection, approved.manifest.components);
    expect(candidate?.proposal?.path).toBe('src/components/Note.tsx');
    await approvePromotion(connection, approved, candidate.id, candidate.proposal!);
    const local = join(repository, 'src/components/Note.tsx');
    await writeFile(local, 'local notes\n');

    await expect(mergePromotion(connection, approved, candidate.id)).rejects.toThrow(/already exists/);
    expect(await readFile(local, 'utf8')).toBe('local notes\n');
    expect(git('rev-parse', 'HEAD')).toBe(approved.sourceCommit);
  });
});
