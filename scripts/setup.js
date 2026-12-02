/**
 * setup.js: makes sure the Python environment, its packages, the search indexes
 * and the web UI's packages are ready. Runs automatically before `npm run dev`.
 *
 * Safe to run again: each step is skipped when its result is already there.
 */
const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const VENV = path.join(ROOT, '.venv')
const IS_WIN = process.platform === 'win32'
const PYTHON_BIN = IS_WIN
  ? path.join(VENV, 'Scripts', 'python.exe')
  : path.join(VENV, 'bin', 'python')
const TRADITIONS = ['bible', 'dhammapada', 'gita', 'quran', 'tanakh']

function run(cmd, opts = {}) {
  console.log(`  > ${cmd}`)
  execSync(cmd, { stdio: 'inherit', cwd: ROOT, ...opts })
}

function findSystemPython() {
  for (const cmd of IS_WIN ? ['py -3', 'python'] : ['python3', 'python']) {
    try {
      execSync(`${cmd} --version`, { stdio: 'ignore' })
      return cmd
    } catch { /* try the next one */ }
  }
  throw new Error('Python 3.10 or newer is required but was not found on PATH.')
}

// 1. Python virtual environment
if (!fs.existsSync(PYTHON_BIN)) {
  console.log('\nCreating the Python virtual environment (.venv)...')
  run(`${findSystemPython()} -m venv .venv`)
}

// 2. Python packages
console.log('\nInstalling Python packages...')
run(`"${PYTHON_BIN}" -m pip install --disable-pip-version-check -q -r backend/requirements.txt`)

// 3. Search indexes (first run: downloads the model and embeds about 62,000 verses)
const missing = TRADITIONS.filter((t) =>
  !['verses.npy', 'meta.json'].every((f) => fs.existsSync(path.join(ROOT, 'backend', 'data', t, f))))
if (missing.length) {
  console.log(`\nBuilding the search index for: ${missing.join(', ')} (first run only, a few minutes)...`)
  run(`"${PYTHON_BIN}" -m backend.prepare`)
}

// 4. Web UI packages
if (!fs.existsSync(path.join(ROOT, 'frontend', 'node_modules'))) {
  console.log('\nInstalling the web UI packages...')
  run('npm install', { cwd: path.join(ROOT, 'frontend') })
}

console.log('\nSetup complete.\n')
