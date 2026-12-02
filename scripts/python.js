/**
 * python.js: run the project's virtual-environment Python with the given arguments,
 * so npm scripts work the same on Windows, macOS and Linux.
 *
 *   node scripts/python.js -m backend.prepare --web
 */
const { spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const PYTHON_BIN = process.platform === 'win32'
  ? path.join(ROOT, '.venv', 'Scripts', 'python.exe')
  : path.join(ROOT, '.venv', 'bin', 'python')

if (!fs.existsSync(PYTHON_BIN)) {
  console.error('The Python environment is missing. Run `npm run setup` first.')
  process.exit(1)
}
const result = spawnSync(PYTHON_BIN, process.argv.slice(2), { cwd: ROOT, stdio: 'inherit' })
process.exit(result.status ?? 1)
