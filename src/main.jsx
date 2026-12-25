import React, { useEffect, useState, lazy, Suspense } from 'react'
import HrHub from './pages/HrHub.jsx'

// Pages load when first opened (not all at start-up) -- the app used to download and start
// every page (3.5 MB) before showing anything. If a new version was deployed while the app was
// open, an old page file can be gone: reload once to pick up the new version.
function lazyPage(load) {
  return lazy(() => load().catch(err => {
    const k = 'kc-chunk-reload'
    if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); window.location.reload(); return new Promise(() => {}) }
    throw err
  }).then(m => { sessionStorage.removeItem('kc-chunk-reload'); return m }))
}
const PageLoading = () => <div className="loading" style={{ padding: 40, textAlign: 'center' }}>Loading…</div>
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth.jsx'
import { setViewOnlyPage } from './lib/access.js'
import { FightFootageUploadProvider } from './hooks/useFightFootageUpload.jsx'
import { supabase } from './lib/supabase.js'
import ErrorBoundary from './components/shared/ErrorBoundary.jsx'
import './styles/global.css'
import { installHevcNotice } from './lib/hevcNotice.js'
installHevcNotice()

// KR FIGHT 2 test switch: open the app once with ?krfight2=1 to try the new Phaser game on this device (=0 to go back)
try { const v = new URLSearchParams(window.location.search).get('krfight2'); if (v === '1' || v === '0') localStorage.setItem('krfight2', v) } catch (e) { /* ignore */ }
// KR FIGHT test gems: ?krtest=1 gives this device unlimited gems for testing upgrades (kept separate from real progress; =0 turns it off)
try { const v = new URLSearchParams(window.location.search).get('krtest'); if (v === '1' || v === '0') localStorage.setItem('krfight-testgems', v) } catch (e) { /* ignore */ }

import Login from './pages/Login.jsx'
import AthleteLogin from './pages/AthleteLogin.jsx'
const ResetPassword = lazyPage(() => import('./pages/ResetPassword.jsx'))
const CoachSignup = lazyPage(() => import('./pages/CoachSignup.jsx'))
const InviteRedeem = lazyPage(() => import('./pages/InviteRedeem.jsx'))
const ParentView = lazyPage(() => import('./pages/ParentView.jsx'))
const CoachingTools = lazyPage(() => import('./pages/CoachingTools.jsx'))
const LevelUp = lazyPage(() => import('./pages/LevelUp.jsx'))
const FightFinder = lazyPage(() => import('./pages/FightFinder.jsx'))
const Claim = lazyPage(() => import('./pages/Claim.jsx'))
const JoinPKAChild = lazyPage(() => import('./pages/forms/JoinPKAChild.jsx'))
const JoinChooser = lazyPage(() => import('./pages/forms/JoinChooser.jsx'))
const JoinPKAAdult = lazyPage(() => import('./pages/forms/JoinPKAAdult.jsx'))
const JoinKRBA = lazyPage(() => import('./pages/forms/JoinKRBA.jsx'))
const GradingExpression = lazyPage(() => import('./pages/forms/GradingExpression.jsx'))
const BoxingTPT = lazyPage(() => import('./pages/forms/BoxingTPT.jsx'))
const KickboxingTPT = lazyPage(() => import('./pages/forms/KickboxingTPT.jsx'))
const FitToFight = lazyPage(() => import('./pages/forms/FitToFight.jsx'))
const AthleteProfiles = lazyPage(() => import('./pages/AthleteProfiles.jsx'))
const Reports = lazyPage(() => import('./pages/Reports.jsx'))
const AthleteDashboard = lazyPage(() => import('./pages/AthleteDashboard.jsx'))
const Dashboard = lazyPage(() => import('./pages/Dashboard.jsx'))
const Members = lazyPage(() => import('./pages/Members.jsx'))
const Fixtures = lazyPage(() => import('./pages/Fixtures.jsx'))
const CalendarPage = lazyPage(() => import('./pages/CalendarPage.jsx'))
const CRM = lazyPage(() => import('./pages/CRM.jsx'))
const LeagueViews = lazyPage(() => import('./pages/LeagueViews.jsx'))
const LeaguePublic = lazyPage(() => import('./pages/LeaguePublic.jsx'))
const PrivacyPolicy = lazyPage(() => import('./pages/PrivacyPolicy.jsx'))
const TermsOfUse = lazyPage(() => import('./pages/TermsOfUse.jsx'))
const LeagueBoard = lazyPage(() => import('./pages/LeagueBoard.jsx'))
const PolarCallback = lazyPage(() => import('./pages/PolarCallback.jsx'))
const Profile = lazyPage(() => import('./pages/Profile.jsx'))
const AdminImport = lazyPage(() => import('./pages/AdminImport.jsx'))
const StudentDatabase = lazyPage(() => import('./pages/StudentDatabase.jsx'))
const Settings = lazyPage(() => import('./pages/Settings.jsx'))
const TodoList = lazyPage(() => import('./components/shared/TodoList.jsx'))
const Registers = lazyPage(() => import('./pages/Registers.jsx'))
const CctvViewer = lazyPage(() => import('./pages/CctvViewer.jsx'))
const Media = lazyPage(() => import('./pages/Media.jsx'))
const Classes = lazyPage(() => import('./pages/Classes.jsx'))
const Forms = lazyPage(() => import('./pages/Forms.jsx'))
const CheckIn = lazyPage(() => import('./pages/CheckIn.jsx'))
const Fit2FightForm = lazyPage(() => import('./pages/Fit2FightForm.jsx'))
const BoxingTPTForm = lazyPage(() => import('./pages/BoxingTPTForm.jsx'))
const AthleteApp = lazyPage(() => import('./pages/AthleteApp.jsx'))
const CheckInPublic = lazyPage(() => import('./pages/CheckInPublic.jsx'))
const CourseInterest = lazyPage(() => import('./pages/forms/CourseInterest.jsx'))
const ShowFeedback = lazyPage(() => import('./pages/forms/ShowFeedback.jsx'))
const Welcome = lazyPage(() => import('./pages/forms/Welcome.jsx'))
const StudentReport = lazyPage(() => import('./pages/forms/StudentReport.jsx'))
const WhoopDisplayBoard = lazyPage(() => import('./pages/WhoopDisplayBoard.jsx'))
import Layout from './components/shared/Layout.jsx'

// Paths only an athlete/member would ever be on -- if someone with no
// session lands on one of these (e.g. an expired session on a
// bookmarked /athlete-app link), they get sent to the athlete-specific
// login page instead of the coach one, so members are never routed
// through the coach-branded entry point.
const ATHLETE_ONLY_PATHS = ['/athlete-app', '/my-dashboard', '/profile', '/boxing-tpt', '/kickboxing-tpt', '/fit2fight']

function ViewOnlyScope({ page, viewOnly, children }) {
  useEffect(() => {
    setViewOnlyPage(viewOnly ? page : null)
    document.body.classList.toggle('kc-view-only', viewOnly)
    return () => { setViewOnlyPage(null); document.body.classList.remove('kc-view-only') }
  }, [page, viewOnly])
  return (
    <>
      {children}
    </>
  )
}


// Signed in but not linked yet (e.g. the invite was opened, then the email had to be confirmed first):
// finish the invite automatically from this device, or paste the invite link here.
function InviteLinker() {
  const [link, setLink] = useState('')
  const [msg, setMsg] = useState('')
  const redeem = async token => {
    if (!token) return
    setMsg('Linking your account…')
    const { data, error } = await supabase.rpc('kc_redeem_invite', { p_token: token })
    if (error || data?.error) { setMsg(error?.message || data.error); return }
    try { localStorage.removeItem('kc_pending_invite') } catch { /* */ }
    window.location.href = data?.kind === 'parent' ? '/parent' : '/athlete-app'
  }
  useEffect(() => { let t = null; try { t = localStorage.getItem('kc_pending_invite') } catch { /* */ } if (t) redeem(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ maxWidth: 420, margin: '0 auto 16px', textAlign: 'left' }}>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>Got an invite link from your coach? Paste it here to link your account:</p>
      <div style={{ display: 'flex', gap: 6 }}>
        <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://klasschamp.netlify.app/invite/…" style={{ flex: 1, minWidth: 0 }} />
        <button className="btn" onClick={() => redeem((link.match(/invite\/([a-z0-9]+)/i) || [])[1] || link.trim())}>Link</button>
      </div>
      {msg && <p style={{ fontSize: 13, marginTop: 8, color: /Linking/.test(msg) ? 'var(--text-secondary)' : '#E24B4A' }}>{msg}</p>}
    </div>
  )
}

function ProtectedRoute({ children, adminOnly = false, staffOnly = false, excludeLeader = false, page = null }) {
  const { session, profile, profileError, isAdmin, isStaff, isLeader, isAthlete, loading, pageAccess } = useAuth()
  const location = useLocation()
  if (loading) return <div className="loading">Loading…</div>
  if (!session) {
    const loginPath = ATHLETE_ONLY_PATHS.includes(location.pathname) ? '/athlete-login' : '/login'
    return <Navigate to={loginPath} replace />
  }
  if (!profile) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
      <div>
        <h2 style={{ marginBottom: 8 }}>We couldn't find your profile</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 16, maxWidth: 420 }}>
          You're signed in, but no member record is linked to this account yet.
          {profileError === 'no_member_record' ? ' This can happen if your account was created before your membership record, or the two haven\'t been linked up.' : ` (${profileError || 'unknown error'})`}
          {' '}Please contact your coach or club admin so they can link your account.
        </p>
        <InviteLinker />
        <button className="btn btn-primary" onClick={() => { supabase.auth.signOut(); window.location.href = ATHLETE_ONLY_PATHS.includes(location.pathname) ? '/athlete-login' : '/login' }}>Sign out</button>
      </div>
    </div>
  )
  if (adminOnly && !isAdmin) return <Navigate to="/dashboard" replace />
  if (page) {
    // Per-person access (Settings -> Team) decides these pages
    const level = pageAccess(page)
    if (level === 'none') return <Navigate to={pageAccess('registers') !== 'none' ? '/registers' : '/athlete-app'} replace />
    return <ViewOnlyScope page={page} viewOnly={level === 'view'}>{children}</ViewOnlyScope>
  }
  if (staffOnly && !isStaff) return <Navigate to="/athlete-app" replace />
  // Security (Nov 2026): the athlete pages only for athletes (KR / KRBA / PT / app access) or staff
  if (ATHLETE_ONLY_PATHS.includes(location.pathname) && !isAthlete && !isStaff) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
      <div>
        <h2 style={{ marginBottom: 8 }}>The athlete app isn't switched on for you yet</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 16, maxWidth: 420 }}>Ask your coach for an app invite link.</p>
        <button className="btn btn-primary" onClick={() => { supabase.auth.signOut(); window.location.href = '/athlete-login' }}>Sign out</button>
      </div>
    </div>
  )
  // Leaders count as "staff" for most areas (registers, attendance,
  // points etc), but not for CRM/Email -- this is member payment,
  // contact, and mailbox access, which stays admin/coach only. The
  // sidebar already hides the CRM link from leaders (see Layout.jsx's
  // roles list), but that alone doesn't stop direct URL access -- this
  // closes that gap.
  if (excludeLeader && isLeader) return <Navigate to="/dashboard" replace />
  return children
}

function App() {
  return (
    <ErrorBoundary>
    <AuthProvider>
    <FightFootageUploadProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/login"           element={<Login />} />
          <Route path="/athlete-login"   element={<AthleteLogin />} />
          <Route path="/reset-password"  element={<ResetPassword />} />
          <Route path="/coach-signup"    element={<CoachSignup />} />
          <Route path="/invite/:token"   element={<InviteRedeem />} />
          <Route path="/level-up"        element={<LevelUp />} />
          <Route path="/parent"          element={<ProtectedRoute><ParentView /></ProtectedRoute>} />
          <Route path="/claim"           element={<Claim />} />
          <Route path="/join"            element={<JoinChooser />} />
          <Route path="/join-pka-child"  element={<JoinPKAChild />} />
          <Route path="/join-pka-adult"  element={<JoinPKAAdult />} />
          <Route path="/join-krba"       element={<JoinKRBA />} />
          <Route path="/grading"         element={<GradingExpression />} />
          <Route path="/league-public"   element={<LeaguePublic />} />
          {/* Polar sends athletes back here after they approve; forward the code to the server to finish connecting */}
          <Route path="/wearables/polar-callback" element={<PolarCallback />} />
          <Route path="/privacy"         element={<PrivacyPolicy />} />
          <Route path="/terms"           element={<TermsOfUse />} />
          <Route path="/results-public"  element={<LeagueBoard />} />
          <Route path="/checkin-public"  element={<CheckInPublic />} />
          <Route path="/course-interest" element={<CourseInterest />} />
          <Route path="/show-feedback"   element={<ShowFeedback />} />
          <Route path="/welcome"         element={<Welcome />} />
          <Route path="/report"          element={<StudentReport />} />
          <Route path="/whoop-board"     element={<WhoopDisplayBoard />} />
          <Route path="/athlete-app"     element={<ProtectedRoute><AthleteApp /></ProtectedRoute>} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route path="dashboard"       element={<ProtectedRoute page="dashboard"><Dashboard /></ProtectedRoute>} />
            <Route path="my-dashboard"    element={<AthleteDashboard />} />
            <Route path="checkin"         element={<ProtectedRoute staffOnly><CheckIn /></ProtectedRoute>} />
            <Route path="registers"       element={<ProtectedRoute page="registers"><Registers /></ProtectedRoute>} />
            <Route path="students"        element={<ProtectedRoute page="students"><StudentDatabase /></ProtectedRoute>} />
            <Route path="members"         element={<ProtectedRoute staffOnly><Members /></ProtectedRoute>} />
            <Route path="fixtures"        element={<Navigate to="/calendar" replace />} />
            <Route path="fight-finder"    element={<ProtectedRoute staffOnly><FightFinder /></ProtectedRoute>} />
            <Route path="coaching-tools"  element={<ProtectedRoute staffOnly><CoachingTools /></ProtectedRoute>} />
            <Route path="calendar"        element={<ProtectedRoute page="calendar"><CalendarPage /></ProtectedRoute>} />
            <Route path="crm"             element={<ProtectedRoute page="crm"><CRM /></ProtectedRoute>} />
            <Route path="classes"         element={<ProtectedRoute page="classes"><Classes /></ProtectedRoute>} />
            <Route path="league"          element={<ProtectedRoute page="league"><LeagueViews /></ProtectedRoute>} />
            <Route path="forms"           element={<ProtectedRoute page="forms"><Forms /></ProtectedRoute>} />
            <Route path="profile"         element={<Profile />} />
            <Route path="boxing-tpt"      element={<ProtectedRoute><BoxingTPT /></ProtectedRoute>} />
            <Route path="kickboxing-tpt"  element={<ProtectedRoute><KickboxingTPT /></ProtectedRoute>} />
            <Route path="fit2fight"       element={<FitToFight />} />
            <Route path="hr-hub"         element={<ProtectedRoute staffOnly><HrHub /></ProtectedRoute>} />
            <Route path="athletes"        element={<ProtectedRoute page="athletes"><AthleteProfiles /></ProtectedRoute>} />
            <Route path="reports"         element={<ProtectedRoute page="athletes"><Reports /></ProtectedRoute>} />
            <Route path="cctv"            element={<ProtectedRoute page="cctv"><CctvViewer /></ProtectedRoute>} />
            <Route path="view-it"         element={<Navigate to="/media" replace />} />
            <Route path="media"           element={<ProtectedRoute page="media"><Media /></ProtectedRoute>} />
            <Route path="import"          element={<ProtectedRoute adminOnly><AdminImport /></ProtectedRoute>} />
            <Route path="to-do"           element={<ProtectedRoute adminOnly><TodoList page /></ProtectedRoute>} />
            <Route path="settings"        element={<ProtectedRoute adminOnly><Settings /></ProtectedRoute>} />
          </Route>
        </Routes>
        </Suspense>
      </BrowserRouter>
    </FightFootageUploadProvider>
    </AuthProvider>
    </ErrorBoundary>
  )
}

// Two installable apps from one site: the athlete app (Fit II Fight) and the club app for
// coaches (Klass Champ, opens on the Dashboard). Pick the manifest by page before anything renders.
;(() => {
  const athletePage = /^\/(athlete-app|athlete-login|league-public|results-public)/.test(window.location.pathname)
  const link = document.querySelector('link[rel="manifest"]')
  if (link && !athletePage) link.setAttribute('href', '/manifest-coach.json')
  // iPhone home-screen icon follows the app too
  const apple = document.querySelector('link[rel="apple-touch-icon"]')
  if (apple && !athletePage) apple.setAttribute('href', '/apple-touch-icon-coach.png')
})()
// Phones (browser or the installed app): tag <html> so phone layouts (e.g. the register cards)
// apply even when the window reports a wider size (installed app, landscape, display zoom)
try {
  if (window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) <= 600) document.documentElement.classList.add('is-phone')
} catch { /* ignore */ }
// Installed app (home-screen): behave like a real app -- page fixed to the screen width,
// no pinch-zoom / double-tap zoom of the whole page, no sideways drifting. The browser
// version keeps normal zoom for accessibility. (Photo viewers still pinch-zoom their image.)
try {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  if (standalone) {
    document.documentElement.classList.add('is-app')
    const vp = document.querySelector('meta[name="viewport"]')
    if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover')
  }
} catch { /* ignore */ }
// Safety net: a phone that lays the page out at computer width (e.g. installed from a browser in
// "desktop site" mode) is switched to the phone layout -- page scaled to the real screen, every
// width rule (max-width / min-width) re-evaluated for the phone's width, and width checks in the
// code (matchMedia / innerWidth) answered for the phone.
;(() => {
  try {
    const coarse = window.matchMedia('(pointer: coarse)').matches
    if (!coarse || Math.min(window.screen.width, window.screen.height) > 600) return
    // the screen's width in the CURRENT orientation -- many Android phones report screen.width as
    // the portrait width even when held sideways, so opening the app in landscape used to look like
    // "laid out at computer width" and zoomed everything ~2x (oversized player controls)
    const screenW = () => window.matchMedia('(orientation: landscape)').matches
      ? Math.max(window.screen.width, window.screen.height) : Math.min(window.screen.width, window.screen.height)
    // the browser's own innerWidth (the layout width it chose) -- kept before it's answered for the phone below
    const iwDesc = Object.getOwnPropertyDescriptor(window, 'innerWidth') || Object.getOwnPropertyDescriptor(Window.prototype, 'innerWidth')
    const realIW = () => (iwDesc?.get ? iwDesc.get.call(window) : document.documentElement.clientWidth)
    let sw = screenW()
    const ratio = realIW() / sw
    if (ratio < 1.3) return   // already laid out for the phone
    document.documentElement.classList.add('is-phone', 'forced-phone')
    document.documentElement.style.zoom = String(ratio)
    // width checks in the code
    const origMM = window.matchMedia.bind(window)
    const widthOk = q => q.replace(/\((max|min)-width:\s*(\d+(?:\.\d+)?)px\)/g, (_, k, n) => (k === 'max' ? sw <= +n : sw >= +n) ? '(min-width: 0px)' : '(max-width: 0px)')
    window.matchMedia = q => origMM(widthOk(String(q)))
    Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => sw })
    // width rules in the stylesheets (original text kept, so they can be re-worked after a rotation)
    const origText = new WeakMap()
    const fix = () => {
      for (const sheet of Array.from(document.styleSheets)) {
        let rules; try { rules = sheet.cssRules } catch { continue }
        const walk = list => { for (const r of Array.from(list || [])) { if (r.media && r.cssRules) {
          if (!origText.has(r)) origText.set(r, r.media.mediaText)
          const t = origText.get(r)
          if (/width/.test(t) && !t.includes('/*kc*/')) { try { r.media.mediaText = widthOk(t) } catch { /* */ } }
          walk(r.cssRules)
        } } }
        walk(rules)
      }
    }
    fix(); window.addEventListener('load', fix); setTimeout(fix, 1500)
    // Turning the phone: the screen gets wider / narrower but the browser keeps its computer-width
    // layout -- recalculate the zoom (it used to stay at the portrait value, so landscape was ~2x
    // too big, e.g. the video player's controls), the reported width and the stylesheet rules.
    const refit = () => {
      const w = screenW()
      if (!w) return
      sw = w
      document.documentElement.style.zoom = String(Math.max(1, realIW() / sw))
      fix()
      window.dispatchEvent(new Event('kc-refit')) // anything sized from --kc-vh updates
    }
    window.addEventListener('orientationchange', () => setTimeout(refit, 250))
    window.screen.orientation?.addEventListener?.('change', () => setTimeout(refit, 250))
    window.addEventListener('resize', () => { if (Math.abs(screenW() - sw) > 20) refit() })
  } catch { /* ignore */ }
})()
// The visible screen size in the page's own units (the 'safety net' above zooms the page, which
// makes 100vh / innerHeight come out bigger than the screen) -- pop-ups size themselves with these.
;(() => {
  const set = () => {
    const z = parseFloat(document.documentElement.style.zoom) || 1
    document.documentElement.style.setProperty('--kc-vh', `${window.innerHeight / z / 100}px`)
  }
  set(); window.addEventListener('resize', set); window.visualViewport?.addEventListener('resize', set); window.addEventListener('kc-refit', set)
})()
// keep the browser's "install this app" prompt so the 📲 Install button can use it
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__kcInstallPrompt = e; window.dispatchEvent(new Event('kc-install-ready')) })
ReactDOM.createRoot(document.getElementById('root')).render(<App />)

// Pick up new versions by themselves (Dec 2026): a phone keeps the installed app open in the
// background for days, so fixes never arrived until it was swiped away. When the app comes back
// to the front, it checks whether a newer version has gone live and, if so, reloads into it.
;(function autoUpdate() {
  const current = [...document.querySelectorAll('script[type="module"][src]')].map(s => s.getAttribute('src')).find(src => /\/assets\/index-/.test(src))
  if (!current) return   // local dev
  let checking = false, lastCheck = 0
  async function check() {
    if (checking || Date.now() - lastCheck < 60000) return
    checking = true; lastCheck = Date.now()
    try {
      const html = await (await fetch('/', { cache: 'no-store' })).text()
      const live = (html.match(/\/assets\/index-[^"']+\.js/) || [])[0]
      if (live && live !== current) window.location.reload()
    } catch { /* offline -- try next time */ }
    checking = false
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
  window.addEventListener('focus', check)
})()

// Register a minimal, pass-through service worker -- this exists purely
// to satisfy Chrome/Android's PWA installability requirement (needed for
// the "Add to Home Screen"/install prompt to appear at all). It adds no
// caching or offline behavior, so app updates stay instant with no risk
// of a stale version getting stuck on someone's device.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal if this fails (e.g. unsupported browser) -- the app
      // still works fully in a normal browser tab either way.
    })
  })
}
