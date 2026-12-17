import { useState, useEffect, useRef } from 'react'
import KcIcon from '../components/shared/KcIcon.jsx'
import NoticesPanel from '../components/shared/NoticesPanel.jsx'
import ShowAdmin from '../components/crm/ShowAdmin.jsx'
import EventsStrip, { eventTitle } from '../components/shared/EventsStrip.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { supabase } from '../lib/supabase.js'
import ClassCams from '../components/shared/ClassCams.jsx'

const DAY_TO_JS_DAYS = {
  Monday: [1], Tuesday: [2], Wednesday: [3], Thursday: [4], Friday: [5], Saturday: [6], Sunday: [0],
  'Mon/Fri': [1, 5], 'Tue/Thu': [2, 4],
}

function toDateStr(d) { return d.toISOString().split('T')[0] }

// Unified calendar -- shows classes/sessions, holiday closures, and
// fixtures (inter-house competitions) all together on one monthly
// view. Uses the exact same holidays data (and day-matching logic)
// as the athlete app's own calendar, so what a coach sees here always
// stays consistent with what an athlete sees on their own profile.
export default function CalendarPage() {
  const { isAdmin, pageAccess } = useAuth()
  const [noticeView, setNoticeView] = useState(() => (typeof window !== 'undefined' && window.location.hash === '#shows') ? 'shows' : 'notices')   // 📌 notices / 🎭 shows
  // 🎥 camera buttons on each session (same as the phone register): CCTV access, KR Centre classes only
  const canCctv = (pageAccess?.('cctv') || 'none') !== 'none'
  const atKrCentre = c => !/derby moore|moorway/i.test(c.name || '')
  const [classes, setClasses] = useState([])
  const [holidays, setHolidays] = useState([])
  const [fixtures, setFixtures] = useState([])
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() } })
  const [selectedDate, setSelectedDate] = useState(null)

  // Set Holidays mode
  const [settingHolidays, setSettingHolidays] = useState(false)
  const [holidaySelected, setHolidaySelected] = useState(new Set()) // date strings, shown in orange
  const [holidayName, setHolidayName] = useState('')
  const [holidayScope, setHolidayScope] = useState('club') // 'club' | 'class' | 'student'
  const [holidayClassIds, setHolidayClassIds] = useState(new Set()) // classes picked for a class holiday
  const [dayPickedClasses, setDayPickedClasses] = useState(new Set()) // ticked in the selected-day list
  const [holidayStudentId, setHolidayStudentId] = useState('')
  const [holidayStudentLabel, setHolidayStudentLabel] = useState('') // display name once picked
  const [studentSearch, setStudentSearch] = useState('')
  const [studentSearchResults, setStudentSearchResults] = useState([])
  const [savingHoliday, setSavingHoliday] = useState(false)
  const dragStateRef = useRef({ dragging: false, mode: 'add' }) // mode: whether this drag is adding or removing
  // Shared Google calendars (read-only) + Month / Week / List views + filters
  const [view, setView] = useState(() => localStorage.getItem('kc_cal_view') || (window.matchMedia('(max-width: 640px)').matches ? 'list' : 'month'))   // phones start on the list (Month / Week still there)
  useEffect(() => { try { localStorage.setItem('kc_cal_view', view) } catch { /* ignore */ } }, [view])
  const [weekStart, setWeekStart] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d })
  const [gEvents, setGEvents] = useState([])
  const [gFeeds, setGFeeds] = useState([])
  const [gErrors, setGErrors] = useState([])
  const [show, setShow] = useState({ sessions: true, holidays: true, fixtures: true, courses: true })
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [hiddenFeeds, setHiddenFeeds] = useState(new Set())
  const [calSearch, setCalSearch] = useState('')         // 🔍 search entries, notices and shows
  const [searchG, setSearchG] = useState(null)           // Google events for searching (6 months back -> a year ahead)

  useEffect(() => { load() }, [])

  async function load() {
    const [{ data: c }, { data: h }, { data: f }, { data: co }] = await Promise.all([
      supabase.from('classes').select('*').eq('active', true).eq('is_custom', false).order('start_time'),
      supabase.from('holidays').select('*, classes(name), students(student_ref, members(first_name, last_name))').order('start_date', { ascending: false }),
      supabase.from('fixtures').select('*, home_house:houses!home_house_id(name), away_house:houses!away_house_id(name)').order('date'),
      supabase.from('courses').select('*').order('start_date'),
    ])
    setClasses(c || [])
    setHolidays(h || [])
    setFixtures(f || [])
    // 🎭 shows (End of Year Show…) sit on the calendar with the courses
    const { data: sh } = await supabase.from('show_events').select('id, name, event_date, venue, status').not('event_date', 'is', null)
    setCourses([...(co || []), ...(sh || []).filter(x => x.status !== 'draft').map(x => ({ id: 'show-' + x.id, title: '🎭 ' + x.name, start_date: x.event_date, location: x.venue, isShow: true }))])
    setLoading(false)
  }

  const { year, month: m } = month
  const isoD = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  // the date range on screen -> fetch those Google events
  const range = (() => {
    if (view === 'week') { const e = new Date(weekStart); e.setDate(e.getDate() + 6); return [isoD(weekStart), isoD(e)] }
    if (view === 'list') { const a = new Date(); const b = new Date(); b.setDate(b.getDate() + 90); return [isoD(a), isoD(b)] }
    const a = new Date(year, m, 1); a.setDate(a.getDate() - 7); const b = new Date(year, m + 1, 0); b.setDate(b.getDate() + 7); return [isoD(a), isoD(b)]
  })()
  useEffect(() => {
    let stop = false
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      try {
        const res = await fetch(`/.netlify/functions/calendar-events?from=${range[0]}&to=${range[1]}`, { headers: { Authorization: `Bearer ${session.access_token}` } })
        const r = await res.json()
        if (stop) return
        setGEvents(r.events || []); setGFeeds(r.feeds || []); setGErrors(r.errors || [])
      } catch { /* calendar still works without Google */ }
    })()
    return () => { stop = true }
  }, [range[0], range[1]])
  // 🔍 search: load a wide spread of Google events the first time someone searches
  useEffect(() => {
    if (calSearch.trim().length < 2 || searchG) return
    let stop = false
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      const a = new Date(); a.setMonth(a.getMonth() - 6); const b = new Date(); b.setFullYear(b.getFullYear() + 1)
      try {
        const res = await fetch(`/.netlify/functions/calendar-events?from=${isoD(a)}&to=${isoD(b)}`, { headers: { Authorization: `Bearer ${session.access_token}` } })
        const r = await res.json()
        if (!stop) setSearchG(r.events || [])
      } catch { if (!stop) setSearchG([]) }
    })()
    return () => { stop = true }
  }, [calSearch, searchG])   // eslint-disable-line react-hooks/exhaustive-deps
  const searchResults = (() => {
    const q = calSearch.trim().toLowerCase()
    if (q.length < 2) return null
    const has = (...xs) => xs.some(x => x && String(x).toLowerCase().includes(q))
    const out = []
    fixtures.forEach(f => { if (has(f.title, f.venue, f.notes, f.home_house?.name, f.away_house?.name)) out.push({ k: 'f' + f.id, date: f.date, end: f.end_date, icon: '🏆', type: 'Event', title: f.title, sub: f.venue, c: '#EF9F27' }) })
    courses.forEach(c => { if (has(c.title, c.description, c.location, c.venue, c.category)) out.push({ k: 'c' + c.id, date: c.start_date, end: c.end_date, icon: c.isShow ? '🎭' : '📌', type: c.isShow ? 'Show' : 'Notice', title: c.isShow ? c.title.replace(/^🎭\s*/, '') : c.title, sub: c.location || c.venue, c: '#8B5CF6', notice: c.isShow ? 'shows' : 'notices' }) })
    holidays.forEach(h => { const who = h.students?.members ? `${h.students.members.first_name} ${h.students.members.last_name}` : null
      if (has(h.name, h.classes?.name, who, 'holiday')) out.push({ k: 'h' + h.id, date: h.start_date, end: h.end_date !== h.start_date ? h.end_date : null, icon: '🏖️', type: h.student_id ? 'Student holiday' : h.class_id ? 'Class holiday' : 'Holiday', title: h.name || 'Holiday', sub: who || h.classes?.name, c: '#1D9E75' }) })
    ;(searchG || []).filter(ev => !hiddenFeeds.has(ev.feedId)).forEach(ev => { if (has(ev.title, ev.location, ev.description)) { const [a, b] = gEventDays(ev); out.push({ k: 'g' + (ev.uid || ev.id) + a, date: a, end: b !== a ? b : null, icon: '📅', type: gFeeds.find(f => f.id === ev.feedId)?.name || 'Google', title: ev.title, sub: ev.allDay ? ev.location : `${new Date(ev.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}${ev.location ? ' · ' + ev.location : ''}`, c: gFeeds.find(f => f.id === ev.feedId)?.colour || '#378ADD' }) } })
    const today = isoD(new Date())
    const up = out.filter(r => !r.date || (r.end || r.date) >= today).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'))
    const past = out.filter(r => r.date && (r.end || r.date) < today).sort((a, b) => b.date.localeCompare(a.date))
    return { up, past }
  })()
  function openResult(r) {
    if (!r.date) { if (r.notice) { setNoticeView(r.notice); const el = document.getElementById('cal-notices'); if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth' }) } } return }
    const d = new Date(r.date + 'T12:00:00')
    setView('month'); localStorage.setItem('kc_cal_view', 'month')
    setMonth({ year: d.getFullYear(), month: d.getMonth() }); setSelectedDate(r.date); setCalSearch('')
    setTimeout(() => document.getElementById('cal-day-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
  }
  // a Google event's days (all-day events end the day AFTER their last day)
  function gEventDays(ev) {
    const s0 = new Date(ev.start), e0 = new Date(ev.end)
    const first = ev.allDay ? ev.start.slice(0, 10) : isoD(s0)
    let last = ev.allDay ? (() => { const d = new Date(ev.end.slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() - 1); return isoD(d) })() : isoD(new Date(e0 - 1))
    if (last < first) last = first
    return [first, last]
  }
  function gEventsForDate(dateStr) {
    return gEvents.filter(ev => !hiddenFeeds.has(ev.feedId)).filter(ev => { const [a, b] = gEventDays(ev); return a <= dateStr && b >= dateStr })
  }
  const looksClosed = ev => /\b(closed|closure|holiday|holidays|half[ -]?term|no (classes|training|sessions)|bank holiday|christmas|xmas|easter break)\b/i.test(ev.title)
  const linkedHoliday = ev => holidays.find(h => h.google_event_uid && h.google_event_uid === ev.uid && h.start_date === gEventDays(ev)[0])
  async function makeClubHoliday(ev) {
    const [a, b] = gEventDays(ev)
    const { data, error } = await supabase.from('holidays').insert({ name: ev.title, start_date: a, end_date: b, google_event_uid: ev.uid }).select('*, classes(name)')
    if (error) return alert('Could not add the holiday: ' + error.message + (/google_event_uid/.test(error.message) ? '\n\n(Has supabase_google_calendars.sql been run?)' : ''))
    setHolidays(prev => [...(data || []), ...prev])
  }
  // Competitions in Google ("KRBA … bout", "KR … comp", championships…) -> 🏆 events
  const looksEvent = ev => /\b(bouts?|comps?|competitions?|championships?|champs|tournament|open|interclub|inter-club|fight night|show|grading|nationals|worlds|europeans|british)\b/i.test(ev.title)
  const teamOf = t => /\bkrba\b/i.test(t) ? 'KRBA' : /\bkr\b/i.test(t) ? 'KR' : null
  const linkedEvent = ev => fixtures.find(f => f.google_event_uid && f.google_event_uid === ev.uid && f.date === gEventDays(ev)[0])
  async function makeEvent(ev) {
    const [a, b] = gEventDays(ev)
    const { error } = await supabase.from('fixtures').insert({ title: ev.title, date: a, end_date: b !== a ? b : null, venue: ev.location || null,
      notes: ev.description ? ev.description.slice(0, 500) : null, status: 'scheduled', google_event_uid: ev.uid, team: teamOf(ev.title) })
    if (error) return alert('Could not add the event: ' + error.message + (/google_event_uid|team|title/.test(error.message) ? '\n\n(Have supabase_events.sql and supabase_events_from_google.sql been run?)' : ''))
    load()
  }
  const fmtT = iso => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const gEventRow = ev => {
    const linked = linkedHoliday(ev)
    return (
      <div key={ev.id} className="gcal-row" style={{ borderLeftColor: ev.colour }}>
        <div style={{ minWidth: 0 }}>
          <b>{ev.title}</b>
          <span>{ev.allDay ? 'All day' : `${fmtT(ev.start)}–${fmtT(ev.end)}`}{ev.location ? ` · ${ev.location}` : ''} · <i style={{ color: ev.colour }}>{ev.feed}</i></span>
        </div>
        <span style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {linkedEvent(ev) ? <span className="gcal-linked" style={{ color: '#B45309' }}>🏆 Event ✓</span>
            : (looksEvent(ev) || !looksClosed(ev)) && isAdmin && <button className="btn btn-sm" title="Add to the Events strip, with athletes" onClick={() => makeEvent(ev)}>🏆 Make event</button>}
          {linked ? <span className="gcal-linked">🏖 Club holiday ✓</span>
            : (looksClosed(ev) || (ev.allDay && !looksEvent(ev))) && <button className="btn btn-sm" title="Close the club on these dates (registers and missed training will respect it)" onClick={() => makeClubHoliday(ev)}>🏖 Make club holiday</button>}
        </span>
      </div>
    )
  }
  const firstDay = new Date(year, m, 1)
  const startWeekday = (firstDay.getDay() + 6) % 7 // Monday-first
  const daysInMonth = new Date(year, m + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < startWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  function classesForDate(dateStr) {
    const jsDay = new Date(dateStr + 'T12:00:00').getDay()
    return classes.filter(c => (DAY_TO_JS_DAYS[c.day_of_week] || []).includes(jsDay))
  }
  function holidayCoveringDate(dateStr) {
    // A row with only student_id set (individual athlete holiday) is
    // not club-wide -- must be excluded here too, or an individual's
    // time off would incorrectly show as closing the whole club.
    return holidays.find(h => !h.class_id && !h.student_id && h.start_date <= dateStr && h.end_date >= dateStr)
  }
  function fixturesForDate(dateStr) {
    return fixtures.filter(f => f.date <= dateStr && (f.end_date || f.date) >= dateStr)
  }
  function coursesForDate(dateStr) {
    return courses.filter(c => c.start_date <= dateStr && (c.end_date || c.start_date) >= dateStr)
  }

  const selectedClasses = selectedDate ? classesForDate(selectedDate) : []
  useEffect(() => { setDayPickedClasses(new Set()) }, [selectedDate])
  const selectedHoliday = selectedDate ? holidayCoveringDate(selectedDate) : null
  const selectedPerClassHolidays = selectedDate ? holidays.filter(h => h.class_id && h.start_date <= selectedDate && h.end_date >= selectedDate) : []
  const selectedStudentHolidays = selectedDate ? holidays.filter(h => h.student_id && h.start_date <= selectedDate && h.end_date >= selectedDate) : []
  const selectedFixtures = selectedDate ? fixturesForDate(selectedDate) : []
  const selectedCourses = selectedDate ? coursesForDate(selectedDate) : []

  // Derived From/To for the holiday selection, shown in editable inputs
  const sortedSelected = [...holidaySelected].sort()
  const holidayFrom = sortedSelected[0] || ''
  const holidayTo = sortedSelected[sortedSelected.length - 1] || ''

  function toggleHolidayDate(dateStr, forceMode) {
    setHolidaySelected(prev => {
      const next = new Set(prev)
      const mode = forceMode || (next.has(dateStr) ? 'remove' : 'add')
      if (mode === 'add') next.add(dateStr)
      else next.delete(dateStr)
      return next
    })
  }

  function handleMouseDown(dateStr) {
    if (!settingHolidays) return
    const mode = holidaySelected.has(dateStr) ? 'remove' : 'add'
    dragStateRef.current = { dragging: true, mode }
    toggleHolidayDate(dateStr, mode)
  }
  function handleMouseEnter(dateStr) {
    if (!settingHolidays || !dragStateRef.current.dragging) return
    toggleHolidayDate(dateStr, dragStateRef.current.mode)
  }
  useEffect(() => {
    if (!settingHolidays) return
    const stopDrag = () => { dragStateRef.current.dragging = false }
    window.addEventListener('mouseup', stopDrag)
    window.addEventListener('touchend', stopDrag)
    return () => { window.removeEventListener('mouseup', stopDrag); window.removeEventListener('touchend', stopDrag) }
  }, [settingHolidays])

  // Editing From/To directly replaces the selection with that
  // contiguous range
  function setRangeFromInputs(from, to) {
    if (!from || !to) return
    const next = new Set()
    const start = new Date(from + 'T12:00:00')
    const end = new Date(to + 'T12:00:00')
    if (end < start) return
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) next.add(toDateStr(d))
    setHolidaySelected(next)
  }

  function startSettingHolidays() {
    setSettingHolidays(true)
    setHolidaySelected(new Set())
    setHolidayName('')
    setHolidayScope('club')
    setHolidayClassIds(new Set())
    setHolidayStudentId('')
    setHolidayStudentLabel('')
    setStudentSearch('')
    setStudentSearchResults([])
    setSelectedDate(null)
  }
  function startHolidayForDayClasses() {
    const day = selectedDate, picked = new Set(dayPickedClasses)
    startSettingHolidays()
    setHolidaySelected(new Set([day]))
    setHolidayScope(picked.size ? 'class' : 'club')
    setHolidayClassIds(picked)
    setDayPickedClasses(new Set())
    setTimeout(() => document.getElementById('holiday-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }
  function cancelSettingHolidays() {
    setSettingHolidays(false)
    setHolidaySelected(new Set())
  }

  // Live search as the admin types, matching the same name-search
  // pattern used on the League page's Score check tab.
  async function searchStudentsForHoliday(q) {
    setStudentSearch(q)
    setHolidayStudentId('')
    setHolidayStudentLabel('')
    if (!q.trim()) { setStudentSearchResults([]); return }
    const { data } = await supabase
      .from('members')
      .select('id, first_name, last_name, students(id, student_ref)')
      .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%`)
      .neq('status', 'stopped').neq('status', 'not_started')
      .limit(8)
    const results = []
    for (const m of (data || [])) {
      for (const s of (m.students || [])) {
        results.push({ studentId: s.id, name: `${m.first_name} ${m.last_name}`, ref: s.student_ref })
      }
    }
    setStudentSearchResults(results)
  }

  async function saveHolidaySelection() {
    if (!holidayName.trim()) { alert('Please give this holiday a name.'); return }
    if (holidaySelected.size === 0) { alert('Select at least one day on the calendar, or set a From/To range.'); return }
    if (holidayScope === 'student' && !holidayStudentId) { alert('Search for and select a student first.'); return }
    if (holidayScope === 'class' && holidayClassIds.size === 0) { alert('Tick at least one class.'); return }
    setSavingHoliday(true)

    // Group the selected (possibly non-contiguous) dates into
    // contiguous blocks, so e.g. selecting two separate weeks creates
    // two holiday rows rather than one row spanning the gap between them.
    const sorted = [...holidaySelected].sort()
    const blocks = []
    let blockStart = sorted[0]
    let prev = sorted[0]
    for (let i = 1; i <= sorted.length; i++) {
      const cur = sorted[i]
      const prevDate = new Date(prev + 'T12:00:00')
      const nextDay = toDateStr(new Date(prevDate.setDate(prevDate.getDate() + 1)))
      if (cur !== nextDay) {
        blocks.push({ start_date: blockStart, end_date: prev })
        blockStart = cur
      }
      prev = cur
    }

    const classIds = holidayScope === 'class' ? [...holidayClassIds] : [null]
    const rows = blocks.flatMap(b => classIds.map(cid => ({
      name: holidayName.trim(),
      start_date: b.start_date,
      end_date: b.end_date,
      class_id: cid,
      student_id: holidayScope === 'student' ? holidayStudentId : null,
    })))
    const { data, error } = await supabase.from('holidays').insert(rows).select('*, classes(name)')
    setSavingHoliday(false)
    if (error) { alert('Error saving holiday: ' + error.message); return }
    setHolidays(prev => [...(data || []), ...prev])
    cancelSettingHolidays()
  }

  async function deleteHoliday(id) {
    if (!confirm('Remove this holiday period?')) return
    const { error } = await supabase.from('holidays').delete().eq('id', id)
    if (error) { alert('Error removing holiday: ' + error.message); return }
    setHolidays(prev => prev.filter(h => h.id !== id))
  }

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1>Calendar</h1>
          <p>Sessions, holidays, events and your Google calendars in one place</p>
        </div>
        <div className="cal-views">
          {[['month', 'Month'], ['week', 'Week'], ['list', 'List']].map(([k, l]) => <button key={k} type="button" className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}
        </div>
        {!settingHolidays ? (
          <button className="btn btn-primary" onClick={startSettingHolidays}>🏖️ Set holidays</button>
        ) : (
          <button className="btn" onClick={cancelSettingHolidays}>Cancel</button>
        )}
      </div>

      {/* what's shown on the calendar: one pill, press to slide the options down */}
      {(() => {
        const total = 4 + gFeeds.length, on = Object.values(show).filter(Boolean).length + gFeeds.filter(f => !hiddenFeeds.has(f.id)).length
        return (
          <div className="cal-filters" style={{ marginBottom: filtersOpen ? 6 : undefined }}>
            <button type="button" className="on" onClick={() => setFiltersOpen(o => !o)} style={{ borderColor: '#378ADD' }}>
              🗂 Showing {on} of {total} {filtersOpen ? '▲' : '▼'}
            </button>
          </div>
        )
      })()}
      {/* 🔍 search everything on the calendar */}
      <div className="cal-search">
        <input type="search" value={calSearch} onChange={e => setCalSearch(e.target.value)} placeholder="🔍 Search events, notices, shows, holidays…" />
        {calSearch && <button type="button" onClick={() => setCalSearch('')} aria-label="Clear search">✕</button>}
      </div>
      {searchResults && (
        <div className="card cal-results">
          {!searchResults.up.length && !searchResults.past.length
            ? <div className="cal-res-empty">{searchG === null ? 'Searching…' : `Nothing found for "${calSearch.trim()}"`}</div>
            : [['Coming up', searchResults.up], ['Past', searchResults.past]].filter(([, l]) => l.length).map(([h, l]) => (
              <div key={h}>
                <div className="cal-res-h">{h} · {l.length}</div>
                {l.slice(0, 40).map(r => (
                  <button key={r.k} type="button" className="cal-res" style={{ borderLeftColor: r.c }} onClick={() => openResult(r)}>
                    <span className="cal-res-date">{r.date ? new Date(r.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: r.date.slice(0, 4) !== String(new Date().getFullYear()) ? 'numeric' : undefined }) : 'No date'}{r.end ? ` – ${new Date(r.end + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}</span>
                    <span className="cal-res-title">{r.icon} {r.title}</span>
                    <span className="cal-res-sub">{[r.type, r.sub].filter(Boolean).join(' · ')}</span>
                  </button>
                ))}
              </div>
            ))}
          {searchG === null && (searchResults.up.length + searchResults.past.length > 0) && <div className="cal-res-empty">Still checking Google calendars…</div>}
        </div>
      )}
      <div className={`kc-slide${filtersOpen ? ' open' : ''}`}><div>
      <div className="cal-filters">
        {[['sessions', '● Sessions', '#378ADD'], ['holidays', '🏖 Closed', '#E24B4A'], ['fixtures', '🏆 Events', '#EF9F27'], ['courses', '🎓 Courses', '#8B5CF6']].map(([k, l, c]) => (
          <button key={k} type="button" className={show[k] ? 'on' : ''} style={show[k] ? { borderColor: c } : undefined} onClick={() => setShow(x => ({ ...x, [k]: !x[k] }))}>{l}</button>
        ))}
        {gFeeds.map(f => (
          <button key={f.id} type="button" className={!hiddenFeeds.has(f.id) ? 'on' : ''} style={!hiddenFeeds.has(f.id) ? { borderColor: f.colour } : undefined}
            onClick={() => setHiddenFeeds(prev => { const n = new Set(prev); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n })}>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: f.colour, marginRight: 5 }} />{f.name}
          </button>
        ))}
      </div>
      </div></div>
      {!loading && <EventsStrip fixtures={fixtures} canEdit={isAdmin} onChanged={load} />}
      {gErrors.length > 0 && <div style={{ fontSize: 12, color: '#B45309', margin: '0 0 8px' }}>⚠ Couldn't read: {gErrors.map(e => `${e.feed} (${e.error})`).join('; ')}</div>}
      {(() => {
        const pending = gEvents.filter(ev => looksClosed(ev) && !linkedHoliday(ev) && gEventDays(ev)[1] >= isoD(new Date()))
        return pending.length > 0 && !settingHolidays ? (
          <div className="card gcal-suggest">
            <b>🏖 {pending.length} Google event{pending.length === 1 ? '' : 's'} look{pending.length === 1 ? 's' : ''} like club closures</b>
            {pending.slice(0, 6).map(ev => <div key={ev.id} className="gcal-sugg-row"><span>{ev.title} · {new Date(gEventDays(ev)[0] + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{gEventDays(ev)[1] !== gEventDays(ev)[0] ? `–${new Date(gEventDays(ev)[1] + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}</span><button className="btn btn-sm" onClick={() => makeClubHoliday(ev)}>Make club holiday</button></div>)}
          </div>
        ) : null
      })()}

      {(() => {
        const pending = gEvents.filter(ev => looksEvent(ev) && !looksClosed(ev) && !linkedEvent(ev) && gEventDays(ev)[1] >= isoD(new Date()))
        return pending.length > 0 && isAdmin && !settingHolidays ? (
          <div className="card gcal-suggest" style={{ borderLeftColor: '#EF9F27' }}>
            <b>🏆 {pending.length} Google event{pending.length === 1 ? '' : 's'} look{pending.length === 1 ? 's' : ''} like competitions</b>
            {pending.slice(0, 8).map(ev => (
              <div key={ev.id} className="gcal-sugg-row">
                <span>{ev.title} · {new Date(gEventDays(ev)[0] + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{teamOf(ev.title) ? ` · ${teamOf(ev.title)}` : ''}</span>
                <button className="btn btn-sm" onClick={() => makeEvent(ev)}>Make event</button>
              </div>
            ))}
          </div>
        ) : null
      })()}
      {!loading && view !== 'month' && (() => {
        // Week / List: each day with everything on it
        const days = []
        if (view === 'week') for (let i = 0; i < 7; i++) { const d = new Date(weekStart); d.setDate(d.getDate() + i); days.push(isoD(d)) }
        else { const d = new Date(); for (let i = 0; i < 90; i++) { days.push(isoD(d)); d.setDate(d.getDate() + 1) } }
        const rows = days.map(ds => {
          const hol = show.holidays ? holidayCoveringDate(ds) : null
          const cls = show.sessions && !hol ? classesForDate(ds) : []
          const fx = show.fixtures ? fixturesForDate(ds) : []
          const co = show.courses ? coursesForDate(ds) : []
          const ge = gEventsForDate(ds)
          return { ds, hol, cls, fx, co, ge, empty: !hol && !fx.length && !co.length && !ge.length && (view === 'list' || !cls.length) }
        }).filter(r => view === 'week' || !r.empty)
        return (
          <div className="card">
            {view === 'week' && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <button className="btn btn-sm" onClick={() => setWeekStart(w => { const d = new Date(w); d.setDate(d.getDate() - 7); return d })}>←</button>
                <h2 style={{ fontSize: 15, fontWeight: 600 }}>Week of {weekStart.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</h2>
                <button className="btn btn-sm" onClick={() => setWeekStart(w => { const d = new Date(w); d.setDate(d.getDate() + 7); return d })}>→</button>
              </div>
            )}
            {view === 'list' && <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Coming up — next 90 days</h2>}
            {!rows.length && <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Nothing coming up.</p>}
            {rows.map(r => (
              <div key={r.ds} className="cal-day">
                <div className="cal-day-h">{new Date(r.ds + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}{r.ds === isoD(new Date()) ? ' · Today' : ''}</div>
                {r.hol && <div className="cal-item" style={{ borderLeftColor: '#E24B4A' }}>🏖 <b>{r.hol.name}</b> — club closed</div>}
                {r.cls.length > 0 && <div className="cal-item" style={{ borderLeftColor: '#378ADD' }}>● {r.cls.length} session{r.cls.length === 1 ? '' : 's'}: {r.cls.slice(0, 4).map(c => `${String(c.start_time).slice(0, 5)} ${c.name}`).join(' · ')}{r.cls.length > 4 ? ' …' : ''}</div>}
                {r.fx.map(f => <div key={f.id} className="cal-item" style={{ borderLeftColor: '#EF9F27' }}>🏆 {eventTitle(f)}{f.venue ? ` · ${f.venue}` : ''}</div>)}
                {r.co.map(c => <div key={c.id} className="cal-item" style={{ borderLeftColor: '#8B5CF6' }}>🎓 {c.title}</div>)}
                {r.ge.map(gEventRow)}
                {view === 'week' && r.empty && !r.cls.length && <div className="cal-item muted">Nothing on</div>}
              </div>
            ))}
          </div>
        )
      })()}

      {loading ? <p>Loading…</p> : view !== 'month' ? null : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <button className="btn btn-sm" onClick={() => setMonth(({ year, month }) => month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 })}>←</button>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>{new Date(year, m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
              <button className="btn btn-sm" onClick={() => setMonth(({ year, month }) => month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 })}>→</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, marginBottom: 6 }}>
              {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => (
                <div key={d} style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 600 }}>{d}</div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, userSelect: settingHolidays ? 'none' : 'auto' }}>
              {cells.map((d, i) => {
                if (d === null) return <div key={i} />
                const dateStr = `${year}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`
                const dayClasses = classesForDate(dateStr)
                const clubWideHoliday = holidayCoveringDate(dateStr)
                const perClassHolidayIds = new Set(holidays.filter(h => h.class_id && h.start_date <= dateStr && h.end_date >= dateStr).map(h => h.class_id))
                const runningClasses = clubWideHoliday ? [] : dayClasses.filter(c => !perClassHolidayIds.has(c.id))
                const dayFixtures = fixturesForDate(dateStr)
                const dayCourses = coursesForDate(dateStr)
                const isToday = dateStr === new Date().toISOString().split('T')[0]
                const isSelected = dateStr === selectedDate
                const isHolidaySelected = holidaySelected.has(dateStr)
                return (
                  <button key={i}
                    onMouseDown={() => settingHolidays ? handleMouseDown(dateStr) : null}
                    onMouseEnter={() => settingHolidays ? handleMouseEnter(dateStr) : null}
                    onClick={() => { if (!settingHolidays) setSelectedDate(isSelected ? null : dateStr) }}
                    className="cal-cell"
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start',
                      padding: '4px 3px', borderRadius: 6, cursor: 'pointer', fontFamily: 'var(--font-sans)', gap: 2, minWidth: 0,
                      border: isHolidaySelected ? '2px solid #EF9F27' : isSelected ? '2px solid var(--text)' : isToday ? '2px solid #378ADD' : '1px solid var(--border)',
                      background: isHolidaySelected ? '#EF9F2725' : clubWideHoliday ? '#E24B4A12' : 'var(--bg-secondary)',
                    }}>
                    <span className={`cal-num${isToday ? ' today' : ''}`}>{d}</span>
                    {!settingHolidays && (() => {
                      // Google Calendar style: a coloured bar with a short description for each entry
                      const bars = []
                      if (show.holidays && clubWideHoliday) bars.push({ k: 'h', t: clubWideHoliday.name || 'Closed', c: '#E24B4A' })
                      if (show.fixtures) dayFixtures.forEach(f => bars.push({ k: 'f' + f.id, t: eventTitle(f), c: '#EF9F27' }))
                      gEventsForDate(dateStr).forEach(ev => bars.push({ k: ev.id, t: ev.allDay ? ev.title : `${fmtT(ev.start).replace(':00', '')} ${ev.title}`, c: ev.colour }))
                      if (show.courses) dayCourses.forEach(c => bars.push({ k: 'c' + c.id, t: c.title, c: '#8B5CF6' }))
                      if (show.sessions && !clubWideHoliday && runningClasses.length) bars.push({ k: 's', t: `${runningClasses.length} session${runningClasses.length === 1 ? '' : 's'}`, c: '#378ADD', light: true })
                      const max = 3, extra = bars.length - max
                      return (
                        <>
                          {bars.slice(0, extra > 0 ? max - 1 : max).map(b => (
                            <span key={b.k} className={`cal-bar${b.light ? ' light' : ''}`} style={b.light ? { color: b.c, borderColor: b.c + '66' } : { background: b.c }} title={b.t}>{b.t}</span>
                          ))}
                          {extra > 0 && <span className="cal-more">+{extra + 1} more</span>}
                        </>
                      )
                    })()}
                  </button>
                )
              })}
            </div>
            <div style={{ display: 'flex', gap: 14, marginTop: 12, fontSize: 11, color: 'var(--text-secondary)' }}>
              <span><i className="cal-key" style={{ background: '#E24B4A' }} />Closed</span>
              <span><i className="cal-key" style={{ background: '#EF9F27' }} />Event</span>
              <span><i className="cal-key" style={{ background: '#8B5CF6' }} />Course</span>
              <span><i className="cal-key" style={{ border: '1px solid #378ADD' }} />Sessions</span>
              <span>Google calendars in their own colours</span>
            </div>
          </div>

        {settingHolidays && (
          <div id="holiday-panel" className="card" style={{ marginTop: 16, borderLeft: '3px solid #EF9F27' }}>
            <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>🏖️ Setting a holiday</p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12 }}>
              Tap days, or drag across several days on the calendar above to select them — selected days show in orange.
              You can also just type a From/To range directly instead.
            </p>
            <div className="hol-label">REASON</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {['Christmas break', 'Half term', 'Bank holiday', 'Venue closed', 'Coach away', 'Registers not taken'].map(r => (
                <button key={r} type="button" className="btn btn-sm" onClick={() => setHolidayName(r)}
                  style={holidayName === r ? { background: '#EF9F27', borderColor: '#EF9F27', color: '#1A1206', fontWeight: 700 } : undefined}>{r}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <input value={holidayName} onChange={e => setHolidayName(e.target.value)} placeholder="…or type your own reason" style={{ flex: '1 1 200px' }} />
            </div>
            <div className="hol-label">WHO IT APPLIES TO</div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              {[['club', 'Club-wide'], ['class', 'Specific class'], ['student', '👤 Individual student']].map(([key, label]) => (
                <button key={key} className="btn btn-sm" onClick={() => setHolidayScope(key)}
                  style={{
                    background: holidayScope === key ? 'var(--text)' : 'var(--bg)',
                    color: holidayScope === key ? 'var(--bg)' : 'var(--text-secondary)',
                    borderColor: holidayScope === key ? 'var(--text)' : 'var(--border-strong)',
                  }}>{label}</button>
              ))}
            </div>
            {holidayScope === 'class' && (() => {
              // Classes that run on the picked days come first; every other class is under "Other classes"
              const days = [...holidaySelected]
              const onDays = new Map()
              days.forEach(d => classesForDate(d).forEach(c => onDays.set(c.id, c)))
              const DAY = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }
            const dayRank = c => DAY[String(c.day_of_week || '').slice(0, 3)] || 9
            const byDayTime = (a, b) => dayRank(a) - dayRank(b) || String(a.start_time).localeCompare(String(b.start_time)) || String(a.name).localeCompare(String(b.name))
            const others = classes.filter(c => !onDays.has(c.id)).sort(byDayTime)
            const onDaysSorted = [...onDays.values()].sort(byDayTime)
            // "Other classes" grouped under day headings
            const otherGroups = []
            others.forEach(c => { const k = c.day_of_week || 'Other'; const g = otherGroups.find(x => x.k === k); g ? g.items.push(c) : otherGroups.push({ k, items: [c] }) })
              const toggle = id => setHolidayClassIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
              const row = c => (
                <label key={c.id} className="hol-class">
                  <input type="checkbox" checked={holidayClassIds.has(c.id)} onChange={() => toggle(c.id)} />
                  <b>{c.day_of_week} {c.start_time?.slice(0, 5)}</b> <span>{c.name}</span>
                </label>
              )
              return (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{days.length ? `Classes on the ${days.length} selected day${days.length === 1 ? '' : 's'}` : 'Pick days on the calendar to see their classes'}</span>
                    {onDays.size > 0 && <span style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => setHolidayClassIds(new Set(onDays.keys()))}>All</button>
                      <button type="button" className="btn btn-sm" onClick={() => setHolidayClassIds(new Set())}>None</button>
                    </span>}
                  </div>
                  <div className="hol-classes">{onDaysSorted.map(row)}</div>
                  {others.length > 0 && (
                    <details style={{ marginTop: 6 }}>
                      <summary style={{ fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>Other classes ({others.length})</summary>
                      {otherGroups.map(g => (
                      <div key={g.k} style={{ marginTop: 6 }}>
                        <div className="hol-label" style={{ margin: '6px 0 2px' }}>{String(g.k).toUpperCase()}</div>
                        <div className="hol-classes">{g.items.map(row)}</div>
                      </div>
                    ))}
                    </details>
                  )}
                </div>
              )
            })()}
            {holidayScope === 'student' && (
              <div style={{ marginBottom: 10, position: 'relative' }}>
                {holidayStudentId ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', border: '1px solid var(--border-strong)' }}>
                    <span style={{ fontSize: 13, fontWeight: 500, flex: 1 }}>{holidayStudentLabel}</span>
                    <button className="btn btn-sm" onClick={() => { setHolidayStudentId(''); setHolidayStudentLabel(''); setStudentSearch('') }}>Change</button>
                  </div>
                ) : (
                  <>
                    <input value={studentSearch} onChange={e => searchStudentsForHoliday(e.target.value)}
                      placeholder="Search student by name…" style={{ width: '100%' }} />
                    {studentSearchResults.length > 0 && (
                      <div className="card" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20, padding: 6, marginTop: 2, maxHeight: 220, overflowY: 'auto' }}>
                        {studentSearchResults.map(r => (
                          <button key={r.studentId} onClick={() => {
                            setHolidayStudentId(r.studentId)
                            setHolidayStudentLabel(`${r.name} (${r.ref})`)
                            setStudentSearchResults([])
                          }} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', borderRadius: 6, fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-sans)', color: 'var(--text)' }}>
                            {r.name} <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{r.ref}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>From</label>
              <input type="date" value={holidayFrom} onChange={e => setRangeFromInputs(e.target.value, holidayTo || e.target.value)} style={{ flex: '0 0 160px' }} />
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>To</label>
              <input type="date" value={holidayTo} onChange={e => setRangeFromInputs(holidayFrom || e.target.value, e.target.value)} style={{ flex: '0 0 160px' }} />
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{holidaySelected.size} day{holidaySelected.size === 1 ? '' : 's'} selected</span>
            </div>
            <button className="btn btn-primary" onClick={saveHolidaySelection} disabled={savingHoliday}>
              {savingHoliday ? 'Saving…' : `✓ Save holiday · ${holidaySelected.size} day${holidaySelected.size === 1 ? '' : 's'}${holidayScope === 'class' ? ` · ${holidayClassIds.size} class${holidayClassIds.size === 1 ? '' : 'es'}` : holidayScope === 'club' ? ' · club-wide' : ''}`}
            </button>
          </div>
        )}

          {selectedDate && !settingHolidays && (
            <div className="card" id="cal-day-detail">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600 }}>{new Date(selectedDate).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                <button onClick={() => setSelectedDate(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16 }}>✕</button>
              </div>

              {selectedHoliday && (
                <div style={{ padding: '8px 10px', background: '#E24B4A15', borderRadius: 'var(--radius)', marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>🏖️ {selectedHoliday.name}</span>
                    <button className="btn btn-sm" onClick={() => deleteHoliday(selectedHoliday.id)}>Remove</button>
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Club-wide closure — no sessions running</p>
                </div>
              )}

              {!selectedHoliday && (
                <>
                  <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Sessions</p>
                  {selectedClasses.length === 0 ? (
                    <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 12 }}>No sessions scheduled</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                      {selectedClasses.map(c => {
                        const closedForThis = selectedPerClassHolidays.find(h => h.class_id === c.id)
                        return (
                          <div key={c.id} style={{ padding: '6px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', opacity: closedForThis ? 0.5 : 1 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: closedForThis ? 'default' : 'pointer' }}>
                                {!closedForThis && <input type="checkbox" checked={dayPickedClasses.has(c.id)} aria-label={`Pick ${c.name} for a holiday`}
                                  onChange={() => setDayPickedClasses(prev => { const n = new Set(prev); n.has(c.id) ? n.delete(c.id) : n.add(c.id); return n })} />}
                                <span style={{ fontSize: 12, fontWeight: 600 }}>{c.name}</span>
                              </label>
                              {closedForThis && <button className="btn btn-sm" onClick={() => deleteHoliday(closedForThis.id)}>Remove closure</button>}
                              {!closedForThis && canCctv && atKrCentre(c) && (
                                <ClassCams date={selectedDate} startTime={c.start_time?.slice(0, 5)} endTime={c.end_time?.slice(0, 5)} />
                              )}
                            </div>
                            <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{c.start_time?.slice(0,5)}{c.end_time ? `–${c.end_time.slice(0,5)}` : ''}</span>
                            {closedForThis && <div style={{ fontSize: 10, color: '#E24B4A' }}>Closed: {closedForThis.name}</div>}
                          </div>
                        )
                      })}
                      <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start', marginTop: 2 }} onClick={startHolidayForDayClasses}>
                        🏖️ {dayPickedClasses.size ? `Holiday ${dayPickedClasses.size} ticked class${dayPickedClasses.size === 1 ? '' : 'es'}…` : 'Holiday this day…'}
                      </button>
                    </div>
                  )}
                </>
              )}

              {selectedStudentHolidays.length > 0 && (
                <>
                  <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>👤 Individual holidays</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                    {selectedStudentHolidays.map(h => {
                      const m = h.students?.members
                      return (
                        <div key={h.id} style={{ padding: '6px 10px', background: '#EF9F2712', borderRadius: 'var(--radius)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 12, fontWeight: 600 }}>{m ? `${m.first_name} ${m.last_name}` : 'Unknown student'}</span>
                            <button className="btn btn-sm" onClick={() => deleteHoliday(h.id)}>Remove</button>
                          </div>
                          <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{h.name}{h.students?.student_ref ? ` · ${h.students.student_ref}` : ''}</span>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}

              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Fixtures</p>
              {selectedFixtures.length === 0 ? (
                <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No events</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {selectedFixtures.map(f => (
                    <div key={f.id} style={{ padding: '6px 10px', background: '#EF9F2712', borderRadius: 'var(--radius)' }}>
                      <span style={{ fontSize: 12, fontWeight: 600 }}>🏆 {eventTitle(f)}</span>
                      {f.venue && <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{f.venue}</div>}
                      {f.status === 'completed' && <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{f.home_score} – {f.away_score}</div>}
                    </div>
                  ))}
                </div>
              )}

              {gEventsForDate(selectedDate).length > 0 && (
                <>
                  <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, marginTop: 12 }}>📅 Google calendar</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{gEventsForDate(selectedDate).map(gEventRow)}</div>
                </>
              )}
              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, marginTop: 12 }}>Courses</p>
              {selectedCourses.length === 0 ? (
                <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No courses</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {selectedCourses.map(c => (
                    <a key={c.id} href={c.isShow ? '/calendar#shows' : '/crm'} onClick={c.isShow ? () => setNoticeView('shows') : undefined} style={{ padding: '6px 10px', background: '#8B5CF612', borderRadius: 'var(--radius)', textDecoration: 'none', color: 'inherit', display: 'flex', gap: 8, alignItems: 'center' }}>
                      {c.poster_url ? <img src={c.poster_url} alt="" style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover' }} /> : <span style={{ fontSize: 18 }}>{c.isShow ? '🎭' : '🎓'}</span>}
                      <div>
                        <span style={{ fontSize: 12, fontWeight: 600, display: 'block' }}>{c.title}</span>
                        {c.location && <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{c.location}</span>}
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {/* 📌 Notices (courses, gradings, seminars) -- moved here from CRM; they show on this calendar */}
      <details id="cal-notices" className="card" style={{ marginTop: 16, padding: '10px 14px' }} open={typeof window !== 'undefined' && (window.location.hash === '#notices' || window.location.hash === '#shows')}>
        <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 15, minHeight: 32, display: "flex", alignItems: "center", gap: 6 }}><KcIcon name="calendar" size={18} color="#64748B" /> Notices &amp; shows -- courses, gradings, seminars, shows</summary>
        {isAdmin && (
          <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
            {[['notices', '📌 Notices'], ['shows', '🎭 Shows']].map(([k, l]) => (
              <button key={k} type="button" className={`btn btn-sm${noticeView === k ? ' btn-primary' : ''}`} onClick={() => setNoticeView(k)}>{l}</button>
            ))}
          </div>
        )}
        <div style={{ marginTop: 12 }}>{isAdmin && noticeView === 'shows' ? <ShowAdmin /> : <NoticesPanel />}</div>
      </details>
    </div>
  )
}
