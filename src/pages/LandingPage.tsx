import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Eye, MapPin, Scroll, Skull, Users, FileText,
  ChevronDown, ChevronRight, ShieldAlert, BookMarked, Camera,
  LogOut, User,
} from 'lucide-react'
import { supabase } from '../lib/supabaseClient'
import type { Creature } from '../types/creature'
import { useSEO } from '../hooks/useSEO'
import { useAuth } from '../context/AuthContext'
import FrameCanvas from '../components/landing/FrameCanvas'

// --- IntersectionObserver hook ---------------------------------------------
function useVisible(threshold = 0.35) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setVisible(true) },
      { threshold },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [threshold])
  return { ref, visible }
}

// --- Count-up (fires when triggered) ----------------------------------------
function Counter({ target, trigger }: { target: number; trigger: boolean }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!trigger || target === 0) return
    let f = 0
    const FRAMES = 60
    const tick = () => {
      f++
      const ease = 1 - Math.pow(1 - f / FRAMES, 3)
      setN(Math.round(ease * target))
      if (f < FRAMES) requestAnimationFrame(tick)
    }
    const id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [trigger, target])
  return <>{n.toLocaleString()}</>
}

// --- Redacted text ----------------------------------------------------------
function Redacted({ children }: { children: ReactNode }) {
  return (
    <span
      title="[REDACTED]"
      className="cursor-default select-none rounded-sm bg-parchment/25 px-0.5 text-transparent"
    >
      {children}
    </span>
  )
}

// --- Section wrapper --------------------------------------------------------
function Scene({ id, children, className = '' }: {
  id: string; children: ReactNode; className?: string
}) {
  return (
    <section
      id={id}
      className={`relative flex min-h-[100dvh] flex-col overflow-hidden py-28 ${className}`}
    >
      {children}
    </section>
  )
}

// --- Creature card ----------------------------------------------------------
function CreatureCard({ creature, delay }: { creature: Creature; delay: number }) {
  const { ref, visible } = useVisible(0.1)
  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      <Link
        to={`/creatures/${creature.slug}`}
        className="group relative flex flex-col gap-3 overflow-hidden rounded-xl border border-app-border bg-app-surface p-5 hover:border-gold/50 hover:shadow-gold-glow transition-all duration-300"
      >
        <div className="absolute top-0 right-0 h-8 w-8 overflow-hidden rounded-tr-xl pointer-events-none">
          <div className="absolute -top-4 -right-4 h-8 w-8 rotate-45 bg-gold/6 group-hover:bg-gold/14 transition-colors" />
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold/20 bg-app-background">
            <Skull className="h-4 w-4 text-gold/70" />
          </div>
          <div>
            <p className="font-heading text-base text-gold leading-tight">{creature.name}</p>
            <p className="font-ui text-[9px] uppercase tracking-[0.25em] text-parchment-muted mt-0.5">
              {creature.region} &middot; {creature.country}
            </p>
          </div>
        </div>
        {creature.description && (
          <p className="font-body text-[13px] text-parchment/70 leading-relaxed line-clamp-3">
            {creature.description}
          </p>
        )}
        <div className="mt-auto flex items-center gap-1 font-ui text-[9px] uppercase tracking-[0.2em] text-gold/50 group-hover:text-gold/80 transition-colors">
          Full entry <ChevronRight className="h-2.5 w-2.5" />
        </div>
      </Link>
    </div>
  )
}

// --- Page -------------------------------------------------------------------
export default function LandingPage() {
  useSEO({
    title: 'Global Folklore & Creature Atlas',
    description: 'Explore a living bestiary of folklore creatures, yokai, spirits, and monsters from around the world. Submit sightings, discover legends, and map the unknown.',
    url: '/',
    structuredData: [
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'What is LocaLore?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'LocaLore is a free, community-driven bestiary and interactive world map of folklore creatures - including yokai, spirits, demons, cryptids, and local legends from every culture. Users can explore entries, submit new creatures, and file sighting reports.',
            },
          },
          {
            '@type': 'Question',
            name: 'What folklore creatures are on LocaLore?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'LocaLore documents creatures from global folklore including the Kitsune and Oni (Japan), Baba Yaga (Slavic), Strigoi (Romania), Rakshasa and Vetala (India), Kappa and Yuki-onna (Japan), Dokkaebi and Gumiho (Korea), Leshy (Slavic), Nuckelavee (Orcadian), and many more.',
            },
          },
          {
            '@type': 'Question',
            name: 'Is LocaLore free to use?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Yes. LocaLore is free to browse. Creating an account (also free) lets you submit creatures, file sighting reports, earn XP, and collect folklore creature cards.',
            },
          },
        ],
      },
    ],
  })

  const { user, signOut, openAuthModal } = useAuth()
  const [stats, setStats] = useState({ creatures: 0, sightings: 0, witnesses: 0 })
  const [recent, setRecent] = useState<Creature[]>([])
  const [ready, setReady] = useState(false)

  const trackRef = useRef<HTMLDivElement | null>(null)
  const progressBarRef = useRef<HTMLDivElement | null>(null)
  const loadBarRef = useRef<HTMLDivElement | null>(null)

  const scene2 = useVisible(0.3)
  const scene3 = useVisible(0.3)
  const scene4 = useVisible(0.3)
  const scene5 = useVisible(0.4)

  const handleReady = useCallback(() => setReady(true), [])
  const handleLoadProgress = useCallback((progress: number) => {
    if (loadBarRef.current) loadBarRef.current.style.width = `${Math.round(progress * 100)}%`
  }, [])
  const handleScrollProgress = useCallback((progress: number) => {
    if (progressBarRef.current) progressBarRef.current.style.transform = `scaleX(${progress})`
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
    const root = document.documentElement
    root.classList.add('landing-scroll')
    return () => root.classList.remove('landing-scroll')
  }, [])

  useEffect(() => {
    Promise.all([
      supabase.from('creatures').select('id', { count: 'exact', head: true }),
      supabase.from('sighting_reports').select('id', { count: 'exact', head: true }),
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase.from('creatures').select('*').order('created_at', { ascending: false }).limit(3),
    ]).then(([c, s, u, rc]) => {
      setStats({ creatures: c.count ?? 0, sightings: s.count ?? 0, witnesses: u.count ?? 0 })
      if (rc.data) setRecent(rc.data as Creature[])
    })
  }, [])

  return (
    <div className="relative">
      <FrameCanvas
        trackRef={trackRef}
        onReady={handleReady}
        onLoadProgress={handleLoadProgress}
        onScrollProgress={handleScrollProgress}
      />

      {/* Readability gradient over the footage */}
      <div className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,transparent_20%,rgba(2,2,4,0.62)_78%)]" />
      <div className="pointer-events-none fixed inset-0 z-[2] bg-gradient-to-b from-void/80 via-void/10 to-void/90" />

      {/* Floating archive bar */}
      <header className="fixed inset-x-0 top-0 z-50">
        <div className="bg-gradient-to-b from-void/95 via-void/55 to-transparent pb-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
            <Link to="/" className="group flex items-center gap-3" aria-label="LocaLore home">
              <span className="relative flex h-9 w-9 items-center justify-center">
                <span className="absolute inset-0 rounded-full border border-gold/40 animate-glow-pulse" />
                <span className="absolute inset-1 rounded-full bg-app-surface" />
                <Eye className="relative h-4 w-4 text-gold drop-shadow-gold" />
              </span>
              <div className="leading-none">
                <div className="font-heading text-base tracking-[0.18em] text-gold transition-colors group-hover:text-gold/90">
                  LocaLore
                </div>
                <div className="mt-0.5 hidden text-[9px] font-ui uppercase tracking-[0.3em] text-parchment-muted sm:block">
                  Forbidden Folklore Archive
                </div>
              </div>
            </Link>

            <div className="flex items-center gap-2">
              <Link to="/map" className="btn-summon inline-flex items-center gap-1.5 px-3 py-2 text-[10px] sm:px-4 sm:text-[11px]">
                <MapPin className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Enter Archive</span>
                <span className="sm:hidden">Enter</span>
              </Link>

              {user ? (
                <>
                  <Link
                    to="/profile"
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-app-border bg-app-surface/60 px-2.5 text-[10px] font-ui uppercase tracking-[0.2em] text-parchment-muted transition hover:border-gold/40 hover:text-gold"
                  >
                    <User className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Profile</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    title="Sign out"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-app-border text-parchment-muted transition hover:border-crimson/50 hover:text-crimson"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-app-border px-2.5 text-[10px] font-ui uppercase tracking-[0.2em] text-parchment-muted transition hover:border-gold/40 hover:text-gold"
                >
                  <User className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign in</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <div ref={trackRef} className="relative z-10">
        {/* SCENE 1 - THE SUMMONS */}
        <Scene id="summons" className="items-center justify-center">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-1/2 top-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold/[0.03] blur-[120px]" />
            <div className="absolute left-1/3 bottom-1/4 h-[300px] w-[300px] rounded-full bg-crimson/[0.04] blur-[80px]" />
          </div>

          <div
            className="pointer-events-none absolute inset-0 opacity-[0.025]"
            style={{
              backgroundImage: 'linear-gradient(to right, #C8A84B 1px, transparent 1px), linear-gradient(to bottom, #C8A84B 1px, transparent 1px)',
              backgroundSize: '64px 64px',
            }}
          />

          <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-center gap-0 px-4 text-center">
            <div className="overflow-hidden mb-1">
              <p
                className="font-heading text-[11px] uppercase tracking-[0.5em] text-parchment-dim/60"
                style={{ animation: 'land-rise 0.8s ease forwards', animationDelay: '0.1s', opacity: 0 }}
              >
                Archive &middot; Entry &middot; 0001
              </p>
            </div>

            <div className="overflow-hidden mt-6">
              <h1
                className="font-heading text-4xl sm:text-5xl lg:text-6xl text-gold leading-none tracking-[0.04em] drop-shadow-[0_2px_24px_rgba(0,0,0,0.9)]"
                style={{ animation: 'land-rise 1s ease forwards', animationDelay: '0.5s', opacity: 0 }}
              >
                The creatures were here
              </h1>
            </div>
            <div className="overflow-hidden">
              <h1
                className="font-heading text-4xl sm:text-5xl lg:text-6xl text-parchment/40 italic leading-none tracking-[0.04em] drop-shadow-[0_2px_24px_rgba(0,0,0,0.9)]"
                style={{ animation: 'land-rise 1s ease forwards', animationDelay: '1.1s', opacity: 0 }}
              >
                before your maps were drawn.
              </h1>
            </div>

            <div
              className="my-8 relative flex h-14 w-14 items-center justify-center"
              style={{ animation: 'land-rise 0.8s ease forwards', animationDelay: '1.9s', opacity: 0 }}
            >
              <span className="absolute h-14 w-14 rounded-full border border-gold/20 animate-glow-pulse" />
              <span className="absolute h-10 w-10 rounded-full bg-app-surface border border-gold/30" />
              <Eye className="relative h-5 w-5 text-gold drop-shadow-gold animate-flicker" />
            </div>

            <div style={{ animation: 'land-rise 0.8s ease forwards', animationDelay: '2.4s', opacity: 0 }}>
              <p className="font-heading text-sm sm:text-base uppercase tracking-[0.35em] text-gold/80">
                LocaLore
              </p>
              <p className="font-ui text-[10px] uppercase tracking-[0.2em] text-parchment-muted/60 mt-0.5">
                Forbidden Folklore Archive
              </p>
            </div>

            <p
              className="mt-5 font-body text-base sm:text-lg text-parchment-muted/80 max-w-lg leading-relaxed"
              style={{ animation: 'land-rise 0.8s ease forwards', animationDelay: '3.0s', opacity: 0 }}
            >
              A living bestiary stitched from oral tradition, witness accounts, and records that never made it into print.
              {' '}
              <span className="italic text-parchment/50">Some entries arrived on their own.</span>
            </p>

            <div
              className="mt-7 flex flex-wrap justify-center gap-3"
              style={{ animation: 'land-rise 0.8s ease forwards', animationDelay: '3.6s', opacity: 0 }}
            >
              <Link to="/map" className="btn-summon px-7 py-2.5 text-[12px]">
                <MapPin className="h-3.5 w-3.5" />
                Enter the Archive
              </Link>
              <Link to="/submit" className="btn-ghost px-6 py-2.5 text-[12px]">
                <Scroll className="h-3.5 w-3.5" />
                File a Sighting
              </Link>
            </div>

            {stats.creatures > 0 && (
              <div
                className="mt-6 flex items-center gap-2 rounded-full border border-gold/20 bg-gold/5 px-4 py-1.5"
                style={{ animation: 'land-rise 0.8s ease forwards', animationDelay: '4.1s', opacity: 0 }}
              >
                <Eye className="h-2.5 w-2.5 text-gold/70" />
                <span className="font-ui text-[9px] uppercase tracking-[0.3em] text-gold/70">
                  {stats.creatures.toLocaleString()} entities catalogued &middot; 0 of them verified safe
                </span>
              </div>
            )}
          </div>

          <div
            className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5"
            style={{ animation: 'land-rise 0.5s ease forwards', animationDelay: '4.8s', opacity: 0 }}
          >
            <span className="font-ui text-[8px] uppercase tracking-[0.4em] text-parchment-dim/40">Scroll</span>
            <ChevronDown className="h-4 w-4 text-gold/30 animate-bounce" />
          </div>
        </Scene>

        {/* SCENE 2 - THE RECORD */}
        <Scene id="record" className="items-center justify-center">
          <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.04]">
            {['35.6N 139.7E', '51.5N 0.1W', '48.8N 2.3E', '13.7N 100.5E',
              '35.2N 136.9E', '22.3N 114.2E', '40.7N 74.0W', '55.7N 37.6E'].map((coord, i) => (
              <span key={i} className="absolute font-mono text-[10px] text-gold"
                style={{ left: `${8 + (i * 11) % 84}%`, top: `${10 + (i * 17) % 78}%` }}>
                {coord}
              </span>
            ))}
          </div>

          <div ref={scene2.ref} className="relative z-10 mx-auto w-full max-w-3xl px-6 text-center">
            <div className={`transition-all duration-700 ${scene2.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
              <p className="section-label mb-2 flex items-center justify-center gap-1.5">
                <Eye className="h-3 w-3" /> The Record
              </p>
              <h2 className="font-heading text-3xl sm:text-4xl text-gold leading-tight mb-3 drop-shadow-[0_2px_20px_rgba(0,0,0,0.85)]">
                The record is older than the archive.
              </h2>
              <p className="font-body text-parchment-muted/80 text-base max-w-xl mx-auto leading-relaxed mb-8">
                We are simply the ones who started writing it down.
                Some entries are <Redacted>voluntarily withheld</Redacted>.
                {' '}Most creatures don't know they have a file.{' '}
                <span className="italic text-parchment/50">Several left notes.</span>
              </p>
            </div>

            <div className={`grid grid-cols-3 gap-4 sm:gap-8 mb-10 transition-all duration-700 delay-200 ${scene2.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
              {[
                { icon: Skull, value: stats.creatures, label: 'Entities catalogued', note: '0 of them signed a release form' },
                { icon: FileText, value: stats.sightings, label: 'Sightings filed', note: 'Verified by the archive. Loosely.' },
                { icon: Users, value: stats.witnesses, label: 'Witnesses registered', note: 'The others prefer anonymity' },
              ].map(({ icon: Icon, value, label, note }) => (
                <div key={label} className="flex flex-col items-center gap-1">
                  <div className="flex items-center gap-2 text-gold">
                    <Icon className="h-4 w-4 text-gold/60" />
                    <span className="font-heading text-3xl sm:text-4xl tracking-tight">
                      <Counter target={value} trigger={scene2.visible} />
                    </span>
                  </div>
                  <span className="font-ui text-[10px] uppercase tracking-[0.25em] text-parchment-muted">{label}</span>
                  <span className="font-ui text-[8px] text-parchment-dim/40 italic hidden sm:block">{note}</span>
                </div>
              ))}
            </div>

            <div className={`flex flex-wrap justify-center gap-2 mb-8 transition-all duration-700 delay-400 ${scene2.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
              {['Japan', 'India', 'Europe', 'South-East Asia', 'Americas', 'Africa', '+ more'].map(r => (
                <span key={r} className="rounded-full border border-gold/20 bg-gold/5 px-3 py-1 font-ui text-[9px] uppercase tracking-[0.25em] text-gold/60">{r}</span>
              ))}
            </div>

            <div className={`transition-all duration-700 delay-500 ${scene2.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
              <Link to="/map" className="btn-summon inline-flex mx-auto px-7 py-2.5 text-[12px]">
                <MapPin className="h-3.5 w-3.5" /> Open the Map
              </Link>
            </div>
          </div>
        </Scene>

        {/* SCENE 3 - WITNESSED */}
        <Scene id="witnessed" className="items-center justify-center">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-1/2 top-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-crimson/[0.03] blur-[100px]" />
          </div>

          <div ref={scene3.ref} className="relative z-10 mx-auto w-full max-w-4xl px-4 sm:px-6">
            <div className={`mb-6 text-center transition-all duration-700 ${scene3.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
              <p className="section-label mb-1.5 flex items-center justify-center gap-1.5">
                <Eye className="h-3 w-3" /> Recently surfaced
              </p>
              <h2 className="font-heading text-2xl sm:text-3xl text-gold drop-shadow-[0_2px_20px_rgba(0,0,0,0.85)]">
                The following have been reported.
              </h2>
              <p className="mt-1.5 font-ui text-[10px] uppercase tracking-[0.25em] text-parchment-dim/50">
                The archive does not confirm nor deny their continued activity.
              </p>
            </div>

            {recent.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-3 mb-5">
                {recent.map((c, i) => <CreatureCard key={c.id} creature={c} delay={i * 150} />)}
              </div>
            ) : (
              <div className="mb-5 text-center">
                <p className="font-ui text-[11px] text-parchment-dim/40 uppercase tracking-[0.2em]">Connecting to archive...</p>
              </div>
            )}

            <div className={`mx-auto max-w-2xl transition-all duration-700 delay-500 ${scene3.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
              <div className="rounded-xl border border-app-border/50 bg-app-surface/80 px-5 py-4 backdrop-blur-sm">
                <p className="font-ui text-[8px] uppercase tracking-[0.3em] text-parchment-muted/40 mb-2">Archive note &middot; Witness testimonial</p>
                <p className="font-body text-sm text-parchment/60 leading-relaxed italic">
                  "I bowed, as most accounts suggested. It bowed back. The water in its head stayed perfectly still.
                  I don't know what that means.{' '}
                  <span className="not-italic">&mdash; Witness <Redacted>REDACTED</Redacted>, <Redacted>Iwate Prefecture</Redacted>, 2021"</span>
                </p>
              </div>
              <div className="mt-4 flex justify-center gap-4">
                <Link to="/library" className="btn-ghost inline-flex text-[11px] py-1.5 px-4">
                  Browse all entries <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>
        </Scene>

        {/* SCENE 4 - THE ORDER */}
        <Scene id="order" className="items-center justify-center">
          <div ref={scene4.ref} className="relative z-10 mx-auto w-full max-w-4xl px-4 sm:px-6">
            <div className={`mb-6 text-center transition-all duration-700 ${scene4.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
              <p className="section-label mb-1.5 flex items-center justify-center gap-1.5">
                <BookMarked className="h-3 w-3" /> What you gain
              </p>
              <h2 className="font-heading text-2xl sm:text-3xl text-gold drop-shadow-[0_2px_20px_rgba(0,0,0,0.85)]">
                Those who enter the archive receive:
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-6">
              {[
                { icon: MapPin, title: 'A cursed atlas', body: 'Glowing pins. Every one a fragment of a much older map - one that predates any country that claims the land.', delay: 0 },
                { icon: FileText, title: 'The right to file', body: "Did you see something? The archive is accepting accounts. It doesn't need you to believe what you saw. It already does.", delay: 120 },
                { icon: ShieldAlert, title: 'Survival notes', body: 'Each entry carries them. Following them is, strictly speaking, not a condition of membership.', delay: 240 },
                { icon: Camera, title: 'AR Conjuring', body: 'Point your phone at reality. Summon the creature on top of it. We accept no liability for what happens next.', delay: 360 },
              ].map(({ icon: Icon, title, body, delay }) => (
                <div
                  key={title}
                  className={`group relative overflow-hidden rounded-xl border border-app-border bg-app-surface/90 p-5 backdrop-blur-sm hover:border-gold/30 hover:shadow-gold-glow transition-all duration-700 ${scene4.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
                  style={{ transitionDelay: scene4.visible ? `${delay}ms` : '0ms' }}
                >
                  <div className="absolute top-0 right-0 h-8 w-8 overflow-hidden rounded-tr-xl pointer-events-none">
                    <div className="absolute -top-4 -right-4 h-8 w-8 rotate-45 bg-gold/5 group-hover:bg-gold/10 transition-colors" />
                  </div>
                  <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg border border-gold/20 bg-app-background">
                    <Icon className="h-4 w-4 text-gold" />
                  </div>
                  <h3 className="font-heading text-[11px] uppercase tracking-[0.2em] text-gold mb-1.5">{title}</h3>
                  <p className="font-body text-[13px] text-parchment-muted leading-relaxed">{body}</p>
                </div>
              ))}
            </div>

            <div className={`text-center transition-all duration-700 delay-500 ${scene4.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
              <p className="font-ui text-[10px] uppercase tracking-[0.25em] text-parchment-dim/35 italic">
                "This is not a community. Communities have exits. We have sightings."
              </p>
            </div>
          </div>
        </Scene>

        {/* SCENE 5 - THE DOOR */}
        <Scene id="door" className="items-center justify-center">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-1/2 top-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold/[0.05] blur-[100px]" />
          </div>

          <div ref={scene5.ref} className="relative z-10 mx-auto flex max-w-md flex-col items-center gap-6 px-4 text-center">
            <div className={`relative flex h-24 w-24 items-center justify-center transition-all duration-1000 ${scene5.visible ? 'opacity-100 scale-100' : 'opacity-0 scale-75'}`}>
              <span className="absolute h-24 w-24 rounded-full border border-gold/15 animate-glow-pulse" />
              <span className="absolute h-16 w-16 rounded-full border border-gold/25" />
              <span className="absolute h-10 w-10 rounded-full bg-app-surface border border-gold/30" />
              <Eye className="relative h-7 w-7 text-gold drop-shadow-gold animate-flicker" />
            </div>

            <div className={`transition-all duration-700 delay-300 ${scene5.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
              <h2 className="font-heading text-3xl sm:text-4xl text-gold mb-3 drop-shadow-[0_2px_20px_rgba(0,0,0,0.85)]">
                The door has been open
                <br />
                <span className="text-parchment/40 italic">for some time.</span>
              </h2>
              <p className="font-body text-parchment-muted/80 leading-relaxed">
                You've been reading long enough to know what to do.
                <br />
                <span className="text-parchment/50 text-sm italic">No prior knowledge of the occult required. It helps, apparently.</span>
              </p>
            </div>

            <div className={`transition-all duration-700 delay-500 ${scene5.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
              <Link to="/map" className="btn-summon px-10 py-3 text-sm">
                <Eye className="h-4 w-4" /> Begin
              </Link>
            </div>

            <div className={`flex gap-4 transition-all duration-700 delay-700 ${scene5.visible ? 'opacity-100' : 'opacity-0'}`}>
              {[{ to: '/about', l: 'About' }, { to: '/submit', l: 'Submit' }, { to: '/library', l: 'Library' }, { to: '/privacy', l: 'Privacy' }].map(({ to, l }) => (
                <Link key={to} to={to} className="font-ui text-[9px] uppercase tracking-[0.25em] text-parchment-dim/40 hover:text-gold/70 transition-colors">{l}</Link>
              ))}
            </div>

            <p className={`font-heading text-[9px] tracking-[0.4em] text-parchment-dim/20 uppercase transition-all duration-700 delay-900 ${scene5.visible ? 'opacity-100' : 'opacity-0'}`}>
              LocaLore &middot; Forbidden Folklore Archive
            </p>
          </div>
        </Scene>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 h-[2px] bg-gold/10">
        <div
          ref={progressBarRef}
          className="h-full origin-left bg-gold/70"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      <div
        className={`fixed inset-0 z-[60] flex items-center justify-center bg-void transition-opacity duration-700 ${ready ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      >
        <div className="flex flex-col items-center gap-4">
          <span className="relative flex h-16 w-16 items-center justify-center">
            <span className="absolute inset-0 rounded-full border border-gold/20 animate-glow-pulse" />
            <span className="absolute inset-2 rounded-full bg-app-surface border border-gold/30" />
            <Eye className="relative h-6 w-6 text-gold animate-flicker" />
          </span>
          <p className="font-heading text-[10px] uppercase tracking-[0.35em] text-gold/70">
            Opening the archive
          </p>
          <div className="h-px w-40 overflow-hidden bg-gold/10">
            <div ref={loadBarRef} className="h-full bg-gold/60 transition-[width] duration-300" style={{ width: '0%' }} />
          </div>
        </div>
      </div>

      <style>{`
        @keyframes land-rise {
          from { opacity: 0; transform: translateY(20px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        html.landing-scroll { scrollbar-width: none; }
        html.landing-scroll::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  )
}
