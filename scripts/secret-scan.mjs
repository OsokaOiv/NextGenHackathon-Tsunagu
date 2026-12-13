// Pre-push secret scan. Run via `npm run secret-scan`.
// Looks for Google API keys, Supabase service_role/secret keys, and generic
// private-key blocks in anything that could end up in the repo.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const PATTERNS = [
  { name: 'Google API key', re: /AIza[0-9A-Za-z_-]{30,}/ },
  // Real Supabase secret keys are long tokens; the bare word "service_role"
  // appears legitimately in docs, so only flag token-shaped values.
  { name: 'Supabase secret key', re: /sb_secret_[0-9A-Za-z_-]{20,}/ },
  // A service_role key is a JWT; flag a JWT that is assigned/embedded next to
  // the word service_role rather than the word itself.
  { name: 'Supabase service_role JWT', re: /service_role["'\s:=]+eyJ[A-Za-z0-9_-]{20,}/ },
  { name: 'Private key block', re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
]

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage'])
const EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.sql', '.md', '.html', '.css'])

let hits = 0

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      walk(full)
    } else if (EXTS.has(extname(entry))) {
      const text = readFileSync(full, 'utf8')
      for (const { name, re } of PATTERNS) {
        const m = text.match(re)
        if (m) {
          console.error(`LEAK? ${name} in ${full}: ${m[0].slice(0, 24)}…`)
          hits++
        }
      }
    }
  }
}

walk(process.cwd())
if (hits > 0) {
  console.error(`\n${hits} potential secret(s) found. Do NOT push.`)
  process.exit(1)
}
console.log('Clean: no secrets found.')