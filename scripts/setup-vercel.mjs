// Push VITE_ env vars from .env.local to the linked Vercel project.
// Idempotent-ish: removes the var first so re-runs don't duplicate.
// Run via `npm run setup:vercel`. Values never appear in shell history.
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const WANTED = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']

const env = {}
for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
  if (m) env[m[1]] = m[2]
}

for (const name of WANTED) {
  const value = env[name]
  if (!value) {
    console.error(`Missing ${name} in .env.local — skipped`)
    continue
  }
  // Remove any existing definition so re-runs don't stack duplicates.
  spawnSync('vercel', ['env', 'rm', name, 'production', '--yes'], {
    stdio: 'ignore',
    shell: true,
  })
  const res = spawnSync('vercel', ['env', 'add', name, 'production'], {
    input: value,
    stdio: ['pipe', 'inherit', 'inherit'],
    shell: true,
  })
  console.log(res.status === 0 ? `set ${name}` : `FAILED to set ${name}`)
}
console.log('Done. Deploy with: vercel --prod')