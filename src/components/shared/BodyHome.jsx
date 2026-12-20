import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// New athlete home (Nov 2026): a boxer figure that fills with each section's colour as the week's
// progress grows, and a column of square section buttons. A square opens that section exactly as the
// old section tiles did (the section's own tile button is pressed), so every question, graph, result,
// PDP list and focus picker is unchanged -- the open section slides out of the square, then down;
// closing plays it backwards. Tiles for closed sections are hidden while this is on (CSS: .kc-bh).
// Where the arms (and gloves) end and the torso / shorts start, worked out from both figures -- the arms
// curve in and the shorts sit partly under the gloves, so straight lines coloured bits of the wrong section
// (e.g. the shorts' sides in Physical yellow). [y, distance in from that side's edge], in % of the figure.
const EDGE_L = [[20, 28], [30, 28], [32, 26.8], [34, 25], [36, 25.5], [38, 25], [39, 27], [44, 27], [50, 25.5], [52, 25.3], [55, 24], [57, 22.3], [59, 20.5], [62, 20.5]]
const EDGE_R = [[20, 28.5], [30, 28.5], [32, 27], [34, 25.5], [36, 26.8], [38, 26.2], [39, 27], [44, 27], [50, 25.5], [52, 26.4], [55, 25.1], [57, 23.7], [59, 21.7], [62, 21.7]]
const L = EDGE_L.map(([y, d]) => [d, y]), R = EDGE_R.map(([y, d]) => [100 - d, y])
const upTo = (pts, a, b) => pts.filter(([, y]) => y >= a && y <= b)
const ARM_L = [[0, 20], ...L, [0, 62]]
const ARM_R = [[100, 20], ...R, [100, 62]]
const TORSO = [[25.5, 17], [74.5, 17], [74.5, 20], ...upTo(R, 20, 39), ...upTo(L, 20, 39).reverse(), [25.5, 20]]
const SHORTS = [...upTo(L, 39, 62), ...upTo(R, 39, 62).reverse()]
// a region's shape as a CSS clip-path, in the region's own box
const clipOf = ([x, y, w, h, pts]) => pts ? `polygon(${pts.map(([px, py]) => `${((px - x) / w * 100).toFixed(2)}% ${((py - y) / h * 100).toFixed(2)}%`).join(', ')})` : undefined
const SECS = [
  { key: 'technique', tile: 'neon-bl',     label: 'Technical',  colour: '#2F6BFF', icon: '/logos/neon/technical.png',  fields: ['techniques'],
    regions: [[20.5, 39, 57.8, 23, SHORTS], [18, 62, 64, 34]] },
  { key: 'mentality', tile: 'neon-tl',     label: 'Mentality',  colour: '#22B14C', icon: '/logos/neon/mentality.png',  fields: ['mentality_log'],
    regions: [[34, 0, 16, 17]] },
  { key: 'tactical',  tile: 'neon-tr',     label: 'Tactical',   colour: '#FF2A2A', icon: '/logos/neon/tactical.png',   fields: ['tactical'],
    regions: [[50, 0, 16, 17]] },
  { key: 'wellbeing', tile: 'neon-bottom', label: 'Foundation', colour: '#C93BFF', icon: '/logos/neon/foundation.png', fields: ['wellbeing'],
    regions: [[25, 17, 50, 22, TORSO]] },   // torso only (no strip along the feet)
  { key: 'physical',  tile: 'neon-br',     label: 'Physical',   colour: '#E6B800', icon: '/logos/neon/physical.png',   fields: ['running', 'watt_bike', 'bodyweight', 'stretch_flows', 'snc', 'other_session'],
    regions: [[0, 20, 28, 42, ARM_L], [71.5, 20, 28.5, 42, ARM_R]] },
]
const has = v => Array.isArray(v) ? v.length > 0 : (v && typeof v === 'object' ? Object.values(v).some(x => x !== '' && x != null && x !== false && !(Array.isArray(x) && !x.length)) : !!v)
// Did this day's log have something for this section? Matches the sections in the app:
// Video analysis is a Tactical question (saved with the mentality answers), Tests are Physical,
// and sleep pulled in from a wearable only counts once the athlete confirms it.
const secHas = (s, w) => {
  if (s.key === 'mentality') return Object.entries(w.mentality_log || {}).some(([k, v]) => k !== 'videoAnalysis' && has(v))
  if (s.key === 'tactical') return has(w.tactical) || has(w.mentality_log?.videoAnalysis?.entries)
  if (s.key === 'wellbeing') return Object.entries(w.wellbeing || {}).some(([k, v]) => !(k === 'sleep' && v?.unconfirmed) && has(v))
  if (s.key === 'physical') return [...s.fields, 'test'].some(f => has(w[f]))
  return s.fields.some(f => has(w[f]))
}
const tileEl = s => document.querySelector(`.neon-pillar.${s.tile}`)

export default function BodyHome({ sessions = [], gender, openKey, targetFill = null }) {
  // Typing in a box inside a section: once the keyboard is up, bring the box into the visible part of the screen
  // (iPhones / Android don't always do it for boxes in the floating section)
  useEffect(() => {
    const onFocus = e => {
      const el = e.target
      if (!el?.matches?.('input, textarea') || !el.closest('.neon-home')) return
      setTimeout(() => {
        const vv = window.visualViewport, r = el.getBoundingClientRect()
        const visBottom = vv ? vv.offsetTop + vv.height : window.innerHeight
        if (r.bottom > visBottom - 16 || r.top < (vv ? vv.offsetTop : 0) + 16) window.scrollTo({ top: window.scrollY + r.top - (vv ? vv.offsetTop : 0) - (vv ? vv.height : window.innerHeight) * 0.35, behavior: 'smooth' })
      }, 380)
    }
    document.addEventListener('focusin', onFocus)
    return () => document.removeEventListener('focusin', onFocus)
  }, [])
  // Physical cards (SNC, Stretch flows, Tests…) and other buttons that open something new inside a section:
  // whatever opens is brought into view (its top near the top of the screen) if it would be off screen
  useEffect(() => {
    const onClick = e => {
      const b = e.target.closest?.('.neon-home button, .neon-home [role="button"], .neon-home .neon-module')
      if (!b || !e.isTrusted || e.target.closest('.kc-bh-rail, .neon-q, .kc-bh-hd, input, textarea, select, .kc-bh-openwrap .neon-module, .kc-stepper, .kc-preset-row, [data-noscroll]')) return
      if (Date.now() - (window.__kcNavAt || 0) < 1600) return   // the app is already scrolling somewhere (✓ Do it)
      const bTop = b.getBoundingClientRect().top   // Physical cards: slid up by the panel's own handler
      const wrap = b.closest('.kc-bh-openwrap') || b.closest('.neon-pillar')?.parentElement
      if (!wrap) return
      const added = []
      const mo = new MutationObserver(list => { for (const r of list) for (const n of r.addedNodes) if (n.nodeType === 1) added.push(n) })
      mo.observe(wrap, { childList: true, subtree: true })
      setTimeout(() => {
        mo.disconnect()
        // only something new that opened BELOW the pressed button (not toasts / pop-ups, not a list that just grew above it)
        const vis = added.filter(n => n.isConnected && n.offsetHeight > 80 && getComputedStyle(n).position !== 'fixed' && !n.closest('[role="dialog"], [role="status"]') && n.getBoundingClientRect().top >= bTop - 4)
        if (!vis.length) return
        vis.sort((a, c) => a.getBoundingClientRect().top - c.getBoundingClientRect().top)
        const r = vis[0].getBoundingClientRect(), vh = window.innerHeight
        if (r.top < 60 || r.top > vh * 0.55) window.scrollTo({ top: window.scrollY + r.top - 80, behavior: 'smooth' })
      }, 380)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
  // A question open: swipe left / right on the section header or the question's card to go to the next / previous
  // question in that set (the folded-away ones are skipped unless '▼ Other questions' is showing them)
  useEffect(() => {
    let x0 = null, y0 = null, from = null
    const down = e => {
      const t = e.touches?.[0]; if (!t) return
      // anywhere in the open section (header, question card, the panel's empty space) -- but not where sideways
      // swiping already does something (option / card swipe rows, inputs, sliders)
      const el = e.target.closest?.('.kc-bh-hd, .kc-bh-openwrap, .neon-q.is-active, .neon-qpanel')
      // the open question's card + panel sit INSIDE the cards' swipe row, so only skip the parts that scroll sideways themselves
      const own = e.target.closest('.kc-bh-hd, .neon-q.is-active, .neon-qpanel')
      if (!el || e.target.closest('.opt-swipe, input, textarea, select, [data-noswipe], .neon-run-carousel') || (!own && e.target.closest('.q-swipe'))) { x0 = null; return }
      if (!document.querySelector('.neon-q.is-active')) { x0 = null; return }
      x0 = t.clientX; y0 = t.clientY; lx = x0; ly = y0; from = el
    }
    let lx = 0, ly = 0
    const move = e => { const t = e.touches?.[0]; if (t) { lx = t.clientX; ly = t.clientY } }
    const up = e => {
      if (x0 == null) return
      const t = e.changedTouches?.[0] || { clientX: lx, clientY: ly }
      const dx = t.clientX - x0, dy = t.clientY - y0; x0 = null
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      const active = (from.classList.contains('neon-q') && from.classList.contains('is-active')) ? from : (from.closest('.kc-bh-openwrap')?.querySelector('.neon-q.is-active') || document.querySelector('.neon-q.is-active')); if (!active) return
      const box = active.parentElement, showAll = box.classList.contains('kc-show-all')
      let list = [...box.querySelectorAll(':scope > .neon-q')]
      if (list.length < 2) list = [...(active.closest('.kc-bh-openwrap, .neon-pillar-quad > div, .neon-foundation-wrap') || box).querySelectorAll('.neon-q')]   // open card shown outside its grid
      list = list.filter(q => q === active || showAll || !(q.classList.contains('is-greyed') || q.classList.contains('is-always')))
      const i = list.indexOf(active), next = list[i + (dx < 0 ? 1 : -1)]
      if (next) { e.preventDefault?.(); next.click() }
    }
    document.addEventListener('touchstart', down, { passive: true, capture: true })
    document.addEventListener('touchmove', move, { passive: true, capture: true })
    document.addEventListener('touchend', up, { capture: true })
    document.addEventListener('touchcancel', up, { capture: true })
    return () => { for (const [ev, fn] of [['touchstart', down], ['touchmove', move], ['touchend', up], ['touchcancel', up]]) document.removeEventListener(ev, fn, { capture: true }) }
  }, [])
  // A question opened inside a section: if it (and what opens under it) is off screen, scroll just enough to show it
  useEffect(() => {
    const onClick = e => {
      const q = e.target.closest?.('.neon-home .neon-q, .neon-home .neon-run-btn')
      if (!q || e.target.closest('.kc-bh-rail')) return
      if (Date.now() - (window.__kcNavAt || 0) < 1600) return   // ✓ Do it does its own (single) scroll
      setTimeout(() => {
        const el = q.isConnected ? q : document.querySelector('.neon-home .neon-q.is-active')
        if (!el || !(el.classList.contains('is-active') || el.classList.contains('on') || el.classList.contains('is-on') || el.getAttribute('aria-expanded') === 'true')) return   // only when it OPENED
        const r = el.getBoundingClientRect(), vh = window.innerHeight
        if (r.top < 60 || r.top > vh * 0.45) window.scrollTo({ top: window.scrollY + r.top - 80, behavior: 'smooth' })
      }, 320)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
  const [busy, setBusy] = useState(false)
  useEffect(() => { document.body.classList.add('kc-bh'); return () => document.body.classList.remove('kc-bh', 'kc-bh-open') }, [])
  useEffect(() => {
    for (const s of SECS) {
      const w = tileEl(s)?.parentElement; if (!w) continue
      w.classList.toggle('kc-bh-hide', s.key !== openKey)
      w.classList.toggle('kc-bh-openwrap', s.key === openKey)
    }
  })
  useEffect(() => {
    document.body.classList.toggle('kc-bh-open', !!openKey)
    const i = SECS.findIndex(x => x.key === openKey)
    if (i >= 0) { document.body.style.setProperty('--kc-bh-top', `${i * 62}px`); document.body.style.setProperty('--kc-bh-c', SECS[i].colour) }
  }, [openKey])

  // this MONTH's progress per section (fills over the month, resets on the 1st):
  // % of the coach's targets for that section (targetFill, scaled to the month). A section with no coach
  // target falls back to days with something logged, out of 5 a week across the month.
  const tfKey = JSON.stringify(targetFill || {})
  const prog = useMemo(() => {
    const now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7)); mon.setHours(0, 0, 0, 0)
    const first = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    const monthList = (sessions || []).filter(s => s.session_date >= first)
    const from = mon.toISOString().split('T')[0]
    const week = (sessions || []).filter(s => s.session_date >= from)
    const out = {}, days = {}, basis = {}
    for (const s of SECS) {
      const hit = week.filter(w => secHas(s, w))
      const tf = targetFill?.[s.key]
      if (tf && tf.target > 0) { out[s.key] = Math.min(1, tf.done / tf.target); basis[s.key] = 'target' }
      else { out[s.key] = Math.min(1, new Set(monthList.filter(w => secHas(s, w)).map(w => w.session_date)).size / (dim / 7 * 5)); basis[s.key] = 'days' }
      days[s.key] = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(mon); d.setDate(mon.getDate() + i); const k = d.toISOString().split('T')[0]; return hit.some(w => w.session_date === k) })
    }
    out.__days = days
    out.__basis = basis
    return out
  }, [sessions, tfKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const overall = Math.round(SECS.reduce((a, s) => a + prog[s.key], 0) / SECS.length * 100)

  // 🔥 streaks + best month per section. A month's % = days with something logged in that section, out of
  // 5 a week (the same target as the week bars). Hit STREAK_PCT in a month and the streak goes up; miss a
  // month and it resets. Best month = the highest month so far. The normal monthly reset is unchanged.
  const STREAK_PCT = 60
  const monthly = useMemo(() => {
    const out = {}
    const now = new Date(), curKey = now.toISOString().slice(0, 7)
    for (const s of SECS) {
      const byMonth = {}
      ;(sessions || []).forEach(w => { if (secHas(s, w)) (byMonth[String(w.session_date).slice(0, 7)] ||= new Set()).add(w.session_date) })
      const pctOf = mk => { const [y, m] = mk.split('-').map(Number), dim = new Date(y, m, 0).getDate(); return Math.min(100, Math.round(((byMonth[mk]?.size || 0) / (dim / 7 * 5)) * 100)) }
      // streak: completed months back from last month, plus this month once it's reached the mark
      let streak = 0
      const d = new Date(now.getFullYear(), now.getMonth() - 1, 15)
      for (let i = 0; i < 36; i++) { const mk = d.toISOString().slice(0, 7); if (pctOf(mk) >= STREAK_PCT) { streak++; d.setMonth(d.getMonth() - 1) } else break }
      const thisPct = pctOf(curKey)
      if (thisPct >= STREAK_PCT) streak++
      let best = null
      Object.keys(byMonth).forEach(mk => { const p = pctOf(mk); if (p > 0 && (!best || p > best.pct)) best = { pct: p, month: mk } })
      out[s.key] = { streak, best, thisPct }
    }
    return out
  }, [sessions])
  const monLabel = mk => new Date(mk + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'short' })

  // like the mockup: the section comes out of its square (slides out, then down); closing plays it
  // backwards (slides up, then in) before the section's own tile is pressed to shut it
  // the page must not move when a square is pressed: the old section code scrolls to the section it
  // opens / closes, so scrolling is held still for a moment around each press
  const holdScroll = () => {
    if (window.__kcHold) return
    const st = window.scrollTo, siv = Element.prototype.scrollIntoView
    window.__kcHold = true; window.scrollTo = () => {}; Element.prototype.scrollIntoView = function () {}
    // only while the slide plays (was 1.3 s, which let late scrolls through afterwards); our own scroll uses nativeScroll
    setTimeout(() => { window.scrollTo = st; Element.prototype.scrollIntoView = siv; window.__kcHold = false }, 700)
  }
  // which section was open when the finger went down (the page's tap-outside handler can shut it
  // before the click arrives -- so the click must not read that as "nothing open" and reopen it)
  const downOpen = useRef(null)
  const press = () => { downOpen.current = openKey; holdScroll() }
  // Opening a section: go STRAIGHT to the same place every time -- the Sessions / Results / PDP tiles at the top of the
  // screen, squares + figure + the section below them. Runs at the press (not after the slide), with the browser's own
  // scroll (the page's scroll guard is on during a press), so there's no open-then-scroll or down-then-up.
  useEffect(() => { try { const old = window.history.scrollRestoration; window.history.scrollRestoration = 'manual'; return () => { window.history.scrollRestoration = old } } catch { return undefined } }, [])
  const nativeScroll = useRef(typeof window !== 'undefined' ? window.scrollTo.bind(window) : null)
  // Each section has its OWN fixed place (Dec 2026): the page sits with the Sessions / Results / PDP tiles at the top,
  // unless that would leave the section's square (where it slides out) low on the screen -- then the square goes
  // near the top instead. Worked out from the page, not from where you happen to be, so it's the same every time.
  const showSection = s => {
    if (Date.now() - (window.__kcNavAt || 0) < 1600) return   // ✓ Do it: one scroll straight to the question, no stop at the top first
    const tiles = document.querySelector('.neon-stat')
    if (!tiles) return
    const y = window.scrollY, vh = window.innerHeight
    const statsTop = y + tiles.getBoundingClientRect().top - 12
    const i = Math.max(0, SECS.findIndex(x => x.key === s?.key))
    const sq = document.querySelectorAll('.kc-bh-rail .kc-bh-sq')[i]
    const sqTop = sq ? y + sq.getBoundingClientRect().top : statsTop
    const top = Math.max(0, (sqTop - statsTop) > vh * 0.45 ? sqTop - 90 : statsTop)
    if (Math.abs(top - y) > 4) nativeScroll.current?.({ top, behavior: 'smooth' })
  }
  // hold the page's height while a section closes / swaps, so it never gets shorter and snaps up to the header
  const holdHeight = ms => {
    const home = document.querySelector('.neon-home'); if (!home) return
    home.style.minHeight = `${home.offsetHeight}px`
    clearTimeout(holdHeight.t); holdHeight.t = setTimeout(() => { home.style.minHeight = '' }, ms)
  }
  const open = s => {
    if (busy) return
    const was = downOpen.current ?? openKey
    downOpen.current = null
    const cur = SECS.find(x => x.key === was)
    if (!cur) { if (!tileEl(s)?.classList.contains('is-open')) { showSection(s); tileEl(s)?.click() } return }
    const wrap = tileEl(cur)?.parentElement
    const swap = cur.key !== s.key
    holdHeight(swap ? 1200 : 700)
    if (swap) showSection(s)
    setBusy(true); wrap?.classList.add('kc-closing')
    setTimeout(() => {
      wrap?.classList.remove('kc-closing')
      if (tileEl(cur)?.classList.contains('is-open')) tileEl(cur).click()
      if (swap && !tileEl(s)?.classList.contains('is-open')) tileEl(s)?.click()   // straight on: no pause between the two slides
      setBusy(false)
    }, 300)
  }
  // tapping off the open section (anywhere else on the page) also plays the closing slide:
  // catch the tap before the page's own tap-outside handler snaps it shut
  useEffect(() => {
    const cur = SECS.find(x => x.key === openKey)
    if (!cur) return
    const onDown = e => {
      const wrap = tileEl(cur)?.parentElement, t = e.target
      if (!wrap || wrap.contains(t) || t.closest?.('.kc-bh-rail, .kc-bh-figw, [role="dialog"], [aria-modal="true"], [role="status"], .kc-keep-open')) return
      e.stopPropagation()
      // the tap only closes the open section -- swallow the click that follows so nothing behind it gets pressed
      const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); window.removeEventListener('click', swallow, true) }
      window.addEventListener('click', swallow, true)
      setTimeout(() => window.removeEventListener('click', swallow, true), 700)
      downOpen.current = cur.key; holdScroll(); open(cur)
    }
    window.addEventListener('mousedown', onDown, true)
    return () => window.removeEventListener('mousedown', onDown, true)
  }, [openKey, busy])
  const [slots, setSlots] = useState(null)
  useEffect(() => {
    const s = SECS.find(x => x.key === openKey)
    if (!s) { setSlots(null); return }
    const tile = tileEl(s), wrap = tile?.parentElement
    if (!wrap) return
    const head = document.createElement('div'); head.className = 'kc-bh-head'
    const foot = document.createElement('div'); foot.className = 'kc-bh-foot'
    wrap.insertBefore(head, wrap.firstChild); wrap.appendChild(foot)
    // read what the old header showed (points, quote, its VIEW button) so nothing is lost
    const pts = tile.querySelector('.neon-sec-pts')?.textContent || ''
    const quoteEl = [...tile.querySelectorAll('*')].filter(e => /^[“"]/.test((e.textContent || '').trim()) && e.children.length <= 2).pop()
    const viewEl = [...tile.querySelectorAll('*')].find(e => /VIEW$/i.test((e.textContent || '').trim()) && (e.textContent || '').trim().length < 14)
    setSlots({ head, foot, pts, quote: quoteEl?.textContent?.trim() || '', viewEl })
    const rail = document.querySelector('.kc-bh-rail'), host = rail?.parentElement
    if (rail && host) {
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
      const i = SECS.findIndex(x => x.key === openKey)
      const top = rail.getBoundingClientRect().top - host.getBoundingClientRect().top + i * 62   // level with its own square (slides out of it)
      wrap.classList.add('kc-bh-float'); wrap.style.top = `${Math.max(0, top)}px`
    }
    // opening a question: bring the panel's header to the top of the screen so the question sits right under it
    const shownModules = () => [...wrap.querySelectorAll('.neon-module')].filter(m => m.offsetParent !== null).length
    const onQ = ev => {
      // Physical's cards (Running, Watt bike, Bodyweight, Stretch flows, S&C, Tests…) are .neon-module, not .neon-q:
      // opening one hides the others -- treat that like opening a question and slide the panel up the same way
      const mod = ev.target.closest?.('.neon-module')
      if (mod && wrap.contains(mod)) {
        const before = shownModules()
        setTimeout(() => {
          if (shownModules() >= before) return   // nothing opened (e.g. went back to all the cards)
          if (Date.now() - (window.__kcNavAt || 0) < 1600) return   // ✓ Do it is scrolling there itself
          const y = wrap.getBoundingClientRect().top + window.scrollY - 8
          if (Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: y, behavior: 'smooth' })
        }, 320)
        return
      }
      if (!ev.target.closest?.('.neon-q')) return
      setTimeout(() => {
        if (!wrap.querySelector('.neon-q.is-active')) return
        if (Date.now() - (window.__kcNavAt || 0) < 1600) return   // ✓ Do it is scrolling there itself
        const y = wrap.getBoundingClientRect().top + window.scrollY - 8
        if (Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: y, behavior: 'smooth' })
      }, 320)
    }
    wrap.addEventListener('click', onQ)
    // The floating section sits ON TOP of the page, so it doesn't make the page longer. Low sections (Physical) ran past
    // the end of the page -- there was nothing left to scroll, so they couldn't slide up. Keep enough room under the
    // page for the open section to reach the top of the screen and be read to its end.
    // A spacer at the very end of the page (outside every box that could clip it) gives the open section room to
    // slide up to the top of the screen and be read to its end -- the low sections (Physical) ran out of page.
    let room = document.getElementById('kc-bh-room')
    if (!room) { room = document.createElement('div'); room.id = 'kc-bh-room'; room.setAttribute('aria-hidden', 'true'); document.body.appendChild(room) }
    let lastH = 0
    const fitRoom = (shrinkCheck = false) => {
      if (!wrap.isConnected || !room) return
      const y = window.scrollY, vh = window.innerHeight
      const r = wrap.getBoundingClientRect()
      const cur = room.offsetHeight
      const docEnd = document.documentElement.scrollHeight - cur                 // where the page ends without the spacer
      // never shorter than where the screen is now: closing a question shrinks the panel, and a page that suddenly got
      // shorter made the browser jump down to the figure / Check in (Dec 2026 fix)
      const need = Math.max(y + r.top - 8 + vh, y + r.bottom + vh * 0.45, y + vh)
      const next = Math.max(0, Math.ceil(need - docEnd))
      if (Math.abs(next - cur) > 2) room.style.height = `${next}px`
      // the panel shrank and is now mostly above the screen -> glide back up to its header
      const shrank = shrinkCheck === true && lastH && r.height < lastH - 40; lastH = r.height
      if (shrank && r.bottom < vh * 0.35 && r.top < 0 && Date.now() - (window.__kcNavAt || 0) > 1600) window.scrollTo({ top: y + r.top - 8, behavior: 'smooth' })
    }
    let fitRaf = 0
    const onScrollFit = () => { if (!fitRaf) fitRaf = requestAnimationFrame(() => { fitRaf = 0; fitRoom() }) }   // let the spare room go once scrolled back up
    fitRoom()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => fitRoom(true)) : null
    ro?.observe(wrap); window.addEventListener('resize', fitRoom); window.addEventListener('scroll', onScrollFit, { passive: true })
    return () => { wrap.removeEventListener('click', onQ); ro?.disconnect(); window.removeEventListener('resize', fitRoom); window.removeEventListener('scroll', onScrollFit); cancelAnimationFrame(fitRaf); setTimeout(() => {
      if (document.body.classList.contains('kc-bh-open') || !room) return
      // section closed: glide back to the figure first, THEN drop the spare room (dropping it first made the page jump)
      const rail = document.querySelector('.kc-bh-rail'), docEnd = document.documentElement.scrollHeight - room.offsetHeight
      if (rail && window.scrollY + window.innerHeight > docEnd) { window.scrollTo({ top: Math.max(0, rail.getBoundingClientRect().top + window.scrollY - 90), behavior: 'smooth' }); setTimeout(() => { if (!document.body.classList.contains('kc-bh-open')) room.style.height = '0px' }, 650) }
      else room.style.height = '0px'
    }, 250); head.remove(); foot.remove(); wrap.classList.remove('kc-bh-float'); wrap.style.top = '' }
  }, [openKey])
  const cur = SECS.find(x => x.key === openKey)
  const portals = cur && slots ? (
    <>
      {createPortal(
        <div className="kc-bh-hd" style={{ '--c': cur.colour, cursor: 'pointer' }} role="button" aria-label={`Close ${cur.label}`}
          onPointerDown={press} onClick={() => { const q = tileEl(cur)?.parentElement?.querySelector('.neon-q.is-active'); if (q) { q.click(); return } const ev = new CustomEvent('kc-section-back', { detail: { sec: cur.key, handled: false } }); window.dispatchEvent(ev); if (!ev.detail.handled) open(cur) }} title="Tap to go back">
          <div className="kc-bh-hrow"><img src={cur.icon} alt="" /><b>{cur.label}</b><span>{slots.pts}</span></div>
          <div className="kc-bh-hrow2">
            {slots.viewEl && <button type="button" className="kc-bh-chip" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); slots.viewEl.click() }}>📈 VIEW</button>}
            {/* "THIS WEEK · n done" removed -- the bars underneath show it */}
            {monthly[cur.key]?.streak > 0 && <span className="kc-bh-streak">🔥 {monthly[cur.key].streak} month{monthly[cur.key].streak === 1 ? '' : 's'}</span>}
            {monthly[cur.key]?.best && <span className="kc-bh-best">🏆 Best {monthly[cur.key].best.pct}% ({monLabel(monthly[cur.key].best.month)})</span>}
          </div>
          {/* charges left to right: one bar lit for each day logged this week (not tied to which weekday) */}
          <div className="kc-bh-week">{(() => { const days = prog.__days?.[cur.key] || []; const n = days.filter(Boolean).length; return days.map((_, i) => <i key={i} className={i < n ? 'd' : ''} />) })()}</div>
          {slots.quote && <div className="kc-bh-quote">{slots.quote}</div>}
        </div>, slots.head)}
    </>
  ) : null
  const fig = /^f/i.test(String(gender || '').trim()) ? '/figures/boxer-female.png' : '/figures/boxer-male.png'   // F / f / Female
  const glow = SECS.find(x => x.key === openKey)?.colour || '#F5C542'

  return (
    <>
      {portals}
      <div className="kc-bh-rail" role="navigation" aria-label="Sections" onMouseDown={e => e.stopPropagation()}>
        {SECS.map(s => (
          <button key={s.key} type="button" className={`kc-bh-sq${openKey === s.key ? ' on' : ''}`} onPointerDown={press} onClick={() => open(s)} title={`${s.label}${monthly[s.key]?.streak ? ` · 🔥 ${monthly[s.key].streak}-month streak` : ''}${monthly[s.key]?.best ? ` · best ${monthly[s.key].best.pct}% (${monLabel(monthly[s.key].best.month)})` : ''} · this month ${monthly[s.key]?.thisPct ?? 0}% (${STREAK_PCT}% keeps the streak)`} aria-label={s.label}
            style={{ '--c': s.colour, '--p': prog[s.key] }}>
            <img src={s.icon} alt="" />
            <small>{Math.round(prog[s.key] * 100)}</small>
            {monthly[s.key]?.streak > 0 && <em className="kc-bh-flame" title={`${monthly[s.key].streak}-month streak`}>🔥{monthly[s.key].streak}</em>}
          </button>
        ))}
      </div>
      {(
        <div className="kc-bh-figw" onMouseDown={e => e.stopPropagation()}>
          <div className="kc-bh-fig" style={{ filter: openKey ? 'none' : `drop-shadow(0 0 6px ${glow}88) drop-shadow(0 0 14px ${glow}44)` }}>
            <div className="kc-bh-mask" style={{ WebkitMaskImage: `url(${fig})`, maskImage: `url(${fig})` }}>
              {SECS.map(s => s.regions.map(([x, y, w, h], i) => (
                <div key={s.key + i} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, clipPath: clipOf(s.regions[i]),
                  background: `linear-gradient(to top, ${s.colour} ${prog[s.key] * 100}%, #4a4a4a ${prog[s.key] * 100}%)` }} />
              )))}
            </div>
            {SECS.map(s => s.regions.map(([x, y, w, h], i) => (
              <button key={'h' + s.key + i} type="button" aria-label={s.label} onPointerDown={press} onClick={() => open(s)}
                style={{ all: 'unset', cursor: 'pointer', position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, clipPath: clipOf(s.regions[i]) }} />
            )))}
          </div>
          <div className="kc-bh-tot">{new Date().toLocaleDateString('en-GB', { month: 'long' })} · {overall}% of {SECS.every(s => prog.__basis?.[s.key] === 'target') ? 'coach targets' : 'target'}</div>
        </div>
      )}
    </>
  )
}
