// Diagnostic: which Supabase project is the live site actually using?
// Run: node scripts/check-live-supabase.mjs
const SITE = 'https://tsunagu-jet.vercel.app'

const html = await fetch(SITE + '/').then((r) => r.text())
const asset = html.match(/src="([^"]+\.js)"/)?.[1]
if (!asset) {
  console.error('No JS asset found on the live page')
  process.exit(1)
}
const js = await fetch(SITE + asset).then((r) => r.text())

const urls = [...new Set(js.match(/https:\/\/[a-z0-9]+\.supabase\.co/g) ?? [])]
const keys = [...new Set(js.match(/sb_publishable_[A-Za-z0-9_-]+/g) ?? [])]

console.log('Live bundle:', SITE + asset)
console.log('Supabase URL(s):', urls.length ? urls.join(', ') : '(none found)')
console.log(
  'Publishable key(s):',
  keys.length ? keys.map((k) => k.slice(0, 24) + '…').join(', ') : '(none found)',
)
console.log('Local .env.local URL: https://yguqnvnttznkfupzasbt.supabase.co')
if (urls.length && !urls.includes('https://yguqnvnttznkfupzasbt.supabase.co')) {
  console.log('\n⚠️  MISMATCH: the live site points at a different Supabase project!')
} else if (urls.length) {
  console.log('\n✓ Live site points at the same project as .env.local')
}