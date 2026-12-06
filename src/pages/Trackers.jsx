import { useEffect, useState } from 'react'
import { sessionGroups, isTrainingRow } from '../lib/sessionGroups.js'
import { useBackableTab } from '../hooks/useBackableTab.js'
import { matchesSearch } from '../lib/searchMatch.js'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { studentProfileLink } from '../lib/studentLinks.js'
import { ownAttendanceRate, isAttendedType, toLocalISO } from '../lib/attendanceDays.js'

const HOUSE_COLOURS = { 'Dragon House': '#E24B4A', 'Super House': '#378ADD', 'Ice House': '#1D9E75', 'Jet House': '#EF9F27' }

function SortTh({ children, col, sortKey, sortDir, onSort, style = {} }) {
  const active = sortKey === col
  return (
    <th onClick={() => onSort(col)} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap', ...style }}>
      {children}<span style={{ marginLeft: 4, fontSize: 9, opacity: active ? 1 : 0.4 }}>{active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>
    </th>
  )
}

function Sparkline({ data, colour = '#378ADD', width = 110, height = 32, onClick, mode = 'after' }) {
  if (!data || data.length < 2) {
    return <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>—</span>
  }
  const getVal = (d, key) => key === 'before' ? d.before : key === 'after' ? (d.after ?? d.before) : d.value
  const seriesKeys = mode === 'both' ? ['before', 'after'] : [mode]
  const seriesColours = { before: '#9CA3AF', after: colour, value: colour }

  const allValues = data.flatMap(d => seriesKeys.map(k => getVal(d, k)).filter(v => v != null))
  if (allValues.length < 2) {
    return <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>—</span>
  }
  const min = Math.min(...allValues)
  const max = Math.max(...allValues)
  const range = max - min || 1
  const pad = 3
  const xFor = i => pad + (i / (data.length - 1)) * (width - pad * 2)
  const yFor = v => height - pad - ((v - min) / range) * (height - pad * 2)

  return (
    <svg width={width} height={height} style={{ display: 'block', cursor: onClick ? 'pointer' : 'default' }} onClick={onClick}>
      {seriesKeys.map(key => {
        const pts = data.map((d, i) => {
          const v = getVal(d, key)
          return v != null ? `${xFor(i)},${yFor(v)}` : null
        }).filter(Boolean).join(' ')
        return <polyline key={key} points={pts} fill="none" stroke={seriesColours[key]} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      })}
      {data.map((d, i) => {
        const dateLabel = d.date ? new Date(d.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
        return (
          <g key={i}>
            {seriesKeys.map(key => {
              const v = getVal(d, key)
              if (v == null) return null
              const x = xFor(i), y = yFor(v)
              return (
                <g key={key}>
                  <circle cx={x} cy={y} r={6} fill="transparent">
                    <title>{dateLabel}{mode === 'both' ? ` (${key})` : ''}: {v}kg</title>
                  </circle>
                  <circle cx={x} cy={y} r={i === data.length - 1 ? 2.5 : 1.5} fill={seriesColours[key]} />
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}

export default function Trackers({ onStatsReady } = {}) {
  const [tab, setTab]               = useBackableTab('dashboard')
  const [attendance, setAttendance]   = useState([])
  const [attFilter, setAttFilter]     = useState('all')
  const [assignments, setAssignments] = useState([])
  const [holidays, setHolidays] = useState([])
  const [attDateFrom, setAttDateFrom] = useState('')
  const [attDateTo, setAttDateTo]     = useState('')
  const [attSortKey, setAttSortKey]   = useState('total')
  const [attSortDir, setAttSortDir]   = useState('desc')
  const [calendarFor, setCalendarFor] = useState(null) // student stats object, or null
  const [calendarMonth, setCalendarMonth] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() } })
  const [students, setStudents]     = useState([])
  const [weightViewN, setWeightViewN] = useState(5)
  const [weightMode, setWeightMode] = useState('after')
  const [weightSheetFor, setWeightSheetFor] = useState(null) // student stats object, or null
  const [sheetEntries, setSheetEntries] = useState([])
  const [savingEntry, setSavingEntry] = useState(null)
  const [sessions, setSessions]     = useState([])
  const [classesById, setClassesById] = useState({})
  const [allMembers, setAllMembers] = useState([]) // for join/stop duration tracking
  const [weightDivisions, setWeightDivisions] = useState({}) // student_id -> weight_division (comp weight)
  const [loading, setLoading]       = useState(true)
  const [search, setSearch]         = useState('')
  const [houseFilter, setHouseFilter] = useState('')
  const [colFilters, setColFilters] = useState({})
  const [sortKey, setSortKey]       = useState('total_sessions')
  const [sortDir, setSortDir]       = useState('desc')

  useEffect(() => { load() }, [])

  // Supabase caps any unpaginated query at 1000 rows by default -- with
  // 977 students, 986 members and (worst of all) 1809 attendance rows
  // already on file, several of these queries were silently getting
  // truncated to whichever 1000 rows happened to sort first, undercounting
  // real numbers without any visible error. This pages through in
  // batches of 1000 until a batch comes back short, guaranteeing every
  // row is actually fetched regardless of table size.
  async function fetchAllRows(buildQuery) {
    const pageSize = 1000
    let allRows = []
    let from = 0
    while (true) {
      const { data, error } = await buildQuery().range(from, from + pageSize - 1)
      if (error) { console.error('Pagination fetch error:', error); break }
      allRows = allRows.concat(data || [])
      if (!data || data.length < pageSize) break
      from += pageSize
    }
    return allRows
  }

  async function load() {
    const [s, f, m, ap] = await Promise.all([
      fetchAllRows(() => supabase.from('students').select('*, members(first_name, last_name, date_of_birth, status, houses(name))')),
      fetchAllRows(() => supabase.from('fit2fight_sessions').select('*').order('session_date', { ascending: false })),
      fetchAllRows(() => supabase.from('members').select('*')),   // * so it still works before rejoined_at exists
      fetchAllRows(() => supabase.from('athlete_profiles').select('student_id, weight_division')),
    ])
    setStudents(s)
    setSessions(f)
    setAllMembers(m)
    setWeightDivisions(Object.fromEntries(ap.map(r => [r.student_id, r.weight_division])))
    const att = await fetchAllRows(() => supabase
      .from('attendance')
      .select('student_id, session_date, attended_at, attendance_type, class_id')
      .order('attended_at', { ascending: false }))
    setAttendance(att)
    const { data: cl } = await supabase.from('classes').select('*')
    setClassesById(Object.fromEntries((cl || []).map(c => [c.id, c])))
    // Class assignments + holidays, for each student's own attendance rate
    const [asg, { data: hol }] = await Promise.all([
      fetchAllRows(() => supabase.from('student_class_assignments').select('*, classes(id, day_of_week)')),
      supabase.from('holidays').select('*'),
    ])
    setAssignments(asg)
    setHolidays(hol || [])
    setLoading(false)
  }

  function toggleSort(key) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  function getModeValue(d, mode) {
    if (mode === 'before') return d.before
    if (mode === 'after') return d.after ?? d.before
    return d.value // 'both' falls back to the standard value for single-number contexts
  }

  function changeOverLastN(history, n, mode = 'after') {
    if (!history || history.length < 2) return null
    const slice = n === 'all' ? history : history.slice(-n)
    const valid = slice.filter(d => getModeValue(d, mode) != null)
    if (valid.length < 2) return null
    const diff = getModeValue(valid[valid.length - 1], mode) - getModeValue(valid[0], mode)
    return diff.toFixed(1)
  }

  function valuesOverLastN(history, n, mode = 'after') {
    if (!history || history.length === 0) return []
    const slice = n === 'all' ? history : history.slice(-n)
    return slice.map(d => ({ date: d.date, value: getModeValue(d, mode) })).filter(d => d.value != null)
  }

  function parseCompWeight(text) {
    if (!text) return null
    const match = String(text).match(/(\d+(\.\d+)?)/)
    return match ? parseFloat(match[1]) : null
  }

  async function openWeightSheet(s) {
    setWeightSheetFor(s)
    const { data } = await supabase.from('fit2fight_sessions')
      .select('id, session_date, weight_before, weight_after')
      .eq('student_id', s.id)
      .order('session_date', { ascending: false })
    setSheetEntries((data || []).filter(e => e.weight_before != null || e.weight_after != null))
  }

  async function saveSheetEntry(entry) {
    setSavingEntry(entry.id)
    const payload = { weight_before: entry.weight_before === '' ? null : entry.weight_before, weight_after: entry.weight_after === '' ? null : entry.weight_after }
    const { error } = await supabase.from('fit2fight_sessions').update(payload).eq('id', entry.id)
    if (error) { alert('Error saving: ' + error.message); setSavingEntry(null); return }
    setSheetEntries(prev => prev.map(e => e.id === entry.id ? { ...e, ...payload } : e))
    setSessions(prev => prev.map(f => f.id === entry.id ? { ...f, ...payload } : f))
    setSavingEntry(null)
  }

  async function addSheetEntry() {
    if (!weightSheetFor) return
    const today = new Date().toISOString().split('T')[0]
    const { data, error } = await supabase.from('fit2fight_sessions')
      .insert({ student_id: weightSheetFor.id, session_date: today })
      .select().single()
    if (error) { alert('Error adding entry: ' + error.message); return }
    setSheetEntries(prev => [data, ...prev])
    setSessions(prev => [data, ...prev])
  }

  async function deleteSheetEntry(entry) {
    if (!confirm(`Delete the ${new Date(entry.session_date).toLocaleDateString('en-GB')} entry?`)) return
    const { error } = await supabase.from('fit2fight_sessions').delete().eq('id', entry.id)
    if (error) { alert('Error deleting: ' + error.message); return }
    setSheetEntries(prev => prev.filter(e => e.id !== entry.id))
    setSessions(prev => prev.filter(f => f.id !== entry.id))
  }

  async function saveCompWeight(studentId, value) {
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: studentId, weight_division: value }, { onConflict: 'student_id' })
    if (error) { alert('Error saving comp weight: ' + error.message); return }
    setWeightDivisions(prev => ({ ...prev, [studentId]: value }))
  }

  function calcAge(dob) {
    if (!dob) return null
    return Math.floor((Date.now() - new Date(dob)) / (365.25*24*60*60*1000))
  }

  // Build student stats
  const stats = students.map(s => {
    const name = `${s.members?.first_name} ${s.members?.last_name}`
    const studentSessions = sessions.filter(f => f.student_id === s.id)
    const weights = studentSessions.filter(f => f.weight_before).map(f => ({ date: f.session_date, before: f.weight_before, after: f.weight_after })).sort((a,b) => a.date.localeCompare(b.date))
    const firstWeight = weights[0]?.before
    const firstWeightDate = weights[0]?.date
    const lastWeight  = weights[weights.length-1]?.after || weights[weights.length-1]?.before
    const lastWeightDate = weights[weights.length-1]?.date
    const weightChange = firstWeight && lastWeight ? (parseFloat(lastWeight) - parseFloat(firstWeight)).toFixed(1) : null
    const trainedFor = s.members?.date_of_birth && s.joined_date
      ? Math.round((Date.now() - new Date(s.joined_date || s.created_at)) / (30*24*60*60*1000))
      : null

    return {
      id: s.id, name, student_ref: s.student_ref,
      house: s.members?.houses?.name || '—',
      age: calcAge(s.members?.date_of_birth),
      grade: s.pka_belt || s.krba_level || '—',
      class_schedule: s.class_schedule || '—',
      class_time: s.class_time || '—',
      total_sessions: studentSessions.length,
      house_points: s.house_points || 0,
      individual_points: s.individual_points || 0,
      class_champ: s.class_champion_count || 0,
      first_weight: firstWeight, last_weight: lastWeight, weight_change: weightChange,
      first_weight_date: firstWeightDate, last_weight_date: lastWeightDate,
      weight_history: weights.map(w => ({
        date: w.date,
        before: w.before != null ? parseFloat(w.before) : null,
        after: w.after != null ? parseFloat(w.after) : null,
        value: parseFloat(w.after ?? w.before), // kept for back-compat where a single value is needed
      })),
      comp_weight: weightDivisions[s.id] || null,
      is_kr: s.is_kr, is_pts: s.is_pts, is_leader: s.is_leader,
      trained_for_months: trainedFor,
      media: s.media_restriction,
    }
  })

  const COL_KEYS = ['student_ref', 'name', 'age', 'house', 'grade', 'class_schedule', 'class_time', 'trained_for_months', 'total_sessions', 'house_points', 'individual_points', 'class_champ', 'weight_change', 'media']
  const filtered = stats
    .filter(s => !houseFilter || s.house === houseFilter)
    .filter(s => matchesSearch(search, s.name, s.student_ref))
    .filter(s => COL_KEYS.every(k => {
      const f = colFilters[k]
      if (!f) return true
      return String(s[k] ?? '').toLowerCase().includes(f.toLowerCase())
    }))
    .filter(s => {
      const f = colFilters.groups
      if (!f) return true
      const groupsStr = [s.is_kr && 'KR', s.is_pts && 'PTs', s.is_leader && 'L'].filter(Boolean).join(' ')
      return groupsStr.toLowerCase().includes(f.toLowerCase())
    })
    .sort((a, b) => {
      const aVal = a[sortKey] ?? (typeof a[sortKey] === 'number' ? 0 : '')
      const bVal = b[sortKey] ?? (typeof b[sortKey] === 'number' ? 0 : '')
      if (typeof aVal === 'number') return sortDir === 'asc' ? aVal - bVal : bVal - aVal
      return sortDir === 'asc' ? String(aVal).localeCompare(String(bVal)) : String(bVal).localeCompare(String(aVal))
    })

  const houses = [...new Set(students.map(s => s.members?.houses?.name).filter(Boolean))].sort()

  // Dashboard stats -- breakdown groups match the Dashboard's Active
  // Members card hold-to-cycle exactly, so the same breakdown language
  // is used consistently across the app. A student can match several
  // groups at once (e.g. PKA AND KR simultaneously), so this checks
  // each condition independently rather than picking one exclusive bucket.
  function studentBreakdownGroups(s) {
    return {
      all: true,
      pka: s.discipline === 'PKA',
      // PKA splits into four that always add up: KR Centre + Derby Moore + Moorways + No class (pending)
      krCentrePka: s.discipline === 'PKA' && !!s.class_schedule && s.class_schedule !== 'Moorways' && s.class_schedule !== 'Derby Moore',
      noClass: s.discipline === 'PKA' && !s.class_schedule,
      derbyMoore: s.class_schedule === 'Derby Moore',
      moorways: s.class_schedule === 'Moorways',
      kr: !!s.is_kr,
      krba: s.discipline === 'KRBA',
    }
  }
  const BREAKDOWN_KEYS = ['all', 'pka', 'krCentrePka', 'derbyMoore', 'moorways', 'noClass', 'kr', 'krba']
  function emptyBreakdown() {
    return Object.fromEntries(BREAKDOWN_KEYS.map(k => [k, 0]))
  }
  // student_id -> that student's breakdown groups, for cross-
  // referencing attendance/session rows (which only carry a
  // student_id) back to discipline/location/group.
  const studentGroupsById = {}
  // member_id -> the linked student's breakdown groups, for cross-
  // referencing members-table rows (new joins, stopped durations),
  // which don't carry discipline/location/group themselves at all.
  const studentGroupsByMemberId = {}
  for (const s of students) {
    const groups = studentBreakdownGroups(s)
    studentGroupsById[s.id] = groups
    if (s.member_id) studentGroupsByMemberId[s.member_id] = groups
  }

  // Total students: active only -- pending applications aren't students yet (shown separately)
  const totalStudents = students.filter(s => !['stopped', 'not_started', 'pending'].includes(s.members?.status)).length
  const pendingStudents = students.filter(s => s.members?.status === 'pending').length
  const activeStudents = students.filter(s => !['stopped', 'not_started', 'pending'].includes(s.members?.status))
  const totalStudentsBreakdown = emptyBreakdown()
  for (const s of activeStudents) {
    const groups = studentGroupsById[s.id]
    for (const k of BREAKDOWN_KEYS) if (groups[k]) totalStudentsBreakdown[k]++
  }

  // "Trained this month" -- training SESSIONS this month (register marks + check-ins, attended / full kit),
  // grouped by the CLASS they were in; plus how many DIFFERENT students that was.
  const now = new Date()
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const attendanceThisMonth = attendance.filter(a => isTrainingRow(a) && String(a.session_date || a.attended_at || '').startsWith(monthPrefix))
  const trainedThisMonth = attendanceThisMonth.filter(a => sessionGroups(a, classesById, studentGroupsById).all).length
  // the Dashboard line: attended v full kit sessions this month
  const attendedCount = attendanceThisMonth.filter(a => a.attendance_type !== 'full_kit').length
  const fullKitCount = attendanceThisMonth.filter(a => a.attendance_type === 'full_kit').length
  const trainedThisMonthBreakdown = emptyBreakdown()
  const studentsTrainedSets = Object.fromEntries(BREAKDOWN_KEYS.map(k => [k, new Set()]))
  for (const a of attendanceThisMonth) {
    const groups = sessionGroups(a, classesById, studentGroupsById)
    for (const k of BREAKDOWN_KEYS) if (groups[k]) { trainedThisMonthBreakdown[k]++; studentsTrainedSets[k].add(a.student_id) }
  }
  const studentsTrainedThisMonth = studentsTrainedSets.all.size
  const studentsTrainedBreakdown = Object.fromEntries(BREAKDOWN_KEYS.map(k => [k, studentsTrainedSets[k].size]))
  // Avg sessions per student who trained this month (same groups as above)
  const avgSessions = studentsTrainedThisMonth > 0 ? (trainedThisMonth / studentsTrainedThisMonth).toFixed(1) : '0.0'
  const avgSessionsBreakdown = Object.fromEntries(BREAKDOWN_KEYS.map(k => [k, studentsTrainedSets[k].size ? (trainedThisMonthBreakdown[k] / studentsTrainedSets[k].size).toFixed(1) : '0.0']))
  void sessions

  // New members this month -- compares the plain "YYYY-MM" prefix of
  // joined_date directly, rather than parsing it with `new Date(...)`
  // and reading back .getMonth()/.getFullYear(). joined_date is a
  // date-only column with no time component, and new Date() parses a
  // bare date string as UTC midnight -- reading it back with local
  // timezone getters can then shift it into the wrong day (and, right
  // at a month boundary, the wrong month entirely) whenever the local
  // timezone differs from UTC. Comparing the string directly sidesteps
  // that mismatch altogether.
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  // Only real students count (a student record -- not coaches / parent logins), and only once
  // approved; applications still pending are counted separately (shown under the number).
  const joinedThisMonth = allMembers.filter(m => m.joined_date?.startsWith(currentMonthPrefix) && studentGroupsByMemberId[m.id])
  const isNewApproved = m => !['pending', 'not_started'].includes(m.status)
  const newMembersThisMonth = joinedThisMonth.filter(isNewApproved).length
  const newPendingThisMonth = joinedThisMonth.filter(m => m.status === 'pending').length
  // Returned students: came back after stopping (or an old record re-joined) -- members.rejoined_at
  const returnedThisMonth = allMembers.filter(m => String(m.rejoined_at || '').startsWith(currentMonthPrefix) && studentGroupsByMemberId[m.id] && m.status !== 'stopped').length
  // everyone who joined this month (approved + waiting for approval), for the card's main number
  const newJoinedThisMonth = joinedThisMonth.filter(m => m.status !== 'not_started').length
  const newJoinedBreakdown = emptyBreakdown()
  for (const m of joinedThisMonth) { if (m.status === 'not_started') continue; const g = studentGroupsByMemberId[m.id]; if (g) for (const k of BREAKDOWN_KEYS) if (g[k]) newJoinedBreakdown[k]++ }
  const newMembersThisMonthBreakdown = emptyBreakdown()
  for (const m of joinedThisMonth) {
    if (!isNewApproved(m)) continue
    const groups = studentGroupsByMemberId[m.id]
    if (!groups) continue
    for (const k of BREAKDOWN_KEYS) if (groups[k]) newMembersThisMonthBreakdown[k]++
  }

  // Average length of training: joined_date -> stopped_at, for members who
  // have actually stopped and have a recorded stop date. Members stopped
  // before stopped_at existed won't have a value and are excluded.
  const completedDurations = allMembers
    .filter(m => m.status === 'stopped' && m.joined_date && m.stopped_at)
    .map(m => {
      const months = (new Date(m.stopped_at) - new Date(m.joined_date)) / (1000*60*60*24*30.44)
      return { id: m.id, months }
    })
    .filter(m => m.months >= 0)
  const avgMonthsTrained = completedDurations.length > 0
    ? (completedDurations.reduce((a,b) => a+b.months, 0) / completedDurations.length).toFixed(1)
    : null
  const avgMonthsTrainedBreakdown = emptyBreakdown()
  for (const k of BREAKDOWN_KEYS) {
    const inGroup = completedDurations.filter(d => studentGroupsByMemberId[d.id]?.[k])
    avgMonthsTrainedBreakdown[k] = inGroup.length > 0 ? (inGroup.reduce((a,b) => a+b.months, 0) / inGroup.length).toFixed(1) : null
  }
  const missingStopDates = allMembers.filter(m => m.status === 'stopped' && (!m.stopped_at || !m.joined_date)).length

  // Reports these up to CRM.jsx, which now renders the actual stat
  // cards itself (positioned above its own graph) -- avoids
  // duplicating any of this data-fetching/calculation in the parent
  // just to move where the cards visually sit.
  useEffect(() => {
    if (loading) return
    onStatsReady?.({
      totalStudents, pendingStudents, newMembersThisMonth, newPendingThisMonth, newJoinedThisMonth, newJoinedBreakdown, returnedThisMonth, trainedThisMonth, studentsTrainedThisMonth, studentsTrainedBreakdown, avgSessions, avgMonthsTrained,
      completedDurationsCount: completedDurations.length, missingStopDates,
      totalStudentsBreakdown, newMembersThisMonthBreakdown, trainedThisMonthBreakdown, avgSessionsBreakdown, avgMonthsTrainedBreakdown,
    })
  }, [loading, totalStudents, pendingStudents, newMembersThisMonth, newPendingThisMonth, returnedThisMonth, trainedThisMonth, studentsTrainedThisMonth, avgSessions, avgMonthsTrained, completedDurations.length, missingStopDates, classesById])

  if (loading) return <div className="loading">Loading trackers…</div>

  return (
    <div>
      <div style={{ display: 'flex', gap: 2, borderBottom: '1px solid var(--border)', marginBottom: 16 }}>
        {[['dashboard','📊 Dashboard'], ['spreadsheet','📋 Spreadsheet'], ['weight','⚖️ Weight tracker'], ['attendance','✅ Attendance']].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} style={{
            padding: '8px 16px', fontSize: 13, border: 'none', background: 'none', cursor: 'pointer',
            borderBottom: `2px solid ${tab === key ? 'var(--text)' : 'transparent'}`,
            color: tab === key ? 'var(--text)' : 'var(--text-secondary)',
            fontWeight: tab === key ? 500 : 400,
          }}>{label}</button>
        ))}
      </div>

      {/* Dashboard */}
      {tab === 'dashboard' && (
        <div>
          <div style={{ display: 'flex', gap: 16, marginBottom: 20, fontSize: 12, color: 'var(--text-secondary)', paddingLeft: 2 }}>
            <span>✓ Attended: <strong style={{ color: 'var(--text)' }}>{attendedCount}</strong></span>
            <span>✓ Full kit: <strong style={{ color: 'var(--text)' }}>{fullKitCount}</strong></span>
          </div>

          {/* Joins vs stops -- moved to CRM > Enquiries, alongside the
              other lead/membership charts there. */}

          {/* Top performers */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="card" style={{ padding: 0 }}>
              <div style={{ padding: '12px 14px', fontWeight: 600, fontSize: 13, borderBottom: '1px solid var(--border)' }}>🏆 Top 10 by points</div>
              <table>
                <thead><tr><th>#</th><th>Student</th><th style={{ textAlign: 'right' }}>Pts</th></tr></thead>
                <tbody>
                  {[...stats].sort((a,b) => b.house_points - a.house_points).slice(0,10).map((s,i) => (
                    <tr key={s.id}>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{i+1}</td>
                      <td style={{ fontSize: 13 }}><Link to={studentProfileLink(s)} style={{ color: 'var(--text)', textDecoration: 'underline' }}>{s.name}</Link></td>
                      <td style={{ textAlign: 'right', fontWeight: 600, color: HOUSE_COLOURS[s.house] }}>{s.house_points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card" style={{ padding: 0 }}>
              <div style={{ padding: '12px 14px', fontWeight: 600, fontSize: 13, borderBottom: '1px solid var(--border)' }}>💪 Most Fit II Fight sessions</div>
              <table>
                <thead><tr><th>#</th><th>Student</th><th style={{ textAlign: 'right' }}>Sessions</th></tr></thead>
                <tbody>
                  {[...stats].sort((a,b) => b.total_sessions - a.total_sessions).filter(s => s.total_sessions > 0).slice(0,10).map((s,i) => (
                    <tr key={s.id}>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{i+1}</td>
                      <td style={{ fontSize: 13 }}>
                        <Link to={`/athletes?id=${s.id}&tab=fit2fight`} style={{ color: 'var(--text)', textDecoration: 'underline' }}>{s.name}</Link>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{s.total_sessions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Spreadsheet view */}
      {tab === 'spreadsheet' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search students…"
              style={{ flex: 1, minWidth: 180, padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', background: 'var(--bg-secondary)', fontSize: 13, color: 'var(--text)' }} />
            <select value={houseFilter} onChange={e => setHouseFilter(e.target.value)}
              style={{ padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', background: 'var(--bg-secondary)', fontSize: 13, color: 'var(--text)' }}>
              <option value="">All houses</option>
              {houses.map(h => <option key={h}>{h}</option>)}
            </select>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', alignSelf: 'center' }}>{filtered.length} students</span>
          </div>
          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <table style={{ minWidth: 1100 }}>
              <thead>
                <tr>
                  <SortTh col="student_ref" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>ID</SortTh>
                  <SortTh col="name" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>Name</SortTh>
                  <SortTh col="age" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>Age</SortTh>
                  <SortTh col="house" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>House</SortTh>
                  <SortTh col="grade" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>Grade</SortTh>
                  <SortTh col="class_schedule" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>Class</SortTh>
                  <SortTh col="class_time" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>Time</SortTh>
                  <SortTh col="trained_for_months" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>Trained (mo)</SortTh>
                  <SortTh col="total_sessions" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} style={{ textAlign: 'center' }}>Sessions</SortTh>
                  <SortTh col="house_points" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} style={{ textAlign: 'center' }}>H pts</SortTh>
                  <SortTh col="individual_points" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} style={{ textAlign: 'center' }}>I pts</SortTh>
                  <SortTh col="class_champ" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} style={{ textAlign: 'center' }}>🏆</SortTh>
                  <SortTh col="weight_change" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} style={{ textAlign: 'center' }}>Wt Δ</SortTh>
                  <th>Groups</th>
                  <SortTh col="media" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}>Media</SortTh>
                </tr>
                <tr>
                  {['student_ref', 'name', 'age', 'house', 'grade', 'class_schedule', 'class_time', 'trained_for_months', 'total_sessions', 'house_points', 'individual_points', 'class_champ', 'weight_change', 'groups', 'media'].map(k => (
                    <th key={k} style={{ padding: '4px 4px' }}>
                      <input value={colFilters[k] || ''} onChange={e => setColFilters(f => ({ ...f, [k]: e.target.value }))}
                        placeholder="Filter…" style={{ width: '100%', fontSize: 11, padding: '4px 6px' }} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(s => {
                  const colour = HOUSE_COLOURS[s.house] || '#888'
                  return (
                    <tr key={s.id}>
                      <td style={{ fontSize: 11, fontFamily: 'monospace', color: '#185fa5' }}>{s.student_ref}</td>
                      <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}><Link to={studentProfileLink(s)} style={{ color: 'var(--text)', textDecoration: 'underline' }}>{s.name}</Link></td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{s.age || '—'}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: colour, display: 'inline-block' }} />
                          {s.house}
                        </span>
                      </td>
                      <td style={{ fontSize: 12 }}>{s.grade}</td>
                      <td style={{ fontSize: 12 }}>{s.class_schedule}</td>
                      <td style={{ fontSize: 12 }}>{s.class_time}</td>
                      <td style={{ textAlign: 'center', fontSize: 12 }}>{s.trained_for_months || '—'}</td>
                      <td style={{ textAlign: 'center', fontSize: 13, fontWeight: s.total_sessions > 0 ? 600 : 400, color: s.total_sessions > 0 ? '#1d9e75' : 'var(--text-tertiary)' }}>{s.total_sessions}</td>
                      <td style={{ textAlign: 'center', fontWeight: 600 }}>{s.house_points}</td>
                      <td style={{ textAlign: 'center', fontWeight: 600 }}>{s.individual_points}</td>
                      <td style={{ textAlign: 'center' }}>{s.class_champ > 0 ? `🏆 ${s.class_champ}` : <span style={{ color: 'var(--text-tertiary)' }}>—</span>}</td>
                      <td style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: s.weight_change < 0 ? '#1d9e75' : s.weight_change > 0 ? '#a32d2d' : 'var(--text-secondary)' }}>
                        {s.weight_change !== null ? `${s.weight_change > 0 ? '+' : ''}${s.weight_change}kg` : '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 2 }}>
                          {s.is_kr     && <span className="badge badge-purple" style={{ fontSize: 8 }}>KR</span>}
                          {s.is_pts    && <span className="badge badge-blue"   style={{ fontSize: 8 }}>PTs</span>}
                          {s.is_leader && <span className="badge badge-green"  style={{ fontSize: 8 }}>L</span>}
                        </div>
                      </td>
                      <td><span className={`badge ${s.media === 'No' ? 'badge-red' : 'badge-green'}`} style={{ fontSize: 9 }}>{s.media === 'No' ? 'No' : 'OK'}</span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Attendance comparison */}
      {tab === 'attendance' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
              {attendance.length} total records
            </p>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="date" value={attDateFrom} onChange={e => setAttDateFrom(e.target.value)}
                style={{ fontSize: 12, padding: '4px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
              <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>to</span>
              <input type="date" value={attDateTo} onChange={e => setAttDateTo(e.target.value)}
                style={{ fontSize: 12, padding: '4px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
              {(attDateFrom || attDateTo) && (
                <button className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => { setAttDateFrom(''); setAttDateTo('') }}>Clear</button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
              {['all','attended','full_kit'].map(f => (
                <button key={f} onClick={() => setAttFilter(f)} style={{
                  padding: '4px 10px', borderRadius: 20, fontSize: 11, cursor: 'pointer',
                  border: `1px solid ${attFilter === f ? 'var(--text)' : 'var(--border-strong)'}`,
                  background: attFilter === f ? 'var(--text)' : 'var(--bg)',
                  color: attFilter === f ? 'var(--bg)' : 'var(--text-secondary)',
                }}>{f === 'all' ? 'All sessions' : f === 'attended' ? 'Attended' : 'Full kit'}</button>
              ))}
            </div>
          </div>
          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <SortTh col="name" sortKey={attSortKey} sortDir={attSortDir} onSort={k => { if (attSortKey===k) setAttSortDir(d=>d==='asc'?'desc':'asc'); else { setAttSortKey(k); setAttSortDir('asc') } }}>Student</SortTh>
                  <SortTh col="house" sortKey={attSortKey} sortDir={attSortDir} onSort={k => { if (attSortKey===k) setAttSortDir(d=>d==='asc'?'desc':'asc'); else { setAttSortKey(k); setAttSortDir('asc') } }}>House</SortTh>
                  <SortTh col="total" sortKey={attSortKey} sortDir={attSortDir} onSort={k => { if (attSortKey===k) setAttSortDir(d=>d==='asc'?'desc':'asc'); else { setAttSortKey(k); setAttSortDir('asc') } }} style={{ textAlign: 'center' }}>Total sessions</SortTh>
                  <SortTh col="fullKit" sortKey={attSortKey} sortDir={attSortDir} onSort={k => { if (attSortKey===k) setAttSortDir(d=>d==='asc'?'desc':'asc'); else { setAttSortKey(k); setAttSortDir('asc') } }} style={{ textAlign: 'center' }}>Full kit</SortTh>
                  <SortTh col="last" sortKey={attSortKey} sortDir={attSortDir} onSort={k => { if (attSortKey===k) setAttSortDir(d=>d==='asc'?'desc':'asc'); else { setAttSortKey(k); setAttSortDir('asc') } }} style={{ textAlign: 'center' }}>Last attended</SortTh>
                  <SortTh col="pct" sortKey={attSortKey} sortDir={attSortDir} onSort={k => { if (attSortKey===k) setAttSortDir(d=>d==='asc'?'desc':'asc'); else { setAttSortKey(k); setAttSortDir('asc') } }} style={{ textAlign: 'center' }}>Attendance %</SortTh>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  // Apply type + date filters before grouping
                  // 'All' = every attended session (absent / cleared records aren't sessions)
                  let filteredAttendance = attFilter === 'all'
                    ? attendance.filter(a => isAttendedType(a.attendance_type))
                    : attendance.filter(a => a.attendance_type === attFilter)
                  if (attDateFrom) filteredAttendance = filteredAttendance.filter(a => (a.session_date || a.attended_at?.split('T')[0]) >= attDateFrom)
                  if (attDateTo) filteredAttendance = filteredAttendance.filter(a => (a.session_date || a.attended_at?.split('T')[0]) <= attDateTo)

                  // Group by student
                  const byStudent = {}
                  filteredAttendance.forEach(a => {
                    if (!byStudent[a.student_id]) byStudent[a.student_id] = { total: 0, fullKit: 0, last: null }
                    byStudent[a.student_id].total++
                    if (a.attendance_type === 'full_kit') byStudent[a.student_id].fullKit++
                    if (!byStudent[a.student_id].last || a.session_date > byStudent[a.student_id].last)
                      byStudent[a.student_id].last = a.session_date
                  })
                  // Total unique session dates = total possible sessions
                  const uniqueDates = new Set(filteredAttendance.map(a => a.session_date || a.attended_at?.split('T')[0])).size
                  const maxSessions = uniqueDates || Math.max(...Object.values(byStudent).map(x => x.total), 1)
                  // Attendance % = each student's OWN rate (days attended / days
                  // attended + missed), same rules as the Registers column and
                  // the attendance calendar (src/lib/attendanceDays.js). Uses all
                  // record types in the date range, whatever the type filter.
                  const dateOf = a => a.session_date || a.attended_at?.split('T')[0]
                  const inRange = a => (!attDateFrom || dateOf(a) >= attDateFrom) && (!attDateTo || dateOf(a) <= attDateTo)
                  const rateRowsByStudent = {}, asgByStudent = {}
                  attendance.forEach(a => { if (inRange(a)) (rateRowsByStudent[a.student_id] ||= []).push({ session_date: dateOf(a), attendance_type: a.attendance_type }) })
                  assignments.forEach(a => { (asgByStudent[a.student_id] ||= []).push(a) })
                  const today = toLocalISO(new Date())
                  const rateFor = id => {
                    const r = rateRowsByStudent[id] || []
                    return ownAttendanceRate({
                      rows: r, assignments: asgByStudent[id] || [], holidays, studentId: id,
                      from: attDateFrom || r.map(x => x.session_date).filter(Boolean).sort()[0] || null,
                      to: attDateTo || null, today,
                    })
                  }
                  const rows = stats
                    .filter(s => byStudent[s.id])
                    .map(s => { const rate = rateFor(s.id); return { s, att: byStudent[s.id] || { total: 0, fullKit: 0, last: null }, pct: rate.pct, rate } })
                  rows.sort((a, b) => {
                    let av, bv
                    if (attSortKey === 'name') { av = a.s.name; bv = b.s.name }
                    else if (attSortKey === 'house') { av = a.s.house; bv = b.s.house }
                    else if (attSortKey === 'total') { av = a.att.total; bv = b.att.total }
                    else if (attSortKey === 'fullKit') { av = a.att.fullKit; bv = b.att.fullKit }
                    else if (attSortKey === 'last') { av = a.att.last || ''; bv = b.att.last || '' }
                    else { av = a.pct ?? -1; bv = b.pct ?? -1 }
                    if (av < bv) return attSortDir === 'asc' ? -1 : 1
                    if (av > bv) return attSortDir === 'asc' ? 1 : -1
                    return 0
                  })
                  return rows.map(({ s, att, pct, rate }) => {
                      const colour = HOUSE_COLOURS[s.house] || '#888'
                      return (
                        <tr key={s.id}>
                          <td style={{ fontWeight: 500 }}><Link to={studentProfileLink(s)} style={{ color: 'var(--text)', textDecoration: 'underline' }}>{s.name}</Link></td>
                          <td>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                              <span style={{ width: 7, height: 7, borderRadius: '50%', background: colour, display: 'inline-block' }} />
                              {s.house}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 700, fontSize: 15, color: '#1d9e75', cursor: 'pointer' }}
                            onClick={() => setCalendarFor(s)} title="Click to view calendar">
                            {att.total}/{maxSessions}
                          </td>
                          <td style={{ textAlign: 'center', fontSize: 13 }}>{att.fullKit > 0 ? `✓ ${att.fullKit}` : '—'}</td>
                          <td style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-secondary)' }}>
                            {att.last ? new Date(att.last).toLocaleDateString('en-GB') : '—'}
                          </td>
                          <td style={{ textAlign: 'center' }} title={`${rate.attended} days attended, ${rate.missed} missed`}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <div style={{ flex: 1, height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
                                <div style={{ width: `${pct ?? 0}%`, height: '100%', background: colour, borderRadius: 3 }} />
                              </div>
                              <span style={{ fontSize: 11, color: 'var(--text-secondary)', minWidth: 30 }}>{pct == null ? '—' : `${pct}%`}</span>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                })()}
              </tbody>
            </table>
          </div>

          {/* Attendance calendar modal */}
          {calendarFor && (() => {
            const { year, month } = calendarMonth
            const firstDay = new Date(year, month, 1)
            const startWeekday = (firstDay.getDay() + 6) % 7 // Monday-first
            const daysInMonth = new Date(year, month + 1, 0).getDate()

            // All club training days this month (any student's attendance)
            const allTrainingDays = new Set(
              attendance
                .map(a => a.session_date || a.attended_at?.split('T')[0])
                .filter(d => d && new Date(d).getFullYear() === year && new Date(d).getMonth() === month)
            )
            // Distinct classes that ran each day (proxy: any class_id seen
            // in anyone's attendance that day), used to tell a day with
            // one class from a day with two, so this student's own
            // attendance can be shown as partial vs full accordingly.
            const distinctClassesByDate = {}
            attendance.forEach(a => {
              const d = a.session_date || a.attended_at?.split('T')[0]
              if (!d || new Date(d).getFullYear() !== year || new Date(d).getMonth() !== month) return
              ;(distinctClassesByDate[d] ||= new Set()).add(a.class_id || 'none')
            })
            // This student's attended days this month
            const attendedDays = new Set(
              attendance
                .filter(a => a.student_id === calendarFor.id)
                .map(a => a.session_date || a.attended_at?.split('T')[0])
                .filter(d => d && new Date(d).getFullYear() === year && new Date(d).getMonth() === month)
            )
            // This student's attended CLASSES per day, for the same reason
            const attendedClassIdsByDate = {}
            attendance.filter(a => a.student_id === calendarFor.id).forEach(a => {
              const d = a.session_date || a.attended_at?.split('T')[0]
              if (!d || new Date(d).getFullYear() !== year || new Date(d).getMonth() !== month) return
              ;(attendedClassIdsByDate[d] ||= new Set()).add(a.class_id || 'none')
            })

            const cells = []
            for (let i = 0; i < startWeekday; i++) cells.push(null)
            for (let d = 1; d <= daysInMonth; d++) cells.push(d)

            return (
              <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}
                onClick={() => setCalendarFor(null)}>
                <div className="card" style={{ width: '100%', maxWidth: 420 }} onClick={e => e.stopPropagation()}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <h2 style={{ fontSize: 15, fontWeight: 600 }}>{calendarFor.name}</h2>
                    <button onClick={() => setCalendarFor(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <button className="btn btn-sm" onClick={() => setCalendarMonth(m => m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 })}>←</button>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span>
                    <button className="btn btn-sm" onClick={() => setCalendarMonth(m => m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 })}>→</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, marginBottom: 8 }}>
                    {['Mo','Tu','We','Th','Fr','Sa','Su'].map(d => (
                      <div key={d} style={{ textAlign: 'center', fontSize: 10, color: 'var(--text-tertiary)' }}>{d}</div>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4 }}>
                    {cells.map((d, i) => {
                      if (d === null) return <div key={i} />
                      const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`
                      const attended = attendedDays.has(dateStr)
                      const wasTrainingDay = allTrainingDays.has(dateStr)
                      // Light green = attended some but not all of the
                      // classes that ran that day; dark green = attended
                      // everything.
                      const attendedCountToday = (attendedClassIdsByDate[dateStr] || new Set()).size
                      const possibleCountToday = Math.max((distinctClassesByDate[dateStr] || new Set()).size, 1)
                      const isPartialAttendance = attended && attendedCountToday > 0 && attendedCountToday < possibleCountToday
                      const bg = attended ? (isPartialAttendance ? '#8ED1B0' : '#1D9E75') : wasTrainingDay ? '#E24B4A' : 'transparent'
                      const fg = attended || wasTrainingDay ? '#fff' : 'var(--text-secondary)'
                      return (
                        <div key={i} title={attended ? 'Attended' : wasTrainingDay ? 'Missed' : ''} style={{
                          aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          borderRadius: 6, fontSize: 12, background: bg, color: fg,
                          border: !attended && !wasTrainingDay ? '1px solid var(--border)' : 'none',
                        }}>{d}</div>
                      )
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 14, marginTop: 14, fontSize: 11, color: 'var(--text-secondary)' }}>
                    <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#1D9E75', borderRadius: 2, marginRight: 4 }} />Attended</span>
                    <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#E24B4A', borderRadius: 2, marginRight: 4 }} />Missed</span>
                  </div>
                  <p style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 10 }}>
                    "Missed" means the club had a session that day and this student didn't attend — it doesn't check whether that specific class was actually on their schedule.
                  </p>
                </div>
              </div>
            )
          })()}
        </div>
      )}

      {/* Weight tracker */}
      {tab === 'weight' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
              Weight data from Fit II Fight sessions and Check-in weigh-ins. {sessions.filter(s => s.weight_before).length} entries recorded.
            </p>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Show weights:</span>
              {[1, 5, 10, 'all'].map(n => (
                <button key={n} onClick={() => setWeightViewN(n)} style={{
                  padding: '4px 10px', borderRadius: 20, fontSize: 11, cursor: 'pointer',
                  border: `1px solid ${weightViewN === n ? 'var(--text)' : 'var(--border-strong)'}`,
                  background: weightViewN === n ? 'var(--text)' : 'var(--bg)',
                  color: weightViewN === n ? 'var(--bg)' : 'var(--text-secondary)',
                }}>{n === 'all' ? 'All' : n === 1 ? 'Last' : `Last ${n}`}</button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Graph & values show:</span>
            {[['before', 'Before'], ['after', 'After'], ['both', 'Both']].map(([key, label]) => (
              <button key={key} onClick={() => setWeightMode(key)} style={{
                padding: '4px 10px', borderRadius: 20, fontSize: 11, cursor: 'pointer',
                border: `1px solid ${weightMode === key ? 'var(--text)' : 'var(--border-strong)'}`,
                background: weightMode === key ? 'var(--text)' : 'var(--bg)',
                color: weightMode === key ? 'var(--bg)' : 'var(--text-secondary)',
              }}>{label}</button>
            ))}
          </div>
          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>House</th>
                  <th style={{ textAlign: 'center' }}>Trend</th>
                  <th style={{ textAlign: 'center' }}>{weightViewN === 'all' ? 'All weights' : weightViewN === 1 ? 'Last weight' : `Last ${weightViewN} weights`}</th>
                  <th style={{ textAlign: 'center' }}>Current weight</th>
                  <th style={{ textAlign: 'center' }}>Comp weight</th>
                  <th style={{ textAlign: 'center' }}>% diff</th>
                  <th style={{ textAlign: 'center' }}>Entries</th>
                </tr>
              </thead>
              <tbody>
                {stats.filter(s => s.first_weight).sort((a,b) => Math.abs(parseFloat(b.weight_change||0)) - Math.abs(parseFloat(a.weight_change||0))).map(s => {
                  const colour = HOUSE_COLOURS[s.house] || '#888'
                  const change = changeOverLastN(s.weight_history, weightViewN, weightMode)
                  const values = valuesOverLastN(s.weight_history, weightViewN, weightMode)
                  const compNum = parseCompWeight(s.comp_weight)
                  const modeValues = s.weight_history?.map(d => getModeValue(d, weightMode)).filter(v => v != null) || []
                  const currentNum = modeValues.length ? modeValues[modeValues.length - 1] : null
                  const pctDiff = (compNum && currentNum) ? (((currentNum - compNum) / compNum) * 100).toFixed(1) : null
                  const sessionCount = sessions.filter(f => f.student_id === s.id && f.weight_before).length
                  return (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 500 }}><Link to={studentProfileLink(s)} style={{ color: 'var(--text)', textDecoration: 'underline' }}>{s.name}</Link></td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: colour, display: 'inline-block' }} />
                          {s.house}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <Sparkline data={s.weight_history} colour={colour} onClick={() => openWeightSheet(s)} mode={weightMode} />
                      </td>
                      <td style={{ textAlign: 'center', cursor: 'pointer' }} onClick={() => openWeightSheet(s)}>
                        <div style={{ display: 'flex', gap: 4, justifyContent: 'center', flexWrap: 'wrap', maxWidth: 220 }}>
                          {values.map((v, i) => (
                            <span key={i} title={v.date ? new Date(v.date).toLocaleDateString('en-GB') : ''}
                              style={{ fontSize: 12, fontWeight: i === values.length - 1 ? 700 : 400, color: i === values.length - 1 ? 'var(--text)' : 'var(--text-secondary)' }}>
                              {v.value}{i < values.length - 1 ? 'kg →' : 'kg'}
                            </span>
                          ))}
                          {values.length === 0 && <span style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>—</span>}
                        </div>
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 700, fontSize: 14, cursor: 'pointer' }} onClick={() => openWeightSheet(s)}>
                        {currentNum ? `${currentNum}kg` : '—'}
                      </td>
                      <td style={{ textAlign: 'center', fontSize: 13 }} onClick={e => e.stopPropagation()}>
                        <input defaultValue={s.comp_weight || ''} placeholder="e.g. -60kg"
                          onBlur={e => { if (e.target.value !== (s.comp_weight || '')) saveCompWeight(s.id, e.target.value || null) }}
                          style={{ width: 90, padding: '4px 6px', fontSize: 12, textAlign: 'center', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 600, fontSize: 13, color: pctDiff === null ? 'var(--text-tertiary)' : parseFloat(pctDiff) > 0 ? '#a32d2d' : parseFloat(pctDiff) < 0 ? '#1d9e75' : 'var(--text-secondary)' }}>
                        {pctDiff !== null ? `${pctDiff > 0 ? '+' : ''}${pctDiff}%` : '—'}
                      </td>
                      <td style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }} onClick={() => openWeightSheet(s)}>{sessionCount}</td>
                    </tr>
                  )
                })}
                {stats.filter(s => s.first_weight).length === 0 && (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: 32, color: 'var(--text-tertiary)' }}>No weight data yet — log sessions in Fit II Fight or Check-in</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Full spreadsheet view — all weight entries for one athlete, editable */}
          {weightSheetFor && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}
              onClick={() => setWeightSheetFor(null)}>
              <div className="card" style={{ width: '100%', maxWidth: 560, maxHeight: 'calc(var(--kc-vh, 1vh) * 85)', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <h2 style={{ fontSize: 16, fontWeight: 600 }}>{weightSheetFor.name} — all weight entries</h2>
                  <button onClick={() => setWeightSheetFor(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
                </div>
                <button className="btn btn-sm btn-primary" style={{ marginBottom: 10 }} onClick={addSheetEntry}>+ Add entry (today)</button>
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th style={{ textAlign: 'center' }}>Before (kg)</th>
                      <th style={{ textAlign: 'center' }}>After (kg)</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheetEntries.map(entry => (
                      <tr key={entry.id}>
                        <td style={{ fontSize: 12 }}>{new Date(entry.session_date).toLocaleDateString('en-GB')}</td>
                        <td style={{ textAlign: 'center' }}>
                          <input type="number" step="0.1" defaultValue={entry.weight_before ?? ''}
                            onBlur={e => { const v = e.target.value === '' ? null : parseFloat(e.target.value); if (v !== entry.weight_before) saveSheetEntry({ ...entry, weight_before: v }) }}
                            style={{ width: 64, padding: '3px 5px', fontSize: 12, textAlign: 'center', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <input type="number" step="0.1" defaultValue={entry.weight_after ?? ''}
                            onBlur={e => { const v = e.target.value === '' ? null : parseFloat(e.target.value); if (v !== entry.weight_after) saveSheetEntry({ ...entry, weight_after: v }) }}
                            style={{ width: 64, padding: '3px 5px', fontSize: 12, textAlign: 'center', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
                        </td>
                        <td>
                          {savingEntry === entry.id
                            ? <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>saving…</span>
                            : <button onClick={() => deleteSheetEntry(entry)} style={{ background: 'none', border: '1px solid #a32d2d', color: '#a32d2d', borderRadius: 6, padding: '2px 7px', fontSize: 10, cursor: 'pointer' }}>Delete</button>}
                        </td>
                      </tr>
                    ))}
                    {sheetEntries.length === 0 && (
                      <tr><td colSpan={4} style={{ textAlign: 'center', padding: 20, color: 'var(--text-tertiary)' }}>No entries yet</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
