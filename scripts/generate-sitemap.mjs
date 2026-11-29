import fs from 'node:fs'
import path from 'node:path'
import 'dotenv/config'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY not set')
  process.exit(1)
}

const PAGE_SIZE = 1000
const MAX_PAGES = 100
const CANONICAL_BASE = 'https://localore.vercel.app'

const TODAY = new Date().toISOString().split('T')[0]

function xmlEscape(value) {
  return String(value).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]
  ))
}

/**
 * Fetch every row from a Supabase table. PostgREST caps a single response at
 * 1,000 rows, so we page with limit/offset until a short page comes back.
 */
async function fetchAll(table, select, orderBy) {
  const rows = []
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const offset = page * PAGE_SIZE
    const params = new URLSearchParams({
      select,
      limit: String(PAGE_SIZE),
      offset: String(offset),
    })
    if (orderBy) params.set('order', orderBy)

    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`Failed to fetch ${table} (offset ${offset}): ${res.status} ${body}`)
    }

    const pageRows = await res.json()
    if (!Array.isArray(pageRows)) {
      throw new Error(`Unexpected response for ${table}: expected an array`)
    }
    rows.push(...pageRows)
    if (pageRows.length < PAGE_SIZE) return rows
  }
  throw new Error(`Too many pages fetching ${table} (exceeded ${MAX_PAGES * PAGE_SIZE} rows)`)
}

const STATIC_PAGES = [
  { path: '/',            changefreq: 'weekly',  priority: '1.0' },
  { path: '/library',     changefreq: 'daily',   priority: '0.9' },
  { path: '/map',         changefreq: 'weekly',  priority: '0.9' },
  { path: '/calendar',    changefreq: 'weekly',  priority: '0.6' },
  { path: '/leaderboard', changefreq: 'daily',   priority: '0.7' },
  { path: '/hub',         changefreq: 'daily',   priority: '0.7' },
  { path: '/market',      changefreq: 'hourly',  priority: '0.7' },
  { path: '/auction',     changefreq: 'hourly',  priority: '0.7' },
  { path: '/about',       changefreq: 'monthly', priority: '0.5' },
  { path: '/privacy',     changefreq: 'monthly', priority: '0.3' },
  { path: '/terms',       changefreq: 'monthly', priority: '0.3' },
  { path: '/contact',     changefreq: 'monthly', priority: '0.4' },
]

function makeUrl({ loc, changefreq, priority, lastmod = TODAY }) {
  return [
    '  <url>',
    `    <loc>${xmlEscape(loc)}</loc>`,
    `    <lastmod>${xmlEscape(lastmod)}</lastmod>`,
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    '  </url>',
  ].join('\n')
}

async function main() {
  const base = (process.env.PUBLIC_URL ?? CANONICAL_BASE).replace(/\/+$/, '')

  const staticItems = STATIC_PAGES.map((p) =>
    makeUrl({ loc: `${base}${p.path}`, changefreq: p.changefreq, priority: p.priority }),
  )

  const creatures = await fetchAll('creatures', 'slug,updated_at', 'slug.asc')
  const creatureItems = creatures
    .filter((c) => c.slug)
    .map((c) =>
      makeUrl({
        loc: `${base}/creatures/${encodeURIComponent(c.slug)}`,
        changefreq: 'monthly',
        priority: '0.8',
        lastmod: c.updated_at ? String(c.updated_at).split('T')[0] : TODAY,
      }),
    )

  const users = await fetchAll('users', 'username', 'username.asc')
  const profileItems = users
    .filter((u) => u.username)
    .map((u) =>
      makeUrl({
        loc: `${base}/profile/${encodeURIComponent(u.username)}`,
        changefreq: 'weekly',
        priority: '0.6',
      }),
    )

  const allItems = [...staticItems, ...creatureItems, ...profileItems]

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    allItems.join('\n'),
    '</urlset>',
    '',
  ].join('\n')

  const outDir = path.resolve('public')
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'), xml, 'utf8')

  console.log(
    `Wrote public/sitemap.xml with ${allItems.length} entries ` +
    `(${STATIC_PAGES.length} static, ${creatureItems.length} creatures, ${profileItems.length} profiles)`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
