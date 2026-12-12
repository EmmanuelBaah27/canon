import { execFileSync } from 'node:child_process'

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

try {
  const base = process.argv[2]
  if (!base) throw new Error('Usage: pnpm verify:workflow <base>')
  const sha = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}')
  const commits = git('rev-list', '--no-merges', sha + '..HEAD').split('\n').filter(Boolean)
  let missing = 0
  for (const commit of commits) {
    const message = git('show', '-s', '--format=%B', commit)
    if (/\b(?:CAN|APF)-[1-9][0-9]*\b/.test(message)) continue
    console.error(git('show', '-s', '--format=%h %s', commit) + ': add a Canon Linear issue reference (CAN-###).')
    missing++
  }
  if (missing) process.exitCode = 1
  else console.log('Workflow verification passed (' + commits.length + ' commits).')
} catch (error) {
  console.error('Workflow verification failed: ' + error.message)
  process.exitCode = 1
}
