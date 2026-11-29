import fs from 'node:fs'
import path from 'node:path'
import 'dotenv/config'

/**
 * Post-build step: emit a static, crawler-readable HTML file for every creature
 * at dist/creatures/<slug>/index.html.
 *
 * The React app still mounts into #app for human visitors; crawlers that do not
 * execute JavaScript get the full entry, canonical tags, and JSON-LD instead of
 * an empty shell.
 */

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY not set')
  process.exit(1)
}

const CANONICAL_BASE = (process.env.PUBLIC_URL ?? 'https://localore.vercel.app').replace(/\/+$/, '')
const DEFAULT_IMAGE = `${CANONICAL_BASE}/og-image.jpg`
const PAGE_SIZE = 1000
const MAX_PAGES = 100
const DIST_DIR = path.resolve('dist')
const SHELL_PATH = path.join(DIST_DIR, 'index.html')
const OUT_DIR = path.join(DIST_DIR, 'creatures')

const CREATURE_FIELDS = [
  'slug', 'name', 'alternate_names', 'region', 'country', 'locality',
  'latitude', 'longitude', 'creature_type', 'description', 'origin_story',
  'abilities', 'survival_tips', 'image_url', 'verified', 'danger_rating',
  'source', 'created_at', 'updated_at',
].join(',')

function xmlEscape(value) {
  return String(value).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ))
}

function escapeAttr(value) {
  return xmlEscape(value)
}

function asText(value) {
  if (value == null) return ''
  if (Array.isArray(value)) return value.filter(Boolean).join('\n')
  return String(value).trim()
}

function humanize(value) {
  if (!value) return ''
  return String(value).replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

async function fetchAllCreatures() {
  const rows = []
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const offset = page * PAGE_SIZE
    const params = new URLSearchParams({
      select: CREATURE_FIELDS,
      limit: String(PAGE_SIZE),
      offset: String(offset),
      order: 'slug.asc',
    })
    const res = await fetch(`${SUPABASE_URL}/rest/v1/creatures?${params}`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`Failed to fetch creatures (offset ${offset}): ${res.status} ${body}`)
    }
    const pageRows = await res.json()
    if (!Array.isArray(pageRows)) {
      throw new Error('Unexpected creatures response: expected an array')
    }
    rows.push(...pageRows)
    if (pageRows.length < PAGE_SIZE) return rows
  }
  throw new Error(`Too many creature pages (exceeded ${MAX_PAGES * PAGE_SIZE} rows)`)
}

function validateSlug(slug) {
  if (typeof slug !== 'string') return null
  const value = slug.trim()
  if (!value || value === '.' || value === '..') return null
  // Reject path separators and control characters; allow Unicode (e.g. "jorōgumo").
  if (/[/\\\u0000-\u001f\u007f]/.test(value)) return null
  return value
}

function buildMetaDescription(creature) {
  const type = humanize(creature.creature_type) || 'Folklore creature'
  const place = creature.region || creature.country || 'the world'
  const detail = asText(creature.description).replace(/\s+/g, ' ').trim()
  let description = `${creature.name} — ${type} from ${place}.${detail ? ` ${detail}` : ''}`
  description = description.replace(/\s+/g, ' ').trim()
  return description.length > 155 ? `${description.slice(0, 152).trimEnd()}...` : description
}

function section(title, body) {
  const text = asText(body)
  if (!text) return ''
  return [
    '<section style="margin-top:32px;">',
    `<h2 style="font-family:Cinzel,Georgia,serif;font-size:20px;letter-spacing:.08em;text-transform:uppercase;color:#C8A84B;margin:0 0 10px;">${xmlEscape(title)}</h2>`,
    `<p style="margin:0;font-size:16px;line-height:1.8;color:#C9C2AC;white-space:pre-line;">${xmlEscape(text)}</p>`,
    '</section>',
  ].join('')
}

function buildArticle(creature) {
  const name = xmlEscape(creature.name)
  const type = humanize(creature.creature_type) || 'Folklore creature'
  const placeBits = [creature.locality, creature.region, creature.country].filter(Boolean)
  const place = placeBits.length ? placeBits.join(', ') : 'Unknown origin'
  const metaBits = [
    type,
    place,
    creature.danger_rating != null ? `Danger rating ${creature.danger_rating}` : '',
    creature.verified ? 'Verified entry' : 'Unverified entry',
    creature.source ? `Source: ${humanize(creature.source)}` : '',
  ].filter(Boolean)

  const alternate = Array.isArray(creature.alternate_names) && creature.alternate_names.length
    ? `<p style="margin:0 0 8px;font-size:15px;color:#9C957F;">Also known as: ${creature.alternate_names.map(xmlEscape).join(', ')}</p>`
    : ''

  const image = creature.image_url
    ? `<img src="${escapeAttr(creature.image_url)}" alt="${escapeAttr(creature.name)} — ${escapeAttr(type)}" style="display:block;width:100%;max-height:460px;object-fit:cover;border-radius:14px;border:1px solid rgba(200,168,75,.25);margin:24px 0;" />`
    : ''

  const coords = creature.latitude != null && creature.longitude != null
    ? `<p style="margin:8px 0 0;font-size:13px;color:#6F6A5B;">Coordinates: ${xmlEscape(creature.latitude)}, ${xmlEscape(creature.longitude)}</p>`
    : ''

  const filed = formatDate(creature.created_at)

  return [
    '<main style="min-height:100vh;background:#050507;color:#D4CDB8;font-family:Inter,system-ui,sans-serif;padding:48px 20px;">',
    '<article style="max-width:760px;margin:0 auto;">',
    '<nav style="font-size:12px;letter-spacing:.15em;text-transform:uppercase;color:#8B8570;margin-bottom:22px;">',
    `<a href="/" style="color:#C8A84B;text-decoration:none;">LocaLore</a> / <a href="/library" style="color:#C8A84B;text-decoration:none;">Library</a> / ${name}`,
    '</nav>',
    `<h1 style="font-family:Cinzel,Georgia,serif;font-size:40px;line-height:1.1;color:#C8A84B;margin:0 0 10px;">${name}</h1>`,
    `<p style="margin:0;font-size:14px;letter-spacing:.04em;color:#9C957F;">${metaBits.map(xmlEscape).join(' · ')}</p>`,
    alternate,
    image,
    section('Description', creature.description),
    section('Origin Story', creature.origin_story),
    section('Abilities & Powers', creature.abilities),
    section('How to Survive an Encounter', creature.survival_tips),
    coords,
    '<hr style="border:0;border-top:1px solid rgba(200,168,75,.2);margin:36px 0 20px;" />',
    `<p style="margin:0 0 14px;font-size:13px;color:#6F6A5B;">${filed ? `Filed in the LocaLore archive on ${xmlEscape(filed)}.` : 'Filed in the LocaLore archive.'}</p>`,
    '<p style="margin:0;font-size:14px;">',
    '<a href="/library" style="color:#C8A84B;">Browse the full bestiary</a> · ',
    '<a href="/map" style="color:#C8A84B;">Explore the interactive map</a>',
    '</p>',
    '</article>',
    '</main>',
  ].join('')
}

function buildJsonLd(creature, canonical, description) {
  const placeBits = [creature.locality, creature.region, creature.country].filter(Boolean)
  const article = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: creature.name,
    description,
    image: [creature.image_url || DEFAULT_IMAGE],
    datePublished: creature.created_at || undefined,
    dateModified: creature.updated_at || creature.created_at || undefined,
    author: { '@type': 'Organization', name: 'LocaLore' },
    publisher: {
      '@type': 'Organization',
      name: 'LocaLore',
      logo: { '@type': 'ImageObject', url: `${CANONICAL_BASE}/og-image.jpg` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    about: { '@type': 'Thing', name: humanize(creature.creature_type) || 'Folklore creature' },
    contentLocation: placeBits.length ? { '@type': 'Place', name: placeBits.join(', ') } : undefined,
    isAccessibleForFree: true,
    inLanguage: 'en',
  }

  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_BASE}/` },
      { '@type': 'ListItem', position: 2, name: 'Library', item: `${CANONICAL_BASE}/library` },
      { '@type': 'ListItem', position: 3, name: creature.name, item: canonical },
    ],
  }

  return JSON.stringify([article, breadcrumb]).replace(/</g, '\\u003c')
}

function replaceOnce(html, pattern, replacement, label) {
  if (!pattern.test(html)) {
    throw new Error(`Could not find ${label} in dist/index.html`)
  }
  return html.replace(pattern, replacement)
}

function renderCreaturePage(shell, creature, slug) {
  const canonical = `${CANONICAL_BASE}/creatures/${encodeURIComponent(slug)}`
  const title = `${creature.name} · LocaLore`
  const description = buildMetaDescription(creature)
  const image = creature.image_url || DEFAULT_IMAGE

  let html = shell

  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${xmlEscape(title)}</title>`, 'title')
  html = replaceOnce(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${escapeAttr(description)}" />`, 'meta description')
  html = replaceOnce(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${escapeAttr(canonical)}" />`, 'canonical link')

  html = replaceOnce(html, /<meta property="og:type"[^>]*>/, '<meta property="og:type" content="article" />', 'og:type')
  html = replaceOnce(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${escapeAttr(canonical)}" />`, 'og:url')
  html = replaceOnce(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${escapeAttr(title)}" />`, 'og:title')
  html = replaceOnce(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${escapeAttr(description)}" />`, 'og:description')
  html = replaceOnce(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${escapeAttr(image)}" />`, 'og:image')

  html = replaceOnce(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${escapeAttr(title)}" />`, 'twitter:title')
  html = replaceOnce(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${escapeAttr(description)}" />`, 'twitter:description')
  html = replaceOnce(html, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${escapeAttr(image)}" />`, 'twitter:image')

  const jsonLd = buildJsonLd(creature, canonical, description)
  html = replaceOnce(
    html,
    /<\/head>/,
    `  <script type="application/ld+json">${jsonLd}</script>\n  </head>`,
    '</head>',
  )

  html = replaceOnce(
    html,
    /<div id="app"><\/div>/,
    `<div id="app">${buildArticle(creature)}</div>`,
    'app mount point',
  )

  return html
}

async function main() {
  if (!fs.existsSync(SHELL_PATH)) {
    throw new Error(`Missing ${SHELL_PATH}. Run "vite build" before prerendering.`)
  }

  const shell = fs.readFileSync(SHELL_PATH, 'utf8')
  const creatures = await fetchAllCreatures()
  if (creatures.length === 0) {
    throw new Error('No creatures returned from Supabase; refusing to prerender an empty archive')
  }

  fs.mkdirSync(OUT_DIR, { recursive: true })

  const seen = new Set()
  const skipped = []
  let written = 0
  for (const creature of creatures) {
    const slug = validateSlug(creature.slug)
    if (!slug) {
      skipped.push(creature.slug ?? creature.name ?? '(unknown)')
      continue
    }
    if (seen.has(slug)) throw new Error(`Duplicate creature slug: ${slug}`)
    seen.add(slug)

    const html = renderCreaturePage(shell, creature, slug)
    const dir = path.join(OUT_DIR, slug)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8')
    written += 1

    if (written % 250 === 0) {
      console.log(`  prerendered ${written}/${creatures.length} creatures...`)
    }
  }

  if (skipped.length > 0) {
    console.warn(`Skipped ${skipped.length} creature(s) without a usable slug: ${JSON.stringify(skipped.slice(0, 10))}`)
  }

  console.log(`Prerendered ${written} creature pages into dist/creatures/<slug>/index.html`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
