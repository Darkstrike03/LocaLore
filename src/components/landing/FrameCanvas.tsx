import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

export interface FrameSet {
  count: number
  width: number
  height: number
  fps: number
  dir: string
  pad: number
  ext: string
}

export interface FrameManifest {
  version: string
  generatedAt: string
  poster: string
  desktop: FrameSet
  mobile: FrameSet
}

interface FrameCanvasProps {
  trackRef: RefObject<HTMLDivElement | null>
  manifestUrl?: string
  posterFallback?: string
  onReady?: () => void
  onLoadProgress?: (progress: number) => void
  onScrollProgress?: (progress: number) => void
}

interface FrameState {
  manifest: FrameManifest | null
  set: FrameSet | null
  setKey: '' | 'desktop' | 'mobile'
  blobs: (Blob | null)[]
  bitmaps: Map<number, ImageBitmap>
  pending: Map<number, Promise<void>>
  poster: CanvasImageSource | null
  ready: boolean
  staticMode: boolean
  generation: number
  display: number
  lastIndex: number
}

const BG = '#050507'
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

function isPortrait() {
  return window.matchMedia('(orientation: portrait) and (max-width: 900px)').matches
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function prefersSaveData() {
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean }
  }).connection
  return connection?.saveData === true
}

function frameUrl(set: FrameSet, index: number) {
  return `${set.dir}/${String(index + 1).padStart(set.pad, '0')}.${set.ext}`
}

function sourceSize(image: CanvasImageSource) {
  if (image instanceof HTMLImageElement) {
    return { width: image.naturalWidth, height: image.naturalHeight }
  }
  if (image instanceof ImageBitmap) {
    return { width: image.width, height: image.height }
  }
  if (image instanceof HTMLVideoElement) {
    return { width: image.videoWidth, height: image.videoHeight }
  }
  return { width: 1, height: 1 }
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  width: number,
  height: number,
) {
  const size = sourceSize(image)
  if (!size.width || !size.height) return

  const scale = Math.max(width / size.width, height / size.height)
  const drawWidth = size.width * scale
  const drawHeight = size.height * scale

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(
    image,
    (width - drawWidth) / 2,
    (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  )
}

export default function FrameCanvas({
  trackRef,
  manifestUrl = '/frames/landing-v1/manifest.json',
  posterFallback = '/frames/landing-v1/poster.webp',
  onReady,
  onLoadProgress,
  onScrollProgress,
}: FrameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const onReadyRef = useRef(onReady)
  const onLoadProgressRef = useRef(onLoadProgress)
  const onScrollProgressRef = useRef(onScrollProgress)

  useEffect(() => {
    onReadyRef.current = onReady
    onLoadProgressRef.current = onLoadProgress
    onScrollProgressRef.current = onScrollProgress
  }, [onReady, onLoadProgress, onScrollProgress])

  const stateRef = useRef<FrameState>({
    manifest: null,
    set: null,
    setKey: '',
    blobs: [],
    bitmaps: new Map(),
    pending: new Map(),
    poster: null,
    ready: false,
    staticMode: false,
    generation: 0,
    display: 0,
    lastIndex: -1,
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    const state = stateRef.current
    const manifestController = new AbortController()
    let disposed = false
    let lastProgress = -1

    const markReady = () => {
      if (state.ready) return
      state.ready = true
      onReadyRef.current?.()
    }

    const drawPoster = () => {
      const width = canvas.width
      const height = canvas.height
      if (!width || !height) return

      ctx.fillStyle = BG
      ctx.fillRect(0, 0, width, height)
      if (state.poster) drawCover(ctx, state.poster, width, height)
    }

    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const rect = canvas.getBoundingClientRect()
      const width = Math.round((rect.width || window.innerWidth) * dpr)
      const height = Math.round((rect.height || window.innerHeight) * dpr)

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        state.lastIndex = -1
        if (!state.set) drawPoster()
      }
    }

    const requestTick = () => {
      if (rafRef.current == null && !disposed) {
        rafRef.current = requestAnimationFrame(tick)
      }
    }

    const draw = (index: number) => {
      const width = canvas.width
      const height = canvas.height
      if (!width || !height) return

      ctx.fillStyle = BG
      ctx.fillRect(0, 0, width, height)

      let image: CanvasImageSource | null = null
      if (state.set) {
        image = state.bitmaps.get(index) ?? null
        if (!image) {
          let bestDistance = Number.POSITIVE_INFINITY
          for (const [frameIndex, bitmap] of state.bitmaps) {
            const distance = Math.abs(frameIndex - index)
            if (distance < bestDistance) {
              bestDistance = distance
              image = bitmap
            }
          }
        }
      }

      if (!image) image = state.poster
      if (image) drawCover(ctx, image, width, height)
    }

    const ensureWindow = (index: number) => {
      const set = state.set
      if (!set || typeof createImageBitmap !== 'function') return

      const radius = state.setKey === 'mobile' ? 8 : 12
      const start = Math.max(0, index - radius)
      const end = Math.min(set.count - 1, index + radius)

      for (let i = start; i <= end; i++) {
        if (state.bitmaps.has(i) || state.pending.has(i)) continue
        const blob = state.blobs[i]
        if (!blob) continue

        const generation = state.generation
        const task = createImageBitmap(blob)
          .then((bitmap) => {
            if (generation !== state.generation) {
              bitmap.close()
              return
            }
            state.bitmaps.set(i, bitmap)
            state.lastIndex = -1
            requestTick()
          })
          .catch(() => {
            // A single bad frame should not stop the sequence.
          })
          .finally(() => {
            if (state.pending.get(i) === task) state.pending.delete(i)
          })

        state.pending.set(i, task)
      }

      for (const [i, bitmap] of state.bitmaps) {
        if (i < start - 2 || i > end + 2) {
          bitmap.close()
          state.bitmaps.delete(i)
        }
      }
    }

    const loadFrames = async (set: FrameSet, key: 'desktop' | 'mobile') => {
      const generation = ++state.generation
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      for (const bitmap of state.bitmaps.values()) bitmap.close()
      state.bitmaps.clear()
      state.pending.clear()
      state.blobs = new Array<Blob | null>(set.count).fill(null)
      state.set = set
      state.setKey = key
      state.display = -1
      state.lastIndex = -1
      requestTick()

      let next = 0
      let loaded = 0

      const worker = async () => {
        while (true) {
          const index = next++
          if (index >= set.count || controller.signal.aborted) return

          try {
            const response = await fetch(frameUrl(set, index), {
              signal: controller.signal,
            })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const blob = await response.blob()
            if (generation !== state.generation || controller.signal.aborted) return
            state.blobs[index] = blob
            if (state.set === set) {
              const current = state.lastIndex >= 0
                ? state.lastIndex
                : Math.max(0, Math.round(state.display))
              ensureWindow(current)
            }
          } catch {
            if (controller.signal.aborted || generation !== state.generation) return
          }

          loaded += 1
          if (generation === state.generation) {
            onLoadProgressRef.current?.(loaded / set.count)
          }
        }
      }

      await Promise.all(Array.from({ length: 6 }, worker))

      if (generation === state.generation) {
        onLoadProgressRef.current?.(1)
        state.lastIndex = -1
        requestTick()
      }
    }

    const loadPoster = async (url: string) => {
      try {
        const image = new Image()
        image.decoding = 'async'
        image.src = url
        await image.decode()
        if (disposed) return
        state.poster = image
        if (!state.set) drawPoster()
        markReady()
      } catch {
        if (!disposed) markReady()
      }
    }

    const resize = () => {
      resizeCanvas()

      const manifest = state.manifest
      if (!manifest) return

      const key: 'desktop' | 'mobile' = isPortrait() ? 'mobile' : 'desktop'
      if (state.setKey && state.setKey !== key) {
        void loadFrames(
          key === 'mobile' ? manifest.mobile : manifest.desktop,
          key,
        )
      } else {
        requestTick()
      }
    }

    function tick() {
      rafRef.current = null
      if (disposed) return

      const track = trackRef.current
      if (!track) return

      const rect = track.getBoundingClientRect()
      const total = rect.height - window.innerHeight
      const progress = total > 0 ? clamp(-rect.top / total, 0, 1) : 0
      if (Math.abs(progress - lastProgress) > 0.0005) {
        lastProgress = progress
        onScrollProgressRef.current?.(progress)
      }

      const set = state.set
      if (set) {
        const target = progress * (set.count - 1)
        if (state.display < 0) {
          state.display = target
        } else {
          state.display += (target - state.display) * 0.18
          if (Math.abs(target - state.display) < 0.01) state.display = target
        }

        const index = Math.round(state.display)
        if (index !== state.lastIndex) {
          state.lastIndex = index
          ensureWindow(index)
          draw(index)
        }

        if (state.display !== target) requestTick()
      }
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      } else {
        requestTick()
      }
    }

    const init = async () => {
      resizeCanvas()

      try {
        const response = await fetch(manifestUrl, {
          signal: manifestController.signal,
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const manifest = (await response.json()) as FrameManifest
        if (disposed) return
        state.manifest = manifest

        await loadPoster(manifest.poster)
        if (disposed) return

        if (prefersReducedMotion() || prefersSaveData()) {
          state.staticMode = true
          state.set = null
          drawPoster()
          markReady()
          return
        }

        const key: 'desktop' | 'mobile' = isPortrait() ? 'mobile' : 'desktop'
        await loadFrames(
          key === 'mobile' ? manifest.mobile : manifest.desktop,
          key,
        )
      } catch {
        if (disposed || manifestController.signal.aborted) return
        await loadPoster(posterFallback)
      }
    }

    void init()
    requestTick()

    const onScroll = () => requestTick()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', resize)
    window.addEventListener('orientationchange', resize)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      disposed = true
      manifestController.abort()
      abortRef.current?.abort()
      abortRef.current = null

      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
      rafRef.current = null

      for (const bitmap of state.bitmaps.values()) bitmap.close()
      state.bitmaps.clear()
      state.pending.clear()
      state.blobs = []
      state.manifest = null
      state.set = null
      state.setKey = ''
      state.poster = null
      state.ready = false
      state.staticMode = false
      state.display = 0
      state.lastIndex = -1

      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', resize)
      window.removeEventListener('orientationchange', resize)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [manifestUrl, posterFallback, trackRef])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  )
}
