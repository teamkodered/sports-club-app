import { useEffect, useState, useCallback } from 'react'
import { useDisplayScale } from '../lib/displayScale.js'
import { useNavigate, useSearchParams } from 'react-router-dom'
import MessagePrompt, { recipientFromStudent } from '../components/crm/MessagePrompt.jsx'
import { supabase } from '../lib/supabase.js'
import { fetchAll } from '../lib/fetchAll.js'
import { isPastAssignment, askAssignmentDates, insertAssignment, endAssignment } from '../lib/classAssignments.jsx'
import { openWelcomePack } from '../components/shared/WelcomePack.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { useBackableTab } from '../hooks/useBackableTab.js'
import { useSyncedPreference } from '../hooks/useSyncedPreference.js'
import StudentProfile from '../components/students/StudentProfile.jsx'
import { studentProfileLink } from '../lib/studentLinks.js'
import { matchesSearch } from '../lib/searchMatch.js'

const HOUSE_COLOURS = {
  'Dragon House': '#E24B4A', 'Super House': '#378ADD',
  'Ice House': '#1D9E75', 'Jet House': '#EF9F27',
}

const ALL_COLUMNS = [
  { key: 'student_ref',       label: 'ID',          sortable: true  },
  { key: 'first_name',        label: 'First name',  sortable: true  },
  { key: 'last_name',         label: 'Last name',   sortable: true  },
  { key: 'age',               label: 'Age',         sortable: true  },
  { key: 'house',             label: 'House',       sortable: true  },
  { key: 'grade',             label: 'Grade',       sortable: true  },
  { key: 'class_schedule',    label: 'Class',       sortable: true  },
  { key: 'class_time',        label: 'Time',        sortable: true  },
  { key: 'groups',            label: 'Groups',      sortable: true  },
  { key: 'in_comp',           label: 'In comp',     sortable: true  },
  { key: 'status',            label: 'Status',      sortable: true  },
  { key: 'role',              label: 'Role',        sortable: true  },
  { key: 'email',             label: 'Email',       sortable: true  },
  { key: 'phone',             label: 'Phone',       sortable: false },
  { key: 'joined_date',       label: 'Joined',      sortable: true  },
  { key: 'signed_up',         label: 'Signed up',   sortable: true  },   // when their record was added (sign-up form / added in the app)
  { key: 'trained_for',       label: 'Trained (mo)',sortable: true  },
  { key: 'media',             label: 'Media',       sortable: true  },
  { key: 'house_points',      label: 'H pts',       sortable: true  },
  { key: 'stopped_at',        label: 'Date Stopped',sortable: true  },
]

const DEFAULT_VISIBLE = ['student_ref','first_name','last_name','age','house','grade','class_schedule','class_time','groups','in_comp','status','media','house_points']

function SortTh({ col, label, sortKey, sortDir, onSort, style = {} }) {
  const active = sortKey === col
  return (
    <th onClick={() => onSort(col)} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap', ...style }}>
      {label}<span style={{ marginLeft: 4, fontSize: 9, opacity: active ? 1 : 0.35 }}>{active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>
    </th>
  )
}

// Groups column header: arrow keeps the normal sort-toggle behaviour,
// clicking the word opens a dropdown to filter down to one group
// instead (reuses the same groupFilter state as the toolbar dropdown
// above the table).
const GROUP_FILTER_OPTIONS = [['kr', 'KR'], ['pts', 'PTs'], ['leader', 'Leader'], ['coach', 'Coach']]
function GroupFilterTh({ sortKey, sortDir, onSort, groupFilter, setGroupFilter, filterOpen, setFilterOpen }) {
  const active = sortKey === 'groups'
  const activeLabel = GROUP_FILTER_OPTIONS.find(([v]) => v === groupFilter)?.[1]
  return (
    <th style={{ whiteSpace: 'nowrap', position: 'relative' }}>
      <span onClick={e => { e.stopPropagation(); setFilterOpen(v => !v) }}
        style={{ cursor: 'pointer', userSelect: 'none', textDecoration: activeLabel ? 'underline' : 'none' }}>
        {activeLabel ? `Groups: ${activeLabel}` : 'Groups'}
      </span>
      <span onClick={e => { e.stopPropagation(); onSort('groups') }}
        style={{ marginLeft: 4, fontSize: 9, opacity: active ? 1 : 0.35, cursor: 'pointer', padding: '4px 2px' }}>
        {active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
      </span>
      {filterOpen && (
        <div className="card" onClick={e => e.stopPropagation()}
          style={{ position: 'absolute', top: '100%', left: 0, zIndex: 25, padding: 6, minWidth: 130, marginTop: 2 }}>
          <button onClick={() => { setGroupFilter(''); setFilterOpen(false) }}
            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '5px 8px', borderRadius: 6, fontSize: 12, background: !groupFilter ? 'var(--bg-secondary)' : 'none', border: 'none', cursor: 'pointer', fontWeight: !groupFilter ? 600 : 400, fontFamily: 'var(--font-sans)', color: 'var(--text)' }}>
            All groups
          </button>
          {GROUP_FILTER_OPTIONS.map(([val, label]) => (
            <button key={val} onClick={() => { setGroupFilter(val); setFilterOpen(false) }}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '5px 8px', borderRadius: 6, fontSize: 12, background: groupFilter === val ? 'var(--bg-secondary)' : 'none', border: 'none', cursor: 'pointer', fontWeight: groupFilter === val ? 600 : 400, fontFamily: 'var(--font-sans)', color: 'var(--text)' }}>
              {label}
            </button>
          ))}
        </div>
      )}
    </th>
  )
}

const STATUS_CHOICES = [['active', 'Active'], ['pending', 'Pending'], ['stopped', 'Stopped'], ['not_started', 'Not started']]

export default function StudentDatabase() {
  const { isAdmin, profile, viewAsStudentIds } = useAuth()
  // 🎁 new members whose welcome pack hasn't been given or sent yet (admins)
  const [packsToGive, setPacksToGive] = useState(new Set())
  useEffect(() => {
    if (!isAdmin) return
    const load = () => supabase.from('welcome_packs').select('student_id').eq('status', 'to_give').then(({ data }) => setPacksToGive(new Set((data || []).map(r => r.student_id))))
    load(); window.addEventListener('kc-welcome-pack-changed', load)
    return () => window.removeEventListener('kc-welcome-pack-changed', load)
  }, [isAdmin])
  const packBadge = id => packsToGive.has(id) && (
    <span role="button" tabIndex={0} title="Welcome pack to give" onClick={e => { e.stopPropagation(); e.preventDefault(); openWelcomePack(id) }}
      style={{ fontSize: 12, fontWeight: 700, color: '#EF9F27', border: '1px solid #EF9F27', background: '#EF9F2722', borderRadius: 12, padding: '2px 8px', flexShrink: 0, cursor: 'pointer' }}>🎁 Pack</span>
  )
  // 📱 phones get cards (Table view still available)
  const [isPhoneW, setIsPhoneW] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches)
  useEffect(() => { const mq = window.matchMedia('(max-width: 640px)'), on = () => setIsPhoneW(mq.matches); mq.addEventListener?.('change', on); return () => mq.removeEventListener?.('change', on) }, [])
  const [phoneTable, setPhoneTable] = useState(false), [phoneShow, setPhoneShow] = useState(50)
  // intro session dates from their enquiries (shown on Not started / pending cards)
  const [introByMember, setIntroByMember] = useState({})
  useEffect(() => {
    supabase.from('enquiries').select('linked_member_id, intro_date').not('linked_member_id', 'is', null).not('intro_date', 'is', null)
      .then(({ data }) => setIntroByMember(Object.fromEntries((data || []).map(e => [e.linked_member_id, e.intro_date]))), () => {})
  }, [])
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [students, setStudents]       = useState([])
  const [filtered, setFiltered]       = useState([])
  const [loading, setLoading]         = useState(true)
  const [search, setSearch]           = useState('')
  const [flashId, setFlashId] = useState(null)
  const backTo = searchParams.get('back') || ''
  useEffect(() => {
    const id = searchParams.get('flash')
    if (!id || !students.length) return
    const st = students.find(x => x.id === id)
    if (st) setSearch('')
    setFlashId(id)
    const t1 = setTimeout(() => document.querySelector(`[data-sid="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250)
    const t2 = setTimeout(() => setFlashId(null), 3500)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [searchParams.get('flash'), students.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const [tab, setTab]                 = useBackableTab('PKA')
  const [houseFilter, setHouseFilter] = useState('')
  const [groupFilter, setGroupFilter] = useState('')
  const [groupFilterOpen, setGroupFilterOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [joinedFilter, setJoinedFilter] = useState('')   // 'month' = joined this calendar month (from the CRM cards)
  const [selected, setSelected]       = useState(null)
  const [pendingStatusChanges, setPendingStatusChanges] = useState({}) // studentId -> previewed status, not yet saved
  const [allClasses, setAllClasses] = useState([])
  const [allAssignments, setAllAssignments] = useState([])
  const [addingClassFor, setAddingClassFor] = useState(null) // student id currently showing the add-class row
  const [addClassSelection, setAddClassSelection] = useState('')
  const [savingClassAdd, setSavingClassAdd] = useState(false)
  const [stopping, setStopping]       = useState(null)
  const [roleEdit, setRoleEdit]       = useState(null)
  const [sortKey, setSortKey]         = useState('last_name')
  const [studentsZoom, setStudentsZoom] = useSyncedPreference('students_zoom_v2', 100)   // 100% = the old 150% on a PC
  const displayScale = useDisplayScale()
  const [sortDir, setSortDir]         = useState('asc')
  const [visibleCols, setVisibleCols] = useSyncedPreference('students_visible_cols', DEFAULT_VISIBLE)
  const [showColPicker, setShowColPicker] = useState(false)
  const [belts, setBelts] = useState({ junior: [], senior: [], krba: [] })

  // Load belt/level options for inline grade editing
  useEffect(() => {
    supabase.from('settings').select('key,value').in('key', ['pka_junior_belts', 'pka_senior_belts', 'krba_levels'])
      .then(({ data }) => {
        const map = Object.fromEntries((data || []).map(r => [r.key, r.value]))
        setBelts({ junior: map.pka_junior_belts || [], senior: map.pka_senior_belts || [], krba: map.krba_levels || [] })
      })
  }, [])

  function toggleCol(key) {
    setVisibleCols(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  }

  // pending for over a week -> Not started (admins), then load so the lists are right straight away
  useEffect(() => { (isAdmin ? supabase.rpc('kc_auto_not_started').then(() => {}, () => {}) : Promise.resolve()).then(() => load()) }, [])
  useEffect(() => {
    supabase.from('classes').select('*').eq('active', true).order('day_of_week').order('start_time')
      .then(({ data }) => setAllClasses(data || []))
  }, [])
  useEffect(() => {
    loadAllAssignments()
  }, [])

  async function loadAllAssignments() {
    const { data } = await supabase.from('student_class_assignments').select('*, classes(*)')
    setAllAssignments(data || [])
  }

  useEffect(() => {
    const id = searchParams.get('id')
    if (id && students.length > 0) {
      const found = students.find(s => s.id === id)
      if (found) setSelected(found)
    }
    // Links from the CRM tracker cards: /students?tab=PKA&group=venue_none&joined=month
    const t = searchParams.get('tab'), g = searchParams.get('group'), j = searchParams.get('joined'), sp = searchParams.get('stopped'), st = searchParams.get('status')
    if (sp !== null) setJoinedFilter(sp ? `stopped_${sp}` : '')
    if (st !== null) setStatusFilter(st || '')
    if (t) setTab(t)
    if (g !== null) setGroupFilter(g || '')
    if (j !== null) setJoinedFilter(j || '')
    const house = searchParams.get('house')
    if (house) setHouseFilter(house)
  }, [searchParams, students])

  async function load() {
    const { data } = await fetchAll(() => supabase
      .from('students')
      .select('*, members(id, auth_id, first_name, last_name, email, phone, date_of_birth, house_id, status, role, joined_date, stopped_at, houses(name))')
      .order('created_at').order('id'))
    setStudents(data || [])
    setLoading(false)
  }

  function toggleSort(key) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  function calcAge(dob) {
    if (!dob) return null
    return Math.floor((Date.now() - new Date(dob)) / (365.25 * 24 * 60 * 60 * 1000))
  }

  function getVal(s, key) {
    const m = s.members
    switch(key) {
      case 'student_ref':    return s.student_ref || ''
      case 'first_name':     return m?.first_name || ''
      case 'last_name':      return m?.last_name || ''
      case 'age':            return calcAge(m?.date_of_birth) || 0
      case 'house':          return s.house_name || m?.houses?.name || ''
      case 'grade':          return s.pka_belt || s.krba_level || ''
      case 'class_schedule': return s.class_schedule || ''
      case 'class_time':     return s.class_time || ''
      case 'groups':         return [s.is_kr&&'KR',s.is_pts&&'PTs',s.is_leader&&'L'].filter(Boolean).join(',')
      case 'in_comp':        return s.in_comp ? 1 : 0
      case 'status':         return m?.status || ''
      case 'role':           return m?.role || ''
      case 'email':          return m?.email || ''
      case 'joined_date':    return m?.joined_date || ''
      case 'signed_up':      return s.created_at || ''
      case 'trained_for':    return m?.joined_date ? Math.floor((Date.now()-new Date(m.joined_date))/(30*24*60*60*1000)) : 0
      case 'media':          return s.media_restriction || ''
      case 'house_points':   return s.house_points || 0
      case 'stopped_at':     return m?.stopped_at || ''
      default:               return ''
    }
  }

  useEffect(() => {
    let list = students.filter(s => {
      const isStopped = s.members?.status === 'stopped'
      const isNotStarted = s.members?.status === 'not_started'
      const isStoppedSquad = !!s.squad_stopped_at
      if (tab === 'Archived athletes') return !!s.archived_at
      if (tab === 'Stopped') return isStopped
      if (tab === 'Not Started') return isNotStarted
      if (tab === 'Stopped Squad') return isStoppedSquad
      if (isStopped || isNotStarted) return false
      return tab === 'All' ? true : s.discipline === tab
    })
    if (search) {
      list = list.filter(s =>
        matchesSearch(search, s.members?.first_name, s.members?.last_name, s.student_ref, s.members?.email, s.members?.phone)
      )
    }
    if (houseFilter) list = list.filter(s => (s.house_name || s.members?.houses?.name || '').trim().toLowerCase() === houseFilter.trim().toLowerCase())
    if (statusFilter) list = list.filter(s => s.members?.status === statusFilter)
    if (groupFilter === 'kr')     list = list.filter(s => s.is_kr)
    if (groupFilter === 'pts')    list = list.filter(s => s.is_pts)
    if (groupFilter === 'leader') list = list.filter(s => s.is_leader)
    if (groupFilter === 'coach')  list = list.filter(s => s.is_coach)
    if (groupFilter === 'none')   list = list.filter(s => !s.is_kr && !s.is_pts && !s.is_leader)
    if (groupFilter === 'venue_moorways')   list = list.filter(s => s.class_schedule === 'Moorways')
    if (groupFilter === 'venue_derbymoore') list = list.filter(s => s.class_schedule === 'Derby Moore')
    if (groupFilter === 'venue_krcentre')   list = list.filter(s => s.class_schedule && s.class_schedule !== 'Moorways' && s.class_schedule !== 'Derby Moore')
    if (viewAsStudentIds) list = list.filter(s => viewAsStudentIds.has(s.id))   // admin previewing as a head coach
    if (groupFilter === 'venue_none')       list = list.filter(s => s.discipline === 'PKA' && !s.class_schedule)   // No class / pending
    if (joinedFilter === 'month') { const pre = new Date().toISOString().slice(0, 7); list = list.filter(s => s.members?.joined_date?.startsWith(pre)) }
    if (joinedFilter === '30d') { const from = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10); list = list.filter(s => (s.members?.joined_date || '') >= from) }
    if (joinedFilter === 'stopped_30d') { const from = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10); list = list.filter(s => (s.members?.stopped_at || '').slice(0, 10) >= from) }
    if (roleFilter) list = list.filter(s => s.members?.role === roleFilter)

    list = [...list].sort((a, b) => {
      const aVal = getVal(a, sortKey)
      const bVal = getVal(b, sortKey)
      if (typeof aVal === 'number') return sortDir === 'asc' ? aVal - bVal : bVal - aVal
      return sortDir === 'asc' ? String(aVal).localeCompare(String(bVal)) : String(bVal).localeCompare(String(aVal))
    })

    // Pending always at bottom unless sorting by status
    if (sortKey !== 'status') {
      list.sort((a, b) => {
        const aP = a.members?.status === 'pending' ? 1 : 0
        const bP = b.members?.status === 'pending' ? 1 : 0
        return aP - bP
      })
    }
    setFiltered(list)
  }, [search, tab, houseFilter, groupFilter, statusFilter, joinedFilter, students, sortKey, sortDir, viewAsStudentIds])

  const houses = (() => {
    const seen = new Map() // normalised key -> original display name (first one encountered)
    students.forEach(s => {
      const name = (s.house_name || s.members?.houses?.name || '').trim()
      if (!name) return
      const key = name.toLowerCase()
      if (!seen.has(key)) seen.set(key, name)
    })
    return [...seen.values()].sort()
  })()
  const activeStudentsCount = students.filter(s => s.members?.status !== 'stopped' && s.members?.status !== 'not_started').length
  const cols = ALL_COLUMNS.filter(c => visibleCols.includes(c.key) || (c.key === 'stopped_at' && tab === 'Stopped'))

  async function updateRole(memberId, role) {
    await supabase.from('members').update({ role }).eq('id', memberId)
    setStudents(prev => prev.map(s => s.member_id === memberId ? { ...s, members: { ...s.members, role } } : s))
  }

  async function updateStudentField(studentId, field, value) {
    const { error } = await supabase.from('students').update({ [field]: value }).eq('id', studentId)
    if (error) { alert('Error saving change: ' + error.message); return }
    setStudents(prev => prev.map(s => s.id === studentId ? { ...s, [field]: value } : s))
  }

  const [stopMsgFor, setStopMsgFor] = useState(null)
  async function setMemberStatus(student, status) {
    const memberId = student.member_id
    const payload = { status, stopped_at: status === 'stopped' ? new Date().toISOString() : null }
    const { error } = await supabase.from('members').update(payload).eq('id', memberId)
    if (error) { alert('Error updating status: ' + error.message); return }
    setStudents(prev => prev.map(s => s.id === student.id ? { ...s, members: { ...s.members, ...payload } } : s))
    // marked as stopped -> offer a stopped training message (Skip if not wanted)
    if (status === 'stopped' && student.members?.status !== 'stopped' && isAdmin) setStopMsgFor(recipientFromStudent(student))
  }

  function previewCycleStatus(student) {
    // Active → Pending → Stopped → Not started → Active. Once saved (Send) they move to that tab.
    const order = ['active', 'pending', 'stopped', 'not_started']
    const current = pendingStatusChanges[student.id] ?? student.members?.status ?? 'active'
    const currentIdx = order.indexOf(current)
    const next = order[(currentIdx + 1) % order.length]
    setPendingStatusChanges(prev => ({ ...prev, [student.id]: next }))
  }

  function previewSetStatus(student, status) {
    setPendingStatusChanges(prev => ({ ...prev, [student.id]: status }))
  }

  async function commitPendingStatus(student) {
    const pending = pendingStatusChanges[student.id]
    if (!pending) return
    await setMemberStatus(student, pending)
    setPendingStatusChanges(prev => { const next = { ...prev }; delete next[student.id]; return next })
  }

  async function handleClassTimeChange(student, newTime) {
    if (newTime && !/^\d{1,2}:\d{2}$/.test(newTime)) { alert('Please enter a time like 11:00'); return }
    const normalised = newTime ? newTime.padStart(5, '0') : null
    await updateStudentField(student.id, 'class_time', normalised)
    if (!normalised) return

    const matchesExisting = allClasses.some(cl => cl.start_time?.slice(0,5) === normalised)
    if (matchesExisting) return

    if (!confirm(`No class currently exists at ${normalised}. Create one now so times only ever reflect real classes?`)) return
    const day = prompt('What day of the week is this class on? (e.g. Sunday)')
    if (!day) return
    const name = prompt('Class name?', `${day} ${normalised} class`)
    if (!name) return
    const { data, error } = await supabase.from('classes').insert({ name, day_of_week: day, start_time: normalised, active: true, discipline: student.discipline || 'PKA' }).select('*').single()
    if (error) { alert('Error creating class: ' + error.message); return }
    setAllClasses(prev => [...prev, data].sort((a,b) => (a.day_of_week||'').localeCompare(b.day_of_week||'') || (a.start_time||'').localeCompare(b.start_time||'')))
  }

  async function addClassAssignment(studentId) {
    if (!addClassSelection) return
    setSavingClassAdd(true)
    const clA = allClasses.find(c => c.id === addClassSelection)
    const dates = await askAssignmentDates({ mode: 'add', label: clA ? `${clA.name} (${clA.day_of_week} ${clA.start_time?.slice(0, 5) || ''})` : '' })
    if (!dates) { setSavingClassAdd(false); return }
    const { data, error } = await insertAssignment({ student_id: studentId, class_id: addClassSelection, ...dates }, '*, classes(*)')
    if (error) { alert('Error adding class: ' + error.message); setSavingClassAdd(false); return }
    setAllAssignments(prev => [...prev, data])
    setAddClassSelection('')
    setSavingClassAdd(false)
  }

  async function removeClassAssignment(assignmentId) {
    const a = allAssignments.find(x => x.id === assignmentId)
    const d = await askAssignmentDates({ mode: 'remove', label: a?.classes ? `${a.classes.name} (${a.classes.day_of_week} ${a.classes.start_time?.slice(0, 5) || ''})` : '' })
    if (!d) return
    const { error } = await endAssignment(assignmentId, d.end_date)
    if (error) return alert('Error removing class: ' + error.message)
    setAllAssignments(prev => prev.map(x => x.id === assignmentId ? { ...x, end_date: d.end_date } : x))
  }

  async function updateGrade(s, value) {
    const field = s.discipline === 'KRBA' ? 'krba_level' : 'pka_belt'
    await updateStudentField(s.id, field, value)
  }

  async function toggleGroup(s, key) {
    await updateStudentField(s.id, key, !s[key])
  }

  if (loading) return <div className="loading">Loading students…</div>

  return (
    <div>
      {stopMsgFor && <MessagePrompt kind="stopped" recipients={[stopMsgFor]} onClose={() => setStopMsgFor(null)} />}
      {backTo && (
        <button className="btn btn-sm" style={{ marginBottom: 10 }}
          onClick={() => backTo.startsWith('athlete:') ? navigate(`/athletes?id=${backTo.slice(8)}`) : navigate(-1)}>
          ← {backTo.startsWith('athlete:') ? 'Back to athlete profile' : 'Back to register'}
        </button>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h1>Students</h1>
          <p>
            {tab === 'Stopped' ? `${filtered.length} stopped`
              : tab === 'Not Started' ? `${filtered.length} not started · pending students move here after a week -- ✓ Joined or ↩ Pending to bring them back`
              : tab === 'Stopped Squad' ? `${filtered.length} stopped a squad`
              : isAdmin ? `${filtered.length} of ${activeStudentsCount} students` : `${filtered.length} students`}   {/* club-wide total: admins only */}
          </p>
        </div>
        {/* Columns only changes the table -- hidden on a phone showing cards */}
        {(!isPhoneW || phoneTable) && <button className="btn btn-sm" onClick={() => setShowColPicker(v => !v)}>⚙️ Columns</button>}
      </div>

      {/* Column picker */}
      {showColPicker && (
        <div className="card" style={{ marginBottom: 12, padding: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Show / hide columns</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {ALL_COLUMNS.map(c => (
              <button key={c.key} onClick={() => toggleCol(c.key)} style={{
                padding: '4px 10px', borderRadius: 20, fontSize: 11, cursor: 'pointer',
                border: `1px solid ${visibleCols.includes(c.key) ? 'var(--text)' : 'var(--border-strong)'}`,
                background: visibleCols.includes(c.key) ? 'var(--text)' : 'var(--bg)',
                color: visibleCols.includes(c.key) ? 'var(--bg)' : 'var(--text-secondary)',
              }}>{c.label}</button>
            ))}
          </div>
          <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setVisibleCols(DEFAULT_VISIBLE)}>Reset to default</button>
        </div>
      )}

      {/* Discipline tabs */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', marginBottom: 12 }}>
        {['PKA', 'KRBA', 'All', 'Stopped', 'Not Started', 'Stopped Squad', 'Archived athletes'].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: '8px 18px', fontSize: 13, border: 'none', background: 'none', cursor: 'pointer',
            borderBottom: `2px solid ${tab === t ? 'var(--text)' : 'transparent'}`,
            color: tab === t ? 'var(--text)' : 'var(--text-secondary)',
            fontWeight: tab === t ? 500 : 400,
          }}>{t}</button>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search name, ID, email, phone…"
          style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
        {/* house / group / role / status: one column on the left */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 8, width: 'min(100%, 240px)' }}>
          <select value={houseFilter} onChange={e => setHouseFilter(e.target.value)}
            style={{ width: '100%', padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)' }}>
            <option value="">All houses</option>
            {houses.map(h => <option key={h}>{h}</option>)}
          </select>
          <select value={groupFilter} onChange={e => setGroupFilter(e.target.value)}
            style={{ width: '100%', padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)' }}>
            <option value="">All groups</option>
            <option value="kr">KR Squad</option>
            <option value="pts">PTs Squad</option>
            <option value="leader">Leaders</option>
            <option value="coach">Coaches</option>
            <option value="none">Main class only</option>
            <option value="venue_krcentre">KR Centre</option>
            <option value="venue_moorways">Moorways</option>
            <option value="venue_derbymoore">Derby Moore</option>
            <option value="venue_none">No class / pending</option>
          </select>
          {joinedFilter && (
            <button type="button" className="btn btn-sm" onClick={() => setJoinedFilter('')} title="Tap to clear this filter"
              style={{ borderColor: '#E24B4A', color: '#E24B4A' }}>{joinedFilter === 'month' ? 'New this month' : joinedFilter === '30d' ? 'Joined last 30 days' : 'Stopped last 30 days'} ✕</button>
          )}
          <select value={roleFilter || ''} onChange={e => setRoleFilter(e.target.value)}
            style={{ width: '100%', padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)' }}>
            <option value="">All roles</option>
            <option value="admin">Admin</option>
            <option value="coach">Coach</option>
            <option value="leader">Leader</option>
            <option value="member">Member</option>
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            style={{ width: '100%', padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)' }}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      <div className="desktop-only-zoom-controls" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Zoom:</span>
        <button className="btn btn-sm" onClick={() => setStudentsZoom(z => Math.max(70, z - 10))}>−</button>
        <span style={{ fontSize: 12, minWidth: 40, textAlign: 'center' }}>{studentsZoom}%</span>
        <button className="btn btn-sm" onClick={() => setStudentsZoom(z => Math.min(200, z + 10))}>+</button>
        {studentsZoom !== 100 && <button className="btn btn-sm" onClick={() => setStudentsZoom(100)}>Reset</button>}
      </div>
      {tab === 'Archived athletes' && (
        // stopped training -> archived: everything kept, off the registers, app login off
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>Athletes who stopped training. All their data is kept here -- they're off every register and their app login is switched off. Restore puts them back to active (login back on; add their classes again).</p>
          {filtered.length === 0 && <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No archived athletes.</p>}
          {filtered.map(st => { const m = st.members || {}; return (
            <div key={st.id} data-sid={st.id} className="card" style={{ padding: 12, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{m.first_name} {m.last_name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{st.discipline || ''}{st.is_kr ? ' · KR' : ''}{m.joined_date ? ` · started ${new Date(m.joined_date + 'T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : ''} · archived {new Date(st.archived_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{(st.wins || st.losses || st.draws) ? `Record ${st.wins || 0}W ${st.losses || 0}L ${st.draws || 0}D · ` : ''}{st.individual_points || 0} pts</div>
              </div>
              <button className="btn btn-sm" onClick={() => navigate(`/athletes?id=${st.id}`)}>Athlete data ›</button>
              <button className="btn btn-sm" onClick={() => setSelected(st)}>Student record</button>
              <button className="btn btn-sm btn-primary" onClick={async () => {
                if (!confirm(`Restore ${m.first_name} ${m.last_name} to active? Their app login is switched back on; add their classes again on their profile.`)) return
                const { error } = await supabase.from('members').update({ status: 'active', stopped_at: null }).eq('id', m.id)
                if (error) { alert('Could not restore: ' + error.message); return }
                setStudents(prev => prev.map(x => x.id === st.id ? { ...x, archived_at: null, members: { ...x.members, status: 'active', stopped_at: null } } : x))
              }}>↩ Restore</button>
            </div>
          ) })}
        </div>
      )}
      {/* 📱 phone: student cards (tap one for the full record, where every edit lives); Table view keeps the full table one tap away */}
      {tab !== 'Archived athletes' && isPhoneW && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn-sm" onClick={() => setPhoneTable(v => !v)} title={phoneTable ? 'Switch to cards' : 'Switch to table'} aria-label={phoneTable ? 'Switch to card view' : 'Switch to table view'} style={{ fontSize: 20, minWidth: 44, padding: '0 10px' }}>{phoneTable ? '🪪' : '📋'}</button>
            {!phoneTable && <>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Sort</label>
              <select value={sortKey} onChange={e => { setSortKey(e.target.value); setSortDir('asc') }} style={{ fontSize: 13 }}>
                {ALL_COLUMNS.filter(c => c.sortable).map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <button type="button" className="btn btn-sm" aria-label="Reverse the order" onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')}>{sortDir === 'asc' ? '↑ A–Z' : '↓ Z–A'}</button>
            </>}
          </div>
        </div>
      )}
      {tab !== 'Archived athletes' && isPhoneW && !phoneTable && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.length === 0 && <div className="card" style={{ textAlign: 'center', color: 'var(--text-tertiary)' }}>No students found</div>}
          {filtered.slice(0, phoneShow).map(s => {
            const m = s.members || {}, houseName = s.house_name || m?.houses?.name, colour = HOUSE_COLOURS[houseName] || '#888'
            const st = pendingStatusChanges[s.id] || m.status || 'active'
            const age = m.date_of_birth ? Math.floor((Date.now() - new Date(m.date_of_birth)) / (365.25 * 864e5)) : null
            const stCol = { active: '#1D9E75', pending: '#EF9F27', stopped: '#E24B4A', not_started: '#8B5CF6' }[st] || '#888'
            return (
              <div key={s.id} className="card" style={{ padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
                <button type="button" onClick={() => setSelected(s)} aria-label={`Open ${m.first_name} ${m.last_name}`}
                  style={{ width: 48, height: 48, borderRadius: 12, flexShrink: 0, border: 'none', padding: 0, overflow: 'hidden', background: colour + '33', color: colour, fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>
                  {s.photo_url ? <img src={s.photo_url} alt="" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : `${(m.first_name || '')[0] || ''}${(m.last_name || '')[0] || ''}`}
                </button>
                <button type="button" onClick={() => setSelected(s)} style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', padding: 0, textAlign: 'left', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.first_name} {m.last_name}</span>
                    <span style={{ fontSize: 10, color: stCol, border: `1px solid ${stCol}77`, borderRadius: 8, padding: '0 6px', flexShrink: 0 }}>{st === 'not_started' ? 'not started' : st}</span>
                    {packBadge(s.id)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {age != null ? `${age} · ` : ''}{s.pka_belt || s.krba_level || 'Ungraded'} · {s.class_schedule || '—'} {s.class_time || ''} · <span style={{ color: colour }}>{houseName || 'No house'}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)', display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                    {introByMember[m.id] && <span style={{ color: '#8B5CF6' }}>Intro {new Date(String(introByMember[m.id]).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB')}</span>}
                    {m.joined_date && <span>{(m.status || 'active') === 'active' ? 'Joined' : 'Signed up'} {new Date(m.joined_date + 'T12:00:00').toLocaleDateString('en-GB')}</span>}
                    {tab === 'Stopped' && m.stopped_at && <span>Stopped {new Date(m.stopped_at).toLocaleDateString('en-GB')}</span>}
                    <span style={{ color: s.media_restriction === 'Yes' ? '#1D9E75' : '#E24B4A' }}>{s.media_restriction === 'Yes' ? 'Media OK' : s.media_restriction === 'Limited' ? 'Media limited' : s.media_restriction === 'No' ? '⚠ Media No' : 'Media not asked'}</span>
                    <span>{s.house_points || 0} pts</span>
                    {[s.is_kr && 'KR', s.discipline === 'KRBA' && 'KRBA', s.is_pts && 'PTs', s.is_leader && 'Leader', s.is_coach && 'Coach', s.in_comp && 'In comp'].filter(Boolean).map(g => <span key={g} style={{ color: '#8FC3F5' }}>{g}</span>)}
                    {s.student_ref && <span>{s.student_ref}</span>}
                  </div>
                </button>
                {isAdmin && m.status === 'not_started' && tab === 'Not Started' ? (
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <button className="btn btn-sm" onClick={() => setMemberStatus(s, 'active')}>✓ Joined</button>
                    <button className="btn btn-sm" onClick={() => setMemberStatus(s, 'pending')}>↩ Pending</button>
                  </span>
                ) : isAdmin ? (
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'stretch' }}>
                    <select aria-label="Status" value={st} onChange={e => previewSetStatus(s, e.target.value)} style={{ color: stCol, borderColor: stCol + '88', fontSize: 13, minHeight: 36 }}>
                      {STATUS_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    {pendingStatusChanges[s.id] && pendingStatusChanges[s.id] !== (m.status || 'active') && <button className="btn btn-sm btn-primary" onClick={() => commitPendingStatus(s)}>Save</button>}
                  </span>
                ) : <button className="btn btn-sm" onClick={() => setSelected(s)}>Open</button>}
              </div>
            )
          })}
          {filtered.length > phoneShow && <button className="btn" onClick={() => setPhoneShow(n => n + 50)}>Show more ({filtered.length - phoneShow} left)</button>}
        </div>
      )}
      {tab !== 'Archived athletes' && (!isPhoneW || phoneTable) && <div className="card kc-sticky-head" style={{ padding: 0, overflow: 'auto', maxHeight: `calc((var(--kc-vh, 1vh) * 100 - 140px) * 100 / ${studentsZoom * displayScale.table})`, zoom: `${studentsZoom * displayScale.table}%` }}>   {/* height kept to the screen whatever the zoom */}
        <table>
          <thead>
            <tr>
              {cols.map(c => {
                if (c.key === 'in_comp') {
                  const relevant = filtered.filter(s => s.is_kr || s.discipline === 'KRBA')
                  const inCount = relevant.filter(s => s.in_comp).length
                  const outCount = relevant.length - inCount
                  return <SortTh key={c.key} col={c.key} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}
                    label={<>In comp<div style={{ fontSize: 9, fontWeight: 400, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>{inCount} in · {outCount} out</div></>} />
                }
                if (c.key === 'groups') {
                  return <GroupFilterTh key={c.key} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}
                    groupFilter={groupFilter} setGroupFilter={setGroupFilter} filterOpen={groupFilterOpen} setFilterOpen={setGroupFilterOpen} />
                }
                return c.sortable
                  ? <SortTh key={c.key} col={c.key} label={c.label} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort}
                      style={c.key === 'first_name' ? { position: 'sticky', left: 0, zIndex: 13, background: 'var(--bg)' }
                        : c.key === 'last_name' ? { position: 'sticky', left: 100, zIndex: 13, background: 'var(--bg)' } : {}} />
                  : <th key={c.key}>{c.label}</th>
              })}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={cols.length + 1} style={{ textAlign: 'center', padding: 40, color: 'var(--text-tertiary)' }}>No students found</td></tr>
            ) : filtered.map(s => {
              const m = s.members
              const houseName = s.house_name || m?.houses?.name
              const colour = HOUSE_COLOURS[houseName] || '#888'
              const age = calcAge(m?.date_of_birth)
              const isPending = m?.status === 'pending'
              const groups = [s.is_kr&&'KR', s.is_pts&&'PTs', s.is_leader&&'Leader', s.is_coach&&'Coach'].filter(Boolean)

              return (
                <tr key={s.id} data-sid={s.id} className={flashId === s.id ? 'kc-flash-row' : undefined} style={isPending ? { background: '#fef9e744', borderLeft: '3px solid #EF9F27' } : {}}>
                  {cols.map(c => {
                    switch(c.key) {
                      case 'student_ref': return (
                        <td key={c.key}>
                          <button onClick={() => setSelected(s)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#185fa5', fontSize: 11, fontWeight: 600, padding: 0, textDecoration: 'underline', fontFamily: 'monospace' }}>
                            {s.student_ref || '—'}
                          </button>
                        </td>
                      )
                      case 'first_name':  return (
                        <td key={c.key} className="register-name-cell" style={{ position: 'sticky', left: 0, zIndex: 1, background: 'var(--bg)', minWidth: 100 }}>
                          <a href={studentProfileLink(s)}
                            onClick={e => { e.preventDefault(); navigate(studentProfileLink(s)) }}
                            className="register-name-text"
                            style={{ color: 'var(--text)', fontWeight: 500, textDecoration: 'none', cursor: 'pointer' }}>
                            {m?.first_name}
                          </a>{packsToGive.has(s.id) && <> {packBadge(s.id)}</>}
                        </td>
                      )
                      case 'last_name':   return (
                        <td key={c.key} className="register-name-cell" style={{ position: 'sticky', left: 100, zIndex: 1, background: 'var(--bg)', minWidth: 100 }}>
                          <a href={studentProfileLink(s)}
                            onClick={e => { e.preventDefault(); navigate(studentProfileLink(s)) }}
                            className="register-name-text"
                            style={{ color: 'var(--text)', fontWeight: 500, textDecoration: 'none', cursor: 'pointer' }}>
                            {m?.last_name}
                          </a>
                        </td>
                      )
                      case 'age':         return <td key={c.key} style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{age || '—'}</td>
                      case 'house':       return (
                        <td key={c.key}>
                          {isAdmin ? (
                            <select value={houseName || ''} onChange={e => updateStudentField(s.id, 'house_name', e.target.value || null)}
                              style={{ fontSize: 12, padding: '3px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }}>
                              <option value="">— No house —</option>
                              {Object.keys(HOUSE_COLOURS).map(h => <option key={h} value={h}>{h}</option>)}
                            </select>
                          ) : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: colour, display: 'inline-block', flexShrink: 0 }} />
                              {houseName || '—'}
                            </span>
                          )}
                        </td>
                      )
                      case 'grade':        return (
                        <td key={c.key}>
                          {isAdmin ? (
                            <select
                              value={s.discipline === 'KRBA' ? (s.krba_level || '') : (s.pka_belt || '')}
                              onChange={e => updateGrade(s, e.target.value || null)}
                              style={{ fontSize: 12, padding: '3px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }}>
                              <option value="">— Select —</option>
                              {(s.discipline === 'KRBA' ? belts.krba : (age < 16 ? belts.junior : belts.senior)).map(b => <option key={b}>{b}</option>)}
                            </select>
                          ) : <span style={{ fontSize: 12 }}>{s.pka_belt || s.krba_level || '—'}</span>}
                        </td>
                      )
                      case 'class_schedule': return (
                        <td key={c.key} style={{ position: 'relative' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            {isAdmin && (() => {
                              const studentAssignments = allAssignments.filter(a => a.student_id === s.id && !isPastAssignment(a))
                              const hasExtra = studentAssignments.length > 0
                              return (
                                <div style={{ position: 'relative' }}>
                                  <button onClick={() => { const opening = addingClassFor !== s.id; setAddingClassFor(opening ? s.id : null); if (opening) loadAllAssignments() }}
                                    title={hasExtra ? `${studentAssignments.length} extra class${studentAssignments.length === 1 ? '' : 'es'} assigned — click to view/add` : 'Add an extra class for this student'}
                                    style={{
                                      background: hasExtra ? '#1D9E7520' : 'none',
                                      border: `1px solid ${hasExtra ? '#1D9E75' : 'var(--border-strong)'}`,
                                      borderRadius: 4, cursor: 'pointer', fontSize: 11, width: 18, height: 18, lineHeight: 1, padding: 0,
                                      color: hasExtra ? '#1D9E75' : 'var(--text-secondary)', fontWeight: hasExtra ? 700 : 400,
                                    }}>+</button>
                                  {addingClassFor === s.id && (
                                    <div className="card" style={{ position: 'absolute', top: '100%', left: 0, zIndex: 30, width: 260, marginTop: 4, padding: 10 }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                        <span style={{ fontSize: 12, fontWeight: 600 }}>Extra classes</span>
                                        <button onClick={() => setAddingClassFor(null)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 14 }}>×</button>
                                      </div>
                                      {studentAssignments.length > 0 && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
                                          {studentAssignments.map(a => (
                                            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 8px', background: 'var(--bg-secondary)', borderRadius: 6, fontSize: 12 }}>
                                              <span>{a.classes?.name} ({a.classes?.day_of_week} {a.classes?.start_time?.slice(0,5)})</span>
                                              <button onClick={() => removeClassAssignment(a.id)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 13 }}>×</button>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      <div style={{ display: 'flex', gap: 6 }}>
                                        <select value={addClassSelection} onChange={e => setAddClassSelection(e.target.value)} style={{ flex: 1, fontSize: 12 }}>
                                          <option value="">— Select a class —</option>
                                          {allClasses.filter(cl => !studentAssignments.some(a => a.class_id === cl.id)).map(cl => (
                                            <option key={cl.id} value={cl.id}>{cl.name} ({cl.day_of_week} {cl.start_time?.slice(0,5)})</option>
                                          ))}
                                        </select>
                                        <button className="btn btn-sm" style={{ fontSize: 11 }} disabled={!addClassSelection || savingClassAdd}
                                          onClick={() => addClassAssignment(s.id)}>{savingClassAdd ? '…' : 'Add'}</button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )
                            })()}
                            {isAdmin ? (
                              <select value={s.class_schedule || ''} onChange={e => updateStudentField(s.id, 'class_schedule', e.target.value || null)}
                                style={{ fontSize: 12, padding: '3px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }}>
                                <option value="">— Not set —</option>
                                <option>Monday</option>
                                <option>Tuesday</option>
                                <option>Wednesday</option>
                                <option>Thursday</option>
                                <option>Friday</option>
                                <option>Saturday</option>
                                <option>Sunday</option>
                                <option>Mon/Fri</option>
                                <option>Tue/Thu</option>
                                <option>Wed/Sun</option>
                                <option>Derby Moore</option>
                                <option>Moorways</option>
                              </select>
                            ) : <span style={{ fontSize: 12 }}>{s.class_schedule || '—'}</span>}
                          </div>
                        </td>
                      )
                      case 'class_time':   return (
                        <td key={c.key}>
                          {isAdmin ? (() => {
                            const allTimes = [...new Set(allClasses.map(cl => cl.start_time?.slice(0,5)).filter(Boolean))].sort()
                            return (
                              <>
                                <input list={`class-times-${s.id}`} defaultValue={s.class_time || ''}
                                  onBlur={e => handleClassTimeChange(s, e.target.value.trim())}
                                  placeholder="e.g. 11:00"
                                  style={{ width: 74, fontSize: 12, padding: '3px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
                                <datalist id={`class-times-${s.id}`}>
                                  {allTimes.map(t => <option key={t} value={t} />)}
                                </datalist>
                              </>
                            )
                          })() : <span style={{ fontSize: 12 }}>{s.class_time || '—'}</span>}
                        </td>
                      )
                      case 'groups':       return (
                        <td key={c.key}>
                          {isAdmin ? (
                            <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                              {[
                                { key: 'is_kr',     label: 'KR',     cls: 'badge-purple' },
                                { key: 'is_pts',    label: 'PTs',    cls: 'badge-blue' },
                                { key: 'is_leader', label: 'Leader', cls: 'badge-green' },
                                { key: 'is_coach',  label: 'Coach',  cls: 'badge-amber' },
                              ].map(g => (
                                <button key={g.key} onClick={() => toggleGroup(s, g.key)}
                                  className={`badge ${g.cls}`}
                                  style={{ fontSize: 9, cursor: 'pointer', border: 'none', opacity: s[g.key] ? 1 : 0.25 }}
                                  title={s[g.key] ? `Remove from ${g.label}` : `Add to ${g.label}`}>
                                  {g.label}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                              {groups.length > 0 ? groups.map(g => (
                                <span key={g} className={`badge ${g==='KR'?'badge-purple':g==='PTs'?'badge-blue':g==='Leader'?'badge-green':'badge-amber'}`} style={{ fontSize: 9 }}>{g}</span>
                              )) : <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>—</span>}
                            </div>
                          )}
                        </td>
                      )
                      case 'in_comp': {
                        const relevant = s.is_kr || s.discipline === 'KRBA'
                        return (
                          <td key={c.key} style={{ textAlign: 'center' }}>
                            {!relevant ? <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>—</span> : isAdmin ? (
                              <button onClick={() => toggleGroup(s, 'in_comp')}
                                className={`badge ${s.in_comp ? 'badge-green' : 'badge-gray'}`}
                                style={{ fontSize: 9, cursor: 'pointer', border: 'none' }}
                                title={s.in_comp ? 'Click to mark out of comp' : 'Click to mark in comp'}>
                                {s.in_comp ? 'In comp' : 'Out of comp'}
                              </button>
                            ) : (
                              <span className={`badge ${s.in_comp ? 'badge-green' : 'badge-gray'}`} style={{ fontSize: 9 }}>{s.in_comp ? 'In comp' : 'Out of comp'}</span>
                            )}
                          </td>
                        )
                      }
                      case 'status':      return (
                        <td key={c.key}>
                          {tab === 'Not Started' && m?.status === 'not_started' && isAdmin ? (
                            <span style={{ display: 'inline-flex', gap: 4 }}>
                              <button onClick={() => setMemberStatus(s, 'active')} className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} title="They've come back and joined -- make them active (their enquiry moves to Joined)">✓ Joined</button>
                              <button onClick={() => setMemberStatus(s, 'pending')} className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} title="Back to pending (another week to approve)">↩ Pending</button>
                            </span>
                          ) : tab === 'Stopped' && m?.status === 'stopped' ? (
                            <button onClick={isAdmin ? () => setMemberStatus(s, 'active') : undefined}
                              className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }}
                              title="Reactivate this student — restores them to the active list, keeping their previous class">
                              ↻ Restart
                            </button>
                          ) : (() => {
                            const pending = pendingStatusChanges[s.id]
                            const displayStatus = pending ?? m?.status ?? 'active'
                            return (
                              isAdmin ? (
                                <select aria-label="Status" value={displayStatus} onChange={e => previewSetStatus(s, e.target.value)}
                                  className={`badge ${displayStatus==='active'?'badge-green':displayStatus==='pending'?'badge-amber':displayStatus==='stopped'?'badge-red':'badge-gray'}`}
                                  style={{ fontSize: 10, cursor: 'pointer', border: 'none', outline: pending ? '2px dashed #378ADD' : 'none', outlineOffset: 2, fontFamily: 'inherit' }}
                                  title={pending ? 'Not saved yet -- press Save to confirm' : 'Pick a status, then Save'}>
                                  {STATUS_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                </select>
                              ) : (
                                <span className={`badge ${displayStatus==='active'?'badge-green':displayStatus==='pending'?'badge-amber':displayStatus==='stopped'?'badge-red':'badge-gray'}`} style={{ fontSize: 10 }}>
                                  {displayStatus === 'not_started' ? 'not started' : displayStatus}
                                </span>
                              )
                            )
                          })()}
                        </td>
                      )
                      case 'stopped_at':  return (
                        <td key={c.key} style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {m?.stopped_at ? new Date(m.stopped_at).toLocaleDateString('en-GB') : '—'}
                        </td>
                      )
                      case 'role':        return <td key={c.key} style={{ fontSize: 12, textTransform: 'capitalize' }}>{m?.role || '—'}</td>
                      case 'email':       return <td key={c.key} style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{m?.email?.includes('@kr-centre.placeholder') ? '—' : m?.email || '—'}</td>
                      case 'phone':       return <td key={c.key} style={{ fontSize: 12 }}>{m?.phone || '—'}</td>
                      case 'joined_date': return <td key={c.key} style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{m?.joined_date ? new Date(m.joined_date).toLocaleDateString('en-GB') : '—'}</td>
                      case 'signed_up': return <td key={c.key} style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{s.created_at ? new Date(s.created_at).toLocaleDateString('en-GB') : '—'}</td>
                      case 'trained_for': return (
                        <td key={c.key} style={{ fontSize: 12, textAlign: 'center' }}>
                          {m?.joined_date ? Math.floor((Date.now()-new Date(m.joined_date))/(30*24*60*60*1000)) : '—'}
                        </td>
                      )
                      case 'media':       return (
                        <td key={c.key} style={{ textAlign: 'center' }}>
                          {/* only an explicit Yes is OK for photos / video -- blank means never asked, so treat it as No */}
                          <span className={`badge ${s.media_restriction==='Yes'?'badge-green':s.media_restriction==='Limited'?'badge-amber':s.media_restriction==='No'?'badge-red':'badge-gray'}`} style={{ fontSize: 10 }}
                            title={s.media_restriction ? undefined : 'Media consent never given -- treat as No until they say Yes'}>
                            {s.media_restriction==='Yes'?'OK':s.media_restriction==='Limited'?'Limited':s.media_restriction==='No'?'⚠ No':'Not asked'}
                          </span>
                        </td>
                      )
                      case 'house_points': return <td key={c.key} style={{ textAlign: 'center', fontWeight: 600, fontSize: 13 }}>{s.house_points || 0}</td>
                      default: return <td key={c.key}>—</td>
                    }
                  })}
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-sm" onClick={() => setSelected(s)}>Edit</button>
                      {isAdmin && (
                        <button className="btn btn-sm" disabled={!pendingStatusChanges[s.id]}
                          style={pendingStatusChanges[s.id] ? { color: '#378ADD', border: '1px solid #378ADD' } : { opacity: 0.4 }}
                          onClick={() => commitPendingStatus(s)}
                          title={pendingStatusChanges[s.id] ? `Save as ${pendingStatusChanges[s.id]}` : 'Pick a status first to enable this'}>
                          Save
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>}

      {selected && (
        <StudentProfile student={selected} onClose={() => {
            setSelected(null)
            if (searchParams.get('id')) setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('id'); return next })
            load()
          }} isAdmin={isAdmin} />
      )}
    </div>
  )
}
