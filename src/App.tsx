import { lazy, Suspense, useState, useEffect, useRef } from 'react'
import { Route, Routes, NavLink, useLocation } from 'react-router-dom'
import { Eye, BookOpen, MapPin, Scroll, User, LogOut, X, Menu, Skull, BookMarked, Trophy, Users, Tag, Gavel, ArrowRightLeft, ChevronDown, Archive, Layers, Bookmark, Flame, Calendar } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import AuthModal from './components/AuthModal'
import LiveCounterBar from './components/LiveCounterBar'
import SeasonalBanner from './components/SeasonalBanner'
import { useAuth } from './context/AuthContext'

// ─── Lazy-loaded pages ────────────────────────────────────────────────────────
const HomePage            = lazy(() => import('./pages/HomePage'))
const LandingPage         = lazy(() => import('./pages/LandingPage'))
const LibraryPage         = lazy(() => import('./pages/LibraryPage'))
const CreatureProfilePage = lazy(() => import('./pages/CreatureProfilePage'))
const SubmitCreaturePage  = lazy(() => import('./pages/SubmitCreaturePage'))
const AboutPage           = lazy(() => import('./pages/AboutPage'))
const PrivacyPolicyPage   = lazy(() => import('./pages/PrivacyPolicyPage'))
const TermsPage           = lazy(() => import('./pages/TermsPage'))
const ContactPage         = lazy(() => import('./pages/ContactPage'))
const ModerationPage      = lazy(() => import('./pages/ModerationPage'))
const ProfilePage         = lazy(() => import('./pages/ProfilePage'))
const GrimoirePage        = lazy(() => import('./pages/GrimoirePage'))
const LeaderboardPage     = lazy(() => import('./pages/LeaderboardPage'))
const PublicProfilePage   = lazy(() => import('./pages/PublicProfilePage'))
const VaultPage           = lazy(() => import('./pages/VaultPage'))
const CollectionPage      = lazy(() => import('./pages/CollectionPage'))
const CommunityHubPage    = lazy(() => import('./pages/CommunityHubPage'))
const MarketplacePage     = lazy(() => import('./pages/MarketplacePage'))
const AuctionHousePage    = lazy(() => import('./pages/AuctionHousePage'))
const TradePage           = lazy(() => import('./pages/TradePage'))
const PresentCardPage     = lazy(() => import('./pages/PresentCardPage'))
const ScanTradePage       = lazy(() => import('./pages/ScanTradePage'))
const BookmarksPage       = lazy(() => import('./pages/BookmarksPage'))
const RitualPage          = lazy(() => import('./pages/RitualPage'))
const EncounterPage       = lazy(() => import('./pages/EncounterPage'))
const CalendarPage        = lazy(() => import('./pages/CalendarPage'))
const NotFoundPage        = lazy(() => import('./pages/NotFoundPage'))

const navItems = [
  { to: '/map',         icon: MapPin,     label: 'Map' },
  { to: '/library',     icon: BookOpen,   label: 'Library' },
  { to: '/grimoire',    icon: BookMarked, label: 'Grimoire' },
  { to: '/leaderboard', icon: Trophy,     label: 'Order' },
  { to: '/submit',      icon: Scroll,     label: 'Submit' },
  { to: '/calendar',    icon: Calendar,   label: 'Calendar' },
]

const communityItems = [
  { to: '/hub',        icon: Users,          label: 'Hub' },
  { to: '/encounter',  icon: Skull,          label: 'The Encounter' },
  { to: '/rite',       icon: Flame,          label: 'The Rite' },
  { to: '/vault',      icon: Archive,        label: 'Vault' },
  { to: '/collection', icon: Layers,         label: 'Collection' },
  { to: '/market',     icon: Tag,            label: 'Market' },
  { to: '/auction',    icon: Gavel,          label: 'Auction' },
  { to: '/trade',      icon: ArrowRightLeft, label: 'Trade' },
]

function App() {
  const { user, signOut, openAuthModal } = useAuth()
  const location = useLocation()
  const isLanding = location.pathname === '/'
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [communityOpen, setCommunityOpen] = useState(false)
  const [mobileCommunityOpen, setMobileCommunityOpen] = useState(false)
  const communityRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (communityRef.current && !communityRef.current.contains(e.target as Node)) {
        setCommunityOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const isCommunityActive = communityItems.some(
    item => location.pathname === item.to || location.pathname.startsWith(item.to + '/')
  )

  return (
    <div className="min-h-screen flex flex-col bg-app-background text-parchment">

      {/* ── AUTH MODAL ── */}
      <AuthModal />

      {/* ── HEADER ── */}
      {!isLanding && <header
        className={`sticky top-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'border-b border-app-border bg-void/95 backdrop-blur-2xl shadow-void-deep'
            : 'border-b border-transparent bg-transparent backdrop-blur-sm'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">

          {/* Logo */}
          <NavLink
            to="/"
            className="group flex items-center gap-3"
            onClick={() => setMobileNavOpen(false)}
            aria-label="LocaLore — Home"
          >
            <span className="relative flex h-9 w-9 items-center justify-center">
              <span className="absolute inset-0 rounded-full border border-gold/40 animate-glow-pulse" />
              <span className="absolute inset-1 rounded-full bg-app-surface" />
              <Eye className="relative h-4 w-4 text-gold drop-shadow-gold" />
            </span>
            <div className="leading-none">
              <div className="font-heading text-base tracking-[0.18em] text-gold group-hover:text-gold/90 transition-colors">
                LocaLore
              </div>
              <div className="mt-0.5 hidden text-[9px] font-ui uppercase tracking-[0.3em] text-parchment-muted sm:block">
                Forbidden Folklore Archive
              </div>
            </div>
          </NavLink>

          {/* Desktop nav */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {navItems.map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-ui font-medium uppercase tracking-[0.2em] transition-all duration-200 ${
                    isActive
                      ? 'bg-gold/10 text-gold border border-gold/25'
                      : 'text-parchment-muted hover:text-parchment hover:bg-app-surface border border-transparent'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </NavLink>
            ))}

            {/* Community dropdown */}
            <div className="relative" ref={communityRef}>
              <button
                type="button"
                onClick={() => setCommunityOpen(o => !o)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-ui font-medium uppercase tracking-[0.2em] transition-all duration-200 ${
                  isCommunityActive
                    ? 'bg-gold/10 text-gold border border-gold/25'
                    : 'text-parchment-muted hover:text-parchment hover:bg-app-surface border border-transparent'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Community
                <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${
                  communityOpen ? 'rotate-180' : ''
                }`} />
              </button>

              {communityOpen && (
                <div className="absolute left-0 top-full z-50 mt-1.5 w-44 overflow-hidden rounded-xl border border-app-border bg-void/98 py-1 shadow-void-deep animate-rise">
                  {communityItems.map(({ to, icon: Icon, label }) => (
                    <NavLink
                      key={to}
                      to={to}
                      onClick={() => setCommunityOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2.5 text-[11px] font-ui font-medium uppercase tracking-[0.2em] transition-colors ${
                          isActive
                            ? 'bg-gold/10 text-gold'
                            : 'text-parchment-muted hover:bg-app-surface hover:text-parchment'
                        }`
                      }
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>

            {/* Auth control */}
            {user ? (
              <div className="ml-2 flex items-center gap-2">
                <NavLink to="/profile" className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm border border-app-border bg-app-surface">
                  <div className="-space-x-1 flex items-center">
                    <span className="h-6 w-6 rounded-full bg-void/10 flex items-center justify-center border border-app-border text-gold"><Eye className="h-3.5 w-3.5" /></span>
                    <span className="h-6 w-6 rounded-full bg-void/10 flex items-center justify-center border border-app-border text-crimson"><Skull className="h-3.5 w-3.5" /></span>
                    <span className="h-6 w-6 rounded-full bg-void/10 flex items-center justify-center border border-app-border text-parchment-muted"><MapPin className="h-3.5 w-3.5" /></span>
                  </div>
                </NavLink>
                <NavLink
                  to="/bookmarks"
                  title="Saved creatures"
                  className={({ isActive }) =>
                    `flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                      isActive
                        ? 'border-gold/40 text-gold bg-gold/10'
                        : 'border-app-border text-parchment-muted hover:border-gold/40 hover:text-gold'
                    }`
                  }
                >
                  <Bookmark className="h-3.5 w-3.5" />
                </NavLink>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  title="Sign out"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-app-border text-parchment-muted transition hover:border-crimson/50 hover:text-crimson"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="ml-2 flex items-center gap-1.5 rounded-lg border border-app-border px-3 py-2 text-[11px] font-ui font-medium uppercase tracking-[0.2em] text-parchment-muted transition-all duration-200 hover:border-gold/40 hover:text-gold"
              >
                <User className="h-3.5 w-3.5" />
                Sign in
              </button>
            )}
          </nav>

          {/* Mobile hamburger */}
          <button
            type="button"
            aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileNavOpen}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-app-border text-parchment-muted transition hover:border-gold/40 hover:text-gold md:hidden"
            onClick={() => setMobileNavOpen((o) => !o)}
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>

        {/* Mobile nav drawer */}
        {mobileNavOpen && (
          <div className="border-t border-app-border bg-void/98 backdrop-blur-2xl md:hidden animate-rise">
            <nav className="flex flex-col gap-0.5 px-4 py-3" aria-label="Mobile navigation">
              {navItems.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-ui uppercase tracking-[0.2em] transition-all ${
                      isActive
                        ? 'bg-gold/10 text-gold border-l-2 border-gold pl-2.5'
                        : 'text-parchment-muted hover:text-parchment hover:bg-app-surface border-l-2 border-transparent pl-2.5'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}

              {/* Community section (mobile) */}
              <button
                type="button"
                onClick={() => setMobileCommunityOpen(o => !o)}
                className={`mt-0.5 flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-ui uppercase tracking-[0.2em] transition-all border-l-2 pl-2.5 ${
                  isCommunityActive
                    ? 'bg-gold/10 text-gold border-gold'
                    : 'text-parchment-muted hover:text-parchment hover:bg-app-surface border-transparent'
                }`}
              >
                <Users className="h-4 w-4" />
                <span className="flex-1 text-left">Community</span>
                <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${
                  mobileCommunityOpen ? 'rotate-180' : ''
                }`} />
              </button>

              {mobileCommunityOpen && (
                <div className="ml-4 mt-0.5 flex flex-col gap-0.5 border-l border-gold/20 pl-3">
                  {communityItems.map(({ to, icon: Icon, label }) => (
                    <NavLink
                      key={to}
                      to={to}
                      onClick={() => { setMobileNavOpen(false); setMobileCommunityOpen(false) }}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-ui uppercase tracking-[0.2em] transition-all ${
                          isActive
                            ? 'bg-gold/10 text-gold'
                            : 'text-parchment-muted hover:text-parchment hover:bg-app-surface'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                    </NavLink>
                  ))}
                </div>
              )}

              {user ? (
                <>
                  <NavLink
                    to="/profile"
                    onClick={() => setMobileNavOpen(false)}
                    className="mt-2 flex items-center gap-3 rounded-lg border border-app-border px-3 py-3 text-sm font-ui uppercase tracking-[0.2em] text-parchment-muted transition hover:border-gold/40 hover:text-gold"
                  >
                    <div className="-space-x-1 flex items-center">
                      <span className="h-6 w-6 rounded-full bg-void/10 flex items-center justify-center border border-app-border text-gold"><Eye className="h-3.5 w-3.5" /></span>
                      <span className="h-6 w-6 rounded-full bg-void/10 flex items-center justify-center border border-app-border text-crimson"><Skull className="h-3.5 w-3.5" /></span>
                      <span className="h-6 w-6 rounded-full bg-void/10 flex items-center justify-center border border-app-border text-parchment-muted"><MapPin className="h-3.5 w-3.5" /></span>
                    </div>
                    Profile
                  </NavLink>
                  <NavLink
                    to="/bookmarks"
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg border px-3 py-3 text-sm font-ui uppercase tracking-[0.2em] transition hover:border-gold/40 hover:text-gold border-l-2 pl-2.5 ${
                        isActive ? 'bg-gold/10 text-gold border-gold' : 'border-app-border text-parchment-muted border-l-transparent'
                      }`
                    }
                  >
                    <Bookmark className="h-4 w-4" />
                    Saved
                  </NavLink>
                  <button
                    type="button"
                    onClick={() => { void signOut(); setMobileNavOpen(false) }}
                    className="mt-1 flex items-center gap-3 rounded-lg border border-app-border px-3 py-3 text-sm font-ui uppercase tracking-[0.2em] text-crimson/80 transition hover:border-crimson/40 hover:text-crimson"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => { openAuthModal(); setMobileNavOpen(false) }}
                  className="mt-2 flex items-center gap-3 rounded-lg border border-app-border px-3 py-3 text-sm font-ui uppercase tracking-[0.2em] text-parchment-muted transition hover:border-gold/40 hover:text-gold"
                >
                  <User className="h-4 w-4" />
                  Sign in
                </button>
              )}
            </nav>
          </div>
        )}
      </header>}
      {!isLanding && <SeasonalBanner />}
      {!isLanding && <LiveCounterBar />}

      {/* ── MAIN CONTENT ── */}
      <main className="flex-1">
        <Suspense fallback={
          <div className="flex h-[60vh] items-center justify-center">
            <span className="relative flex h-10 w-10 items-center justify-center">
              <span className="absolute inset-0 rounded-full border border-gold/30 animate-glow-pulse" />
              <Eye className="h-5 w-5 text-gold animate-flicker" />
            </span>
          </div>
        }>
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/map" element={<HomePage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/creatures/:slug" element={<CreatureProfilePage />} />
          <Route path="/submit" element={<SubmitCreaturePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/profile/:username" element={<PublicProfilePage />} />
          <Route path="/moderate" element={<ModerationPage />} />
          <Route path="/grimoire" element={<GrimoirePage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/hub" element={<CommunityHubPage />} />
          <Route path="/vault" element={<VaultPage />} />
          <Route path="/collection" element={<CollectionPage />} />
          <Route path="/collection/:username" element={<CollectionPage />} />
          <Route path="/market" element={<MarketplacePage />} />
          <Route path="/rite" element={<RitualPage />} />
          <Route path="/encounter" element={<EncounterPage />} />
          <Route path="/auction" element={<AuctionHousePage />} />
          <Route path="/trade" element={<TradePage />} />
          <Route path="/trade/present/:cardId" element={<PresentCardPage />} />
          <Route path="/trade/scan" element={<ScanTradePage />} />
          <Route path="/bookmarks" element={<BookmarksPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
      </main>

      {/* ── FOOTER — hidden on the map page (fullscreen viewport, no scrollable area) ── */}
      {!isLanding && location.pathname !== '/map' && <footer className="border-t border-app-border bg-void py-6 text-center">
        <p className="font-heading text-[10px] tracking-[0.4em] text-parchment-dim uppercase">
          LocaLore · Forbidden Folklore Archive
        </p>
        <p className="mt-1 font-ui text-[10px] text-parchment-muted/50">
          All entries are fragments of collective memory. Tread carefully.
        </p>
        <nav className="mt-3 flex items-center justify-center gap-4" aria-label="Footer navigation">
          <NavLink to="/about" className="text-parchment-muted hover:text-parchment">About</NavLink>
          <NavLink to="/privacy" className="text-parchment-muted hover:text-parchment">Privacy</NavLink>
          <NavLink to="/terms" className="text-parchment-muted hover:text-parchment">Terms</NavLink>
          <NavLink to="/contact" className="text-parchment-muted hover:text-parchment">Contact</NavLink>
        </nav>
      </footer>}
    </div>
  )
}

export default App


