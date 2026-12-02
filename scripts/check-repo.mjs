// Pre-push check: run `npm run check:repo` before pushing to GitHub.
//
// Fails when the commits about to be pushed would publish something that should not be
// public: dependency or generated folders, environment files, very large files, secrets,
// local machine paths, or a private e-mail address in the commit metadata.
// Also checks frontend/dist when it exists (the folder that goes to the gh-pages branch).

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const git = (...args) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const problems = []
const fail = (msg) => problems.push(msg)

const MAX_BYTES = 50 * 1024 * 1024
const FORBIDDEN_PATHS = [
  /(^|\/)node_modules\//, /(^|\/)__pycache__\//, /\.pyc$/, /(^|\/)\.venv\//, /(^|\/)\.env(\.(?!example$)[^/]*)?$/,
  /\.npy$/, /(^|\/)\.cybermat\//, /^\.github\//, /^backend\/data\//, /^frontend\/public\/data\//, /(^|\/)dist\//,
]
const SECRET_PATTERNS = [
  [/gh[pousr]_[A-Za-z0-9]{36,}/, 'GitHub token'],
  [/github_pat_[A-Za-z0-9_]{40,}/, 'GitHub token'],
  [/npm_[A-Za-z0-9]{36}/, 'npm token'],
  [/gsk_[A-Za-z0-9]{40,}/, 'Groq key'],
  [/sk-[A-Za-z0-9_-]{32,}/, 'API key'],
  [/hf_[A-Za-z0-9]{30,}/, 'Hugging Face token'],
  [/AKIA[0-9A-Z]{16}/, 'AWS key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/[A-Za-z]:[\\/]+Users[\\/]+[A-Za-z0-9._-]+/, 'local Windows user path'],
  [/\/(Users|home)\/[a-z][a-z0-9._-]+\//, 'local user path'],
]
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const ALLOWED_EMAIL = /(@users\.noreply\.github\.com|@example\.(com|org))$/

// 1. Files tracked on the current branch
const tracked = git('ls-files', '-z').split('\0').filter(Boolean)
for (const file of tracked) {
  if (FORBIDDEN_PATHS.some((rx) => rx.test(file))) fail(`tracked file should not be in git: ${file}`)
  const full = path.join(ROOT, file)
  if (!existsSync(full)) continue
  const size = statSync(full).size
  if (size > MAX_BYTES) fail(`file larger than 50 MB: ${file} (${(size / 1048576).toFixed(1)} MB)`)
  if (file.startsWith('texts/') || size > 5 * 1024 * 1024) continue
  const text = readFileSync(full, 'utf8')
  for (const [rx, what] of SECRET_PATTERNS) {
    if (rx.test(text)) fail(`${what} pattern in ${file}`)
  }
  for (const email of text.match(EMAIL) || []) {
    if (!ALLOWED_EMAIL.test(email)) fail(`e-mail address in ${file}: ${email}`)
  }
}

// 2. Commits that are not on GitHub yet
let range = ''
try { range = `${git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}')}..HEAD` } catch {
  try { git('rev-parse', '--verify', 'origin/main'); range = 'origin/main..HEAD' } catch { range = 'HEAD' }
}
const commits = git('rev-list', range).split('\n').filter(Boolean)
for (const sha of commits) {
  const [ae, ce, ...body] = git('show', '-s', '--format=%ae%n%ce%n%B', sha).split('\n')
  for (const email of [ae, ce]) {
    if (!ALLOWED_EMAIL.test(email)) fail(`commit ${sha.slice(0, 7)} uses a non-noreply e-mail: ${email}`)
  }
  const message = body.join('\n').trim()
  if (/^co-authored-by:|generated with \[?(claude|chatgpt|copilot|codex|cursor)|🤖/im.test(message)) {
    fail(`commit ${sha.slice(0, 7)} carries a tool attribution line`)
  }
  if (!message.endsWith('Created by martin.matysek')) fail(`commit ${sha.slice(0, 7)} does not end with the author line`)
  // Any blob added by these commits that is too large
  for (const line of git('diff-tree', '-r', '--root', '--no-commit-id', sha).split('\n').filter(Boolean)) {
    const [, , , blob, status] = line.split(/\s+/)
    if (status === 'D' || /^0+$/.test(blob)) continue
    const size = Number(git('cat-file', '-s', blob))
    if (size > MAX_BYTES) fail(`commit ${sha.slice(0, 7)} adds a blob larger than 50 MB`)
  }
}

// 3. The built site, if present
const dist = path.join(ROOT, 'frontend', 'dist')
if (existsSync(dist)) {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)])
  for (const file of walk(dist)) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/')
    const size = statSync(file).size
    if (size > MAX_BYTES) fail(`built file larger than 50 MB: ${rel}`)
    if (!/\.(js|html|css|json|txt|map)$/.test(file) || rel.includes('/data/')) continue
    const text = readFileSync(file, 'utf8')
    for (const [rx, what] of SECRET_PATTERNS.slice(0, 8)) {
      if (rx.test(text)) fail(`${what} pattern in ${rel}`)
    }
    if (/[A-Za-z]:[\\/]+Users[\\/]+/.test(text)) fail(`local Windows path in ${rel}`)
  }
}

console.log(`checked ${tracked.length} tracked files, ${commits.length} unpushed commit(s)${existsSync(dist) ? ' and frontend/dist' : ''}`)
if (problems.length) {
  console.error('\nNOT READY TO PUSH:\n' + problems.map((p) => '  - ' + p).join('\n'))
  process.exit(1)
}
console.log('OK: nothing private or oversized found.')
