import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ffmpegPath from 'ffmpeg-static'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

function parseArgs(argv) {
  const args = {
    input: 'media/landing-16x9.mp4',
    mobileInput: '',
    out: 'public/frames/landing-v1',
    desktopFps: 12,
    mobileFps: 10,
    desktopWidth: 1440,
    mobileWidth: 540,
    quality: 75,
    mobileQuality: 72,
    maxDesktopFrames: 120,
    maxMobileFrames: 80,
    help: false,
  }

  for (let i = 2; i < argv.length; i++) {
    const flag = argv[i]
    if (!flag.startsWith('--')) continue
    const name = flag.slice(2)
    if (name === 'help') {
      args.help = true
      continue
    }
    const value = argv[i + 1]
    if (value == null || value.startsWith('--')) {
      throw new Error(`Missing value for --${name}`)
    }
    i++
    switch (name) {
      case 'input': args.input = value; break
      case 'mobile-input': args.mobileInput = value; break
      case 'out': args.out = value; break
      case 'desktop-fps': args.desktopFps = Number(value); break
      case 'mobile-fps': args.mobileFps = Number(value); break
      case 'desktop-width': args.desktopWidth = Number(value); break
      case 'mobile-width': args.mobileWidth = Number(value); break
      case 'quality': args.quality = Number(value); break
      case 'mobile-quality': args.mobileQuality = Number(value); break
      case 'max-desktop-frames': args.maxDesktopFrames = Number(value); break
      case 'max-mobile-frames': args.maxMobileFrames = Number(value); break
      default: throw new Error(`Unknown option --${name}`)
    }
  }

  return args
}

function usage() {
  console.log(`
Usage: npm run frames -- [options]

Options:
  --input <path>               Desktop source video (default: media/landing-16x9.mp4)
  --mobile-input <path>        Portrait source video (default: center-crop the desktop video)
  --out <dir>                  Output directory inside public/ (default: public/frames/landing-v1)
  --desktop-fps <n>            Target desktop frame rate (default: 12)
  --mobile-fps <n>             Target mobile frame rate (default: 10)
  --desktop-width <px>         Desktop frame width (default: 1440)
  --mobile-width <px>          Mobile frame width (default: 540)
  --quality <0-100>            Desktop WebP quality (default: 75)
  --mobile-quality <0-100>     Mobile WebP quality (default: 72)
  --max-desktop-frames <n>     Cap desktop frames (default: 120)
  --max-mobile-frames <n>      Cap mobile frames (default: 80)
  --help                       Show this message
`)
}

function resolveInput(value) {
  const full = path.resolve(root, value)
  if (!fs.existsSync(full)) {
    throw new Error(
      `Source video not found: ${full}\n` +
      `Drop the videos into media/ as landing-16x9.mp4 and landing-9x16.mp4, ` +
      `or pass --input / --mobile-input.`,
    )
  }
  return full
}

function probe(input) {
  const res = spawnSync(ffmpegPath, ['-hide_banner', '-i', input], { encoding: 'utf8' })
  const text = `${res.stderr || ''}\n${res.stdout || ''}`
  const durationMatch = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
  const streamMatch = text.match(/Stream #\d+:\d+.*?Video:.*?(\d{2,5})x(\d{2,5})/s)

  const duration = durationMatch
    ? Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
    : 8
  const width = streamMatch ? Number(streamMatch[1]) : 1920
  const height = streamMatch ? Number(streamMatch[2]) : 1080

  return { duration, width, height }
}

function frameRate(desired, duration, maxFrames) {
  if (!Number.isFinite(duration) || duration <= 0) return desired
  return Math.max(6, Math.min(desired, maxFrames / duration))
}

function run(label, args) {
  console.log(`\n[${label}] ${path.basename(ffmpegPath)} ${args.join(' ')}`)
  const res = spawnSync(ffmpegPath, args, { stdio: 'inherit' })
  if (res.error) throw res.error
  if (res.status !== 0) throw new Error(`${label} failed with exit code ${res.status}`)
}

function countFrames(dir) {
  return fs.readdirSync(dir).filter((name) => /^\d{4}\.webp$/.test(name)).length
}

function dirSize(dir) {
  return fs.readdirSync(dir).reduce((sum, name) => sum + fs.statSync(path.join(dir, name)).size, 0)
}

function toFfmpegPath(value) {
  return value.replace(/\\/g, '/')
}

async function main() {
  const args = parseArgs(process.argv)
  if (args.help) {
    usage()
    return
  }

  if (!ffmpegPath) {
    throw new Error('ffmpeg-static did not provide a binary for this platform.')
  }

  const input = resolveInput(args.input)
  const mobileInput = args.mobileInput ? resolveInput(args.mobileInput) : input

  const publicDir = path.resolve(root, 'public')
  const outDir = path.resolve(root, args.out)
  if (outDir !== publicDir && !outDir.startsWith(publicDir + path.sep)) {
    throw new Error('--out must be inside public/ so the frames are served by Vite/Vercel.')
  }

  const publicBase = '/' + path.relative(publicDir, outDir).split(path.sep).join('/')
  const desktopDir = path.join(outDir, 'desktop')
  const mobileDir = path.join(outDir, 'mobile')

  const desktopInfo = probe(input)
  const mobileInfo = probe(mobileInput)

  const desktopFps = frameRate(args.desktopFps, desktopInfo.duration, args.maxDesktopFrames)
  const mobileFps = frameRate(args.mobileFps, mobileInfo.duration, args.maxMobileFrames)

  const desktopHeight = Math.round(args.desktopWidth * desktopInfo.height / desktopInfo.width)
  const mobileHeight = Math.round(args.mobileWidth * mobileInfo.height / mobileInfo.width)

  fs.rmSync(outDir, { recursive: true, force: true })
  fs.mkdirSync(desktopDir, { recursive: true })
  fs.mkdirSync(mobileDir, { recursive: true })

  run('desktop', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', input,
    '-vf', `fps=${desktopFps},scale=${args.desktopWidth}:-2:flags=lanczos`,
    '-c:v', 'libwebp', '-quality', String(args.quality), '-compression_level', '6', '-preset', 'picture',
    '-an',
    toFfmpegPath(path.join(desktopDir, '%04d.webp')),
  ])

  const mobileFilter = args.mobileInput
    ? `fps=${mobileFps},scale=${args.mobileWidth}:-2:flags=lanczos`
    : `fps=${mobileFps},crop=ih*9/16:ih:(iw-ih*9/16)/2:0,scale=${args.mobileWidth}:-2:flags=lanczos`

  run('mobile', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', mobileInput,
    '-vf', mobileFilter,
    '-c:v', 'libwebp', '-quality', String(args.mobileQuality), '-compression_level', '6', '-preset', 'picture',
    '-an',
    toFfmpegPath(path.join(mobileDir, '%04d.webp')),
  ])

  const posterWidth = Math.min(1920, desktopInfo.width)
  run('poster', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', input,
    '-frames:v', '1',
    '-vf', `scale=${posterWidth}:-2:flags=lanczos`,
    '-c:v', 'libwebp', '-quality', '82', '-preset', 'picture',
    toFfmpegPath(path.join(outDir, 'poster.webp')),
  ])

  const desktopCount = countFrames(desktopDir)
  const mobileCount = countFrames(mobileDir)
  if (desktopCount === 0 || mobileCount === 0) {
    throw new Error('No frames were generated. Check the ffmpeg output above.')
  }

  const manifest = {
    version: path.basename(outDir),
    generatedAt: new Date().toISOString(),
    poster: `${publicBase}/poster.webp`,
    desktop: {
      count: desktopCount,
      width: args.desktopWidth,
      height: desktopHeight,
      fps: Number(desktopFps.toFixed(2)),
      dir: `${publicBase}/desktop`,
      pad: 4,
      ext: 'webp',
    },
    mobile: {
      count: mobileCount,
      width: args.mobileWidth,
      height: mobileHeight,
      fps: Number(mobileFps.toFixed(2)),
      dir: `${publicBase}/mobile`,
      pad: 4,
      ext: 'webp',
    },
  }

  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
  )

  const totalBytes =
    dirSize(desktopDir) +
    dirSize(mobileDir) +
    fs.statSync(path.join(outDir, 'poster.webp')).size

  console.log('\nDone.')
  console.log(`  desktop : ${desktopCount} frames @ ${desktopFps.toFixed(2)}fps, ${args.desktopWidth}x${desktopHeight}`)
  console.log(`  mobile  : ${mobileCount} frames @ ${mobileFps.toFixed(2)}fps, ${args.mobileWidth}x${mobileHeight}`)
  console.log(`  payload : ${(totalBytes / 1024 / 1024).toFixed(2)} MB`)
  console.log(`  manifest: ${path.relative(root, path.join(outDir, 'manifest.json'))}`)
}

main().catch((err) => {
  console.error(`\nFrame build failed: ${err.message}`)
  process.exit(1)
})
