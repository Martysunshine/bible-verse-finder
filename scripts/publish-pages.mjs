// Build the browser version and commit it to the gh-pages branch (GitHub Pages
// "Deploy from a branch"). No CI is involved: this runs on your machine.
//
//   node scripts/publish-pages.mjs          build + commit to gh-pages locally, no push
//   node scripts/publish-pages.mjs --push   also push gh-pages to GitHub
//
// The gh-pages branch lives in a separate git worktree next to this repository
// (../bible-verse-finder-pages), so your working tree on main is never touched.
// Requires a clean working tree; run `npm run check:repo` first.

import { execFileSync, execSync } from 'node:child_process'
import { cpSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PAGES = path.resolve(ROOT, '..', 'bible-verse-finder-pages')
const push = process.argv.includes('--push')
const git = (args, cwd = ROOT) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
const run = (cmd, cwd = ROOT) => execSync(cmd, { cwd, stdio: 'inherit' })

if (git(['status', '--porcelain'])) {
  console.error('The working tree has uncommitted changes. Commit or stash them first.')
  process.exit(1)
}
const source = git(['rev-parse', '--short', 'HEAD'])

run('npm run build:pages')
run('node scripts/check-repo.mjs')

if (!existsSync(PAGES)) {
  const remoteHasPages = git(['ls-remote', '--heads', 'origin', 'gh-pages']) !== ''
  if (remoteHasPages) {
    git(['fetch', 'origin', 'gh-pages'])
    git(['worktree', 'add', '-B', 'gh-pages', PAGES, 'origin/gh-pages'])
  } else {
    git(['worktree', 'add', '--orphan', '-b', 'gh-pages', PAGES])
  }
} else if (git(['ls-remote', '--heads', 'origin', 'gh-pages']) !== '') {
  git(['pull', '--ff-only', 'origin', 'gh-pages'], PAGES)
}

for (const entry of readdirSync(PAGES)) {
  if (entry !== '.git') rmSync(path.join(PAGES, entry), { recursive: true, force: true })
}
cpSync(path.join(ROOT, 'frontend', 'dist'), PAGES, { recursive: true })
writeFileSync(path.join(PAGES, '.nojekyll'), '')
writeFileSync(path.join(PAGES, '.gitattributes'), '* -text\n')

git(['add', '-A'], PAGES)
if (!git(['status', '--porcelain'], PAGES)) {
  console.log('gh-pages already up to date.')
} else {
  git(['commit', '-q', '-m', `Publish the demo built from main@${source}`, '-m', 'Created by martin.matysek'], PAGES)
  console.log(`Committed to gh-pages in ${PAGES}`)
}
if (push) {
  git(['push', '-u', 'origin', 'gh-pages'], PAGES)
  console.log('Pushed. GitHub Pages updates within a minute or two.')
} else {
  console.log('Not pushed. Review it, then run: node scripts/publish-pages.mjs --push')
}
