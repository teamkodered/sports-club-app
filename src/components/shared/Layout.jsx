import { useState, useEffect, useRef } from 'react'
import JoinConfirmPrompt from './JoinConfirmPrompt.jsx'
import WelcomePackPrompt from './WelcomePack.jsx'
import { useDisplayScale } from '../../lib/displayScale.js'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth.jsx'
import { useFightFootageUpload } from '../../hooks/useFightFootageUpload.jsx'
import { supabase } from '../../lib/supabase.js'

const SIDEBAR_FULL = 220
const SIDEBAR_ICON = 52

export default function Layout() {
  const { profile, isAdmin, isCoach, isLeader, isStaff, role, isAthlete, pageAccess, viewAs, stopViewAs } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // The Session logger (fit2fight) has its own "← Back" button and is
  // meant to be used as a focused, standalone screen -- the mobile
  // hamburger (which opens the full site's sidebar/menu) doesn't belong
  // there and was competing with that Back button in the same corner.
  const hideMobileMenuButton = location.pathname.startsWith('/fit2fight') || location.pathname.startsWith('/boxing-tpt') || location.pathname.startsWith('/kickboxing-tpt')
  const [mobileOpen, setMobileOpen]   = useState(false)
  const [collapsed, setCollapsed]     = useState(false)

  // Android Chrome shows its own native long-press "Open in new tab /
  // Copy link / Share link" menu on any <a> tag, including ones
  // styled to look like plain cards for internal navigation (e.g. the
  // Dashboard's stat cards) -- not useful there, and actively breaks
  // hold-gesture interactions layered on top of them (like hold-to-
  // cycle). -webkit-touch-callout only covers iOS Safari's equivalent,
  // so this handles Android's separately, app-wide, rather than
  // needing this added individually to every card-as-link anywhere.
  useEffect(() => {
    function suppressCardLinkContextMenu(e) {
      if (e.target.closest?.('a.card')) e.preventDefault()
    }
    document.addEventListener('contextmenu', suppressCardLinkContextMenu)
    return () => document.removeEventListener('contextmenu', suppressCardLinkContextMenu)
  }, [])
  const [profileMenu, setProfileMenu] = useState(false)
  const [hovered, setHovered]         = useState(false)
  const [clubName, setClubName]       = useState('KR Centre')
  const [clubEmoji, setClubEmoji]     = useState('🔥')
  const [clubTagline, setClubTagline] = useState('Sports Club Portal')
  const hoverTimer = useRef(null)

  // On desktop: expand is either full (not collapsed) or icon+hover
  // expanded = full sidebar shown
  const expanded = !collapsed || hovered

  // Swipe to open/close on mobile
  useEffect(() => {
    let startX = 0, startY = 0
    const threshold = 60
    function onStart(e) { startX = e.touches[0].clientX; startY = e.touches[0].clientY }
    function onEnd(e) {
      const dx = e.changedTouches[0].clientX - startX
      const dy = e.changedTouches[0].clientY - startY
      // Only treat this as a swipe (not a scroll) if the horizontal
      // movement clearly dominates the vertical movement
      if (Math.abs(dx) < threshold) return
      if (Math.abs(dx) < Math.abs(dy) * 1.5) return
      if (dx > 0 && startX < 40) setMobileOpen(true)
      if (dx < 0) setMobileOpen(false)
    }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchend', onEnd, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchend', onEnd)
    }
  }, [])

  useEffect(() => {
    supabase.from('settings').select('key,value')
      .in('key', ['club_name','club_emoji','club_tagline'])
      .then(({ data }) => {
        if (!data) return
        const m = Object.fromEntries(data.map(r => [r.key, r.value]))
        if (m.club_name)    { setClubName(m.club_name); document.title = m.club_name }
        if (m.club_emoji)   setClubEmoji(m.club_emoji)
        if (m.club_tagline) setClubTagline(m.club_tagline)
      })
  }, [])

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  function handleMouseEnter() {
    clearTimeout(hoverTimer.current)
    if (collapsed) setHovered(true)
  }
  function handleMouseLeave() {
    hoverTimer.current = setTimeout(() => setHovered(false), 200)
  }

  const initials = profile
    ? `${profile.first_name?.[0] || ''}${profile.last_name?.[0] || ''}`.toUpperCase()
    : '?'

  const close = () => setMobileOpen(false)
  const displayScale = useDisplayScale()   // bigger menu on a PC
  const sidebarBase = expanded ? SIDEBAR_FULL : SIDEBAR_ICON
  const sidebarW = sidebarBase * displayScale.menu   // the space it takes on screen

  const NAV_ITEMS = [
    { section: 'Main' },
    { to: '/dashboard',      icon: '🏠', label: 'Dashboard',          page: 'dashboard' },
    { to: '/registers',      icon: '📋', label: 'Registers',          page: 'registers' },
    { to: '/league',         icon: '🏆', label: 'Houses',             page: 'league' },
    { to: '/forms',          icon: '📝', label: 'Forms',              page: 'forms' },
    { to: '/classes',        icon: '🗓️', label: 'Classes',           page: 'classes' },
    { to: '/calendar',       icon: '📆', label: 'Calendar',          page: 'calendar' },
    { to: '/fight-finder',   icon: '🥊', label: 'Fight finder',      page: 'calendar' },
    { to: '/crm',            icon: '💳', label: 'CRM',               page: 'crm' },
    { to: '/students',       icon: '🎽', label: 'Students',           page: 'students' },
    { to: '/athlete-app',    icon: '🎽', label: 'My app' },
    { to: '/athletes',       icon: '🏅', label: 'Athlete profiles',   page: 'athletes' },
    { to: '/media',          icon: '🎬', label: 'Media',              page: 'media' },
    ...(isAdmin ? [
      { section: 'Admin' },
      { to: '/to-do', icon: '✅', label: 'To-do list' },
      { to: '/settings', icon: '⚙️', label: 'Settings' },
    ] : []),
  ]

  return (
    <>
    <JoinConfirmPrompt />
    <WelcomePackPrompt />
    <div className={isStaff ? 'has-bottom-bar' : undefined} style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-tertiary)' }}>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 29 }} />
      )}

      {/* Sidebar */}
      <aside
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`app-sidebar${mobileOpen ? ' sidebar-open' : ''}`}
        style={{
          width: sidebarBase,
          minWidth: sidebarBase,
          zoom: displayScale.menu,   // everything in the menu drawn bigger on a PC
          background: 'var(--bg)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
          position: 'fixed',
          top: 0, left: 0,
          height: `${100 / displayScale.menu}vh`,
          zIndex: 30,
          overflowX: 'hidden',
          overflowY: 'auto',
          transition: 'width 0.2s ease',
        }}
      >
        {/* Header */}
        <div style={{
          padding: expanded ? '12px 16px' : '12px 8px',
          borderBottom: '1px solid var(--border)',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: expanded ? 'space-between' : 'center',
          minHeight: 64,
        }}>
          {expanded ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              <img src="/kr-logo.png" alt="KR" style={{ height: 32, width: 32, objectFit: 'contain', flexShrink: 0, filter: 'var(--logo-filter)' }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{clubName}</div>
                <div style={{ fontSize: 10, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>{clubTagline}</div>
              </div>
            </div>
          ) : (
            <img src="/kr-logo.png" alt="KR" style={{ height: 30, width: 30, objectFit: 'contain', filter: 'var(--logo-filter)' }} />
          )}

          {/* Collapse / expand button — only on desktop */}
          {expanded && (
            <button
              onClick={() => { setCollapsed(v => !v); setHovered(false) }}
              title="Collapse sidebar"
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--text-tertiary)', fontSize: 16, padding: '2px 4px',
                flexShrink: 0, lineHeight: 1,
              }}
              className="desktop-only"
            >✕</button>
          )}
        </div>

        {/* Nav items */}
        <nav style={{ flex: 1, padding: expanded ? 8 : '8px 4px', overflowY: 'auto' }}>
          {NAV_ITEMS.filter(item => {
              if (item.page) return pageAccess(item.page) !== 'none'   // per-person access (Settings -> Team)
              if (!item.roles) return true
              return item.roles.includes(role)
            }).map((item, i) => {
            if (item.section) {
              if (!expanded) return null
              return (
                <div key={i} style={{
                  fontSize: 10, fontWeight: 600, color: 'var(--text-tertiary)',
                  padding: '10px 10px 4px', letterSpacing: '0.06em', textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                }}>{item.section}</div>
              )
            }
            return (
              <NavLink key={item.to} to={item.to} onClick={close}
                title={!expanded ? item.label : undefined}
                style={({ isActive }) => ({
                  display: 'flex',
                  alignItems: 'center',
                  gap: expanded ? 8 : 0,
                  justifyContent: expanded ? 'flex-start' : 'center',
                  padding: expanded ? '7px 10px' : '9px 0',
                  borderRadius: 'var(--radius)',
                  fontSize: 13,
                  color: isActive ? 'var(--text)' : 'var(--text-secondary)',
                  background: isActive ? 'var(--bg-secondary)' : 'transparent',
                  fontWeight: isActive ? 500 : 400,
                  marginBottom: 2,
                  textDecoration: 'none',
                  transition: 'all 0.1s',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                })}>
                <span style={{ fontSize: 16, flexShrink: 0 }}>{item.icon}</span>
                {expanded && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
              </NavLink>
            )
          })}
          <button type="button" onClick={() => { close && close(); handleLogout() }} title="Sign out"
            style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', marginTop: 8, padding: expanded ? '9px 12px' : '9px 0', justifyContent: expanded ? 'flex-start' : 'center', border: 'none', borderTop: '1px solid var(--border)', background: 'none', color: '#e24b4a', fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-sans)' }}>
            <span>↩</span>{expanded && <span>Sign out</span>}
          </button>
        </nav>

        {/* Profile footer */}
        <div style={{
          padding: expanded ? 12 : '12px 4px',
          borderTop: '1px solid var(--border)',
          flexShrink: 0,
          position: 'relative',
        }}>
          <button onClick={() => setProfileMenu(v => !v)} style={{
            display: 'flex', alignItems: 'center',
            gap: expanded ? 8 : 0,
            justifyContent: expanded ? 'flex-start' : 'center',
            width: '100%', background: 'none', border: 'none',
            cursor: 'pointer', padding: 0, textAlign: 'left',
          }}>
            <div className="avatar" style={{ width: 32, height: 32, fontSize: 11, flexShrink: 0 }}>{initials}</div>
            {expanded && (
              <>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text)' }}>
                    {profile ? `${profile.first_name} ${profile.last_name}` : '…'}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textTransform: 'capitalize' }}>{profile?.role || 'member'}</div>
                </div>
                <span style={{ fontSize: 10, color: 'var(--text-tertiary)', flexShrink: 0 }}>▲</span>
              </>
            )}
          </button>

          {profileMenu && (
            <div style={{
              position: 'absolute',
              bottom: '100%',
              left: expanded ? 8 : 4,
              right: expanded ? 8 : 4,
              marginBottom: 4,
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              boxShadow: '0 -4px 24px rgba(0,0,0,0.12)',
              zIndex: 40,
              overflow: 'hidden',
              minWidth: 160,
            }}>
              {[
                { to: '/profile',      icon: '👤', label: 'My profile' },
                { to: '/my-dashboard', icon: '🎽', label: 'My dashboard' },
                ...(isAdmin ? [{ to: '/settings', icon: '⚙️', label: 'Settings' }] : []),
              ].map(item => (
                <NavLink key={item.to} to={item.to} onClick={() => { setProfileMenu(false); close() }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '10px 14px', fontSize: 13,
                    color: 'var(--text)', textDecoration: 'none',
                    borderBottom: '1px solid var(--border)',
                  }}>
                  {item.icon} {item.label}
                </NavLink>
              ))}
              <button onClick={() => { setProfileMenu(false); handleLogout() }} style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '10px 14px', fontSize: 13, color: '#e24b4a',
                background: 'none', border: 'none', cursor: 'pointer',
                width: '100%', textAlign: 'left', fontFamily: 'var(--font-sans)',
              }}>↩ Sign out</button>
            </div>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main className="app-main" style={{
        flex: 1,
        padding: '24px 28px',
        minWidth: 0,
        marginLeft: sidebarW,
        transition: 'margin-left 0.2s ease',
      }}>
        {viewAs && (
          <div className="kc-viewas" role="status">
            <span>👁 Viewing as <b>{viewAs.name || 'team member'}</b> ({viewAs.role === 'head_coach' ? 'Head Coach' : viewAs.role}) — menus, pages and student lists as they see them</span>
            <button type="button" onClick={stopViewAs}>Exit</button>
          </div>
        )}
        {/* PC: every page drawn bigger (same step-up as the registers); the register and students list
            already scale themselves, so they're left as they are */}
        <div style={{ zoom: /^\/(registers|students)/.test(location.pathname) ? 1 : displayScale.page }}>
          <Outlet />
        </div>
      </main>

      {/* 📱 Phone bottom bar (staff): the four most-used pages + More (opens the full menu, so every page stays one tap away) */}
      {isStaff && (
        <nav className="kc-bottom-bar" aria-label="Main">
          {[['/dashboard', 'Home', 'dashboard', '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'],
            ['/registers', 'Registers', 'registers', '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>'],
            ['/students', 'Students', 'students', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'],
            ['/crm', 'CRM', 'crm', '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/>']]
            .filter(([, , page]) => pageAccess(page) !== 'none')
            .map(([to, label, , icon]) => (
              <NavLink key={to} to={to} onClick={close} className={({ isActive }) => `kc-bb-item${isActive ? ' on' : ''}`}>
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: icon }} />
                <span>{label}</span>
              </NavLink>
            ))}
          <button type="button" className={`kc-bb-item${mobileOpen ? ' on' : ''}`} onClick={() => setMobileOpen(v => !v)} aria-label="More pages">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>
            <span>More</span>
          </button>
        </nav>
      )}

      {/* Mobile hamburger */}
      {!hideMobileMenuButton && (
        <button onClick={() => setMobileOpen(v => !v)} className="app-menu-btn" style={{
          // clear of the iPhone notch / status bar (installed app draws under it)
          position: 'fixed', top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))',
          background: 'var(--text)', color: 'var(--bg)',
          border: 'none', borderRadius: 8,
          width: 40, height: 40, fontSize: 18,
          zIndex: 28, cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>☰</button>
      )}

      <FightFootageUploadIndicator />

    </div>
    </>
  )
}

// A small floating banner visible on any page while a View IT upload
// is in progress -- since the upload itself now lives in a context at
// the app root (not tied to the ViewIt page's own lifetime), this is
// what lets someone navigate elsewhere and still see it's still going.
function FightFootageUploadIndicator() {
  const ctx = useFightFootageUpload()
  const upload = ctx?.upload
  if (!upload) return null
  return (
    <div style={{
      position: 'fixed', bottom: 16, right: 16, zIndex: 40, maxWidth: 300,
      background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
      padding: '10px 14px', boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {upload.status === 'error' ? '⚠️ Upload failed' : upload.status === 'done' ? `✅ Uploaded${upload.total > 1 ? ` ${upload.total} files` : ''}` : `⬆️ ${upload.total > 1 ? `(${upload.current}/${upload.total}) ` : ''}${upload.title || 'Uploading…'}`}
        </span>
        {(upload.status === 'error' || upload.status === 'done') && (
          <button onClick={ctx.dismissUpload} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: 'var(--text-secondary)' }}>✕</button>
        )}
      </div>
      {upload.status === 'uploading' && (
        <div style={{ height: 5, background: 'var(--bg-secondary)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ width: `${upload.progress}%`, height: '100%', background: '#378ADD', transition: 'width 0.2s' }} />
        </div>
      )}
      {upload.status === 'processing' && <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Finishing up…</p>}
      {upload.status === 'uploading' && upload.note && <p style={{ fontSize: 11, color: upload.note.startsWith('⏸') ? '#EF9F27' : 'var(--text-secondary)', marginTop: 4 }}>{upload.note}</p>}
      {upload.status === 'uploading' && !upload.note && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>Keeps going while you use the rest of the app</p>}
      {ctx.queued > 0 && <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>+{ctx.queued} more queued</p>}
      {upload.status === 'error' && <p style={{ fontSize: 11, color: '#E24B4A' }}>{upload.error}</p>}
    </div>
  )
}
