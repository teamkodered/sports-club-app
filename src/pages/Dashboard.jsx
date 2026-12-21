import { useEffect, useState, useRef } from 'react'
import KcIcon from '../components/shared/KcIcon.jsx'
import QuickEnquiry from '../components/dashboard/QuickEnquiry.jsx'
import InstallAppButton from '../components/shared/InstallAppButton.jsx'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.jsx'
import { useSyncedPreference } from '../hooks/useSyncedPreference.js'
import WebsiteProfiles from '../components/dashboard/WebsiteProfiles.jsx'
import MyGradingStudents from '../components/dashboard/MyGradingStudents.jsx'
import AwardsNominate from '../components/dashboard/AwardsNominate.jsx'
import BlackBeltList from '../components/dashboard/BlackBeltList.jsx'
import SendMoment from '../components/dashboard/SendMoment.jsx'
import { supabase } from '../lib/supabase.js'
import { fetchAll } from '../lib/fetchAll.js'
import { studentProfileLink } from '../lib/studentLinks.js'

const HOUSE_COLOURS = {
  'Dragon House': '#E24B4A', 'Super House': '#378ADD',
  'Ice House': '#1D9E75', 'Jet House': '#EF9F27',
}
const MEDAL_COLOURS = ['#F5C542', '#C0C7D0', '#CD7F32']   // gold, silver, bronze
// 🏅 league position in the app's own icon style: medal for 1st-3rd, a numbered badge after that
function Rank({ i }) {
  if (i < 3) return <span style={{ position: 'relative', display: 'inline-flex', width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }} aria-label={`Position ${i + 1}`}>
    <KcIcon name="medal" size={24} color={MEDAL_COLOURS[i]} />
    <b style={{ position: 'absolute', right: -3, bottom: -3, fontSize: 10, lineHeight: '14px', minWidth: 14, height: 14, borderRadius: 7, background: MEDAL_COLOURS[i], color: '#111', textAlign: 'center' }}>{i + 1}</b>
  </span>
  return <span aria-label={`Position ${i + 1}`} style={{ display: 'inline-flex', width: 22, height: 22, borderRadius: 11, border: '1.5px solid var(--border-strong, #3A434C)', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>{i + 1}</span>
}

export default function Dashboard() {
  const [showQuickEnquiry, setShowQuickEnquiry] = useState(false)
  const [recentOpen, setRecentOpen] = useState(false)   // Recent points starts folded   // 📞 Quick enquiry tile
  const [tilePrefs, setTilePrefs] = useSyncedPreference('dash_tiles', { order: [], hidden: [] })   // ✏️ tile order / hidden, per person
  const [editTiles, setEditTiles] = useState(false)
  const [tileDrag, setTileDrag] = useState(null)   // { key, order } while a tile is being dragged in Edit tiles
  const { profile, isAdmin, isHeadCoach, pageAccess } = useAuth()
  const [websiteWaiting, setWebsiteWaiting] = useState(0) // 🌐 website profile changes waiting for a coach
  const showWebsite = isAdmin   // website profile approvals: admins only
  // background jobs the Points-to-confirm card used to run when the Dashboard opened: monthly improvement
  // items and closing forgotten check-outs (the card itself is no longer on the Dashboard)
  useEffect(() => {
    supabase.rpc('kc_generate_monthly_improvements').then(() => {}, () => {})
    supabase.rpc('kc_auto_checkout').then(() => {}, () => {})
    if (isAdmin) supabase.rpc('kc_auto_not_started').then(() => {}, () => {})   // pending over a week -> Not started
  }, [])
  const [stats, setStats]         = useState({})
  const [memberBreakdownIndex, setMemberBreakdownIndex] = useState(0)
  const [athleteBreakdownIndex, setAthleteBreakdownIndex] = useState(0)
  const memberHoldTimerRef = useRef(null)
  const memberHoldFiredRef = useRef(false)
  const athleteHoldTimerRef = useRef(null)
  const athleteHoldFiredRef = useRef(false)

  const HOLD_MS = 450
  function handleMemberIconDown() {
    memberHoldFiredRef.current = false
    memberHoldTimerRef.current = setTimeout(() => { memberHoldFiredRef.current = true; setMemberBreakdownIndex(i => i + 1) }, HOLD_MS)
  }
  function handleMemberIconUp() {
    clearTimeout(memberHoldTimerRef.current)
  }
  function handleMemberIconClick(e) {
    // preventDefault on pointerup doesn't stop the browser's separate,
    // later click event from still firing and letting the parent Link
    // navigate -- this is the one that actually needs to intercept it.
    if (memberHoldFiredRef.current) { e.preventDefault(); e.stopPropagation() }
  }
  function handleAthleteIconDown() {
    athleteHoldFiredRef.current = false
    athleteHoldTimerRef.current = setTimeout(() => { athleteHoldFiredRef.current = true; setAthleteBreakdownIndex(i => i + 1) }, HOLD_MS)
  }
  function handleAthleteIconUp() {
    clearTimeout(athleteHoldTimerRef.current)
  }
  function handleAthleteIconClick(e) {
    if (athleteHoldFiredRef.current) { e.preventDefault(); e.stopPropagation() }
  }

  // Colours the number green/orange/red depending on whether it's gone
  // up, stayed the same, or gone down since the last time this same
  // stat was viewed -- there's no dedicated history table for these
  // dashboard counts, so the previous value itself is what's tracked
  // and synced per staff member (via the same synced-preference
  // mechanism as other settings), so "since I last looked" reflects
  // whichever device they actually last checked from, not just this
  // one browser.
  // Computed once per real data load (not per render), otherwise
  // cycling the breakdown view would re-trigger this and immediately
  // make "previous" equal "current", losing the actual trend.
  const [prevMemberCount, setPrevMemberCount] = useSyncedPreference('dash_trend_members', null)
  const [prevAthleteCount, setPrevAthleteCount] = useSyncedPreference('dash_trend_athletes', null)
  const [trendColours, setTrendColours] = useState({})
  useEffect(() => {
    if (stats.memberCount == null && stats.athleteCount == null) return
    const next = {}
    for (const [key, value, prev, setPrev] of [
      ['members', stats.memberCount, prevMemberCount, setPrevMemberCount],
      ['athletes', stats.athleteCount, prevAthleteCount, setPrevAthleteCount],
    ]) {
      if (value == null) continue
      if (value !== prev) setPrev(value)
      next[key] = prev == null ? undefined : value > prev ? '#1D9E75' : value < prev ? '#E24B4A' : '#EF9F27'
    }
    setTrendColours(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.memberCount, stats.athleteCount])
  const [standings, setStandings] = useState([])
  const [topStudents, setTopStudents] = useState([])
  const [recentPts, setRecentPts] = useState([])
  const [loading, setLoading]     = useState(true)
  const [showAddPoints, setShowAddPoints] = useState(false)
  const [pointTypes, setPointTypes] = useState([])
  const [apSearch, setApSearch] = useState('')
  const [apResults, setApResults] = useState([])
  const [apSelected, setApSelected] = useState([]) // array of student objects
  const [apSaving, setApSaving] = useState(false)
  const [apLastAwarded, setApLastAwarded] = useState(null)

  useEffect(() => {
    async function load() {
      const today = new Date().toISOString().split('T')[0]
      const monthAgo = new Date(Date.now() - 30*24*60*60*1000).toISOString().split('T')[0]

      const [
        { count: memberCount },
        { count: studentCount },
        { data: houses },
        { data: topPts },
        { data: recentPoints },
        { data: checkIns },
        { count: todayCount },
        { count: athleteCount },
        { data: breakdownRows },
      ] = await Promise.all([
        supabase.from('members').select('id', { count: 'exact', head: true }).eq('status', 'active').not('joined_date', 'is', null),
        supabase.from('students').select('id, members!inner(status)', { count: 'exact', head: true }).neq('members.status', 'stopped').neq('members.status', 'not_started'),
        supabase.from('houses').select('*').order('points', { ascending: false }),
        supabase.from('students').select('id, house_points, individual_points, class_champion_count, house_name, member_id, is_kr, is_pts, discipline, members(first_name, last_name, houses(name))').order('house_points', { ascending: false }).limit(5),
        supabase.from('points_log').select('*, student_id, students(member_id, house_name, is_kr, is_pts, discipline, members(first_name, last_name, houses(name)))').order('awarded_at', { ascending: false }).limit(8),
        supabase.from('attendance').select('id', { count: 'exact', head: true }).gte('attended_at', monthAgo),
        supabase.from('attendance').select('id', { count: 'exact', head: true }).eq('session_date', today),
        supabase.from('students').select('id', { count: 'exact', head: true }).eq('in_comp', true).or('is_kr.eq.true,discipline.eq.KRBA'),
        fetchAll(() => supabase.from('students').select('discipline, class_schedule, is_kr, in_comp, members(status)').order('id')),
      ])

      const rows = (breakdownRows || []).filter(r => r.members?.status === 'active')
      const memberBreakdown = {
        all: rows.length,
        pka: rows.filter(r => r.discipline === 'PKA').length,
        krCentrePka: rows.filter(r => r.discipline === 'PKA' && r.class_schedule && r.class_schedule !== 'Moorways' && r.class_schedule !== 'Derby Moore').length,
        derbyMoore: rows.filter(r => r.class_schedule === 'Derby Moore').length,
        moorways: rows.filter(r => r.class_schedule === 'Moorways').length,
        kr: rows.filter(r => r.is_kr).length,
        krba: rows.filter(r => r.discipline === 'KRBA').length,
      }
      const athleteRows = rows.filter(r => r.in_comp)
      const athleteBreakdown = {
        all: athleteRows.filter(r => r.is_kr || r.discipline === 'KRBA').length,
        kr: athleteRows.filter(r => r.is_kr).length,
        krba: athleteRows.filter(r => r.discipline === 'KRBA').length,
      }

      setStats({ memberCount: memberCount || 0, studentCount: studentCount || 0, checkIns: checkIns?.count || 0, todayCount: todayCount || 0, athleteCount: athleteCount || 0, memberBreakdown, athleteBreakdown })
      setStandings(houses || [])
      setTopStudents(topPts || [])
      setRecentPts(recentPoints || [])
      setLoading(false)
    }
    load()
  }, [])

  useEffect(() => {
    if (showAddPoints) {
      supabase.from('settings').select('value').eq('key', 'point_types').single()
        .then(({ data }) => setPointTypes(data?.value || []))
    }
  }, [showAddPoints])

  useEffect(() => {
    if (apSearch.length < 3) { setApResults([]); return }
    const t = setTimeout(async () => {
      const { data: memberData } = await supabase
        .from('members').select('id, first_name, last_name, status')
        .or(`first_name.ilike.%${apSearch}%,last_name.ilike.%${apSearch}%`).limit(10)
      const eligible = (memberData || []).filter(m => m.status !== 'stopped' && m.status !== 'not_started')
      if (!eligible.length) { setApResults([]); return }
      const { data: stuData } = await supabase
        .from('students').select('id, student_ref, house_name, member_id, members(first_name, last_name, houses(name))')
        .in('member_id', eligible.map(m => m.id))
      setApResults((stuData || []).filter(s => !apSelected.find(sel => sel.id === s.id)))
    }, 250)
    return () => clearTimeout(t)
  }, [apSearch])

  function toggleApSelect(s) {
    setApSelected(prev => prev.find(x => x.id === s.id) ? prev.filter(x => x.id !== s.id) : [...prev, s])
    setApResults(prev => prev.filter(x => x.id !== s.id))
    setApSearch('')
  }

  async function awardQuickPoints(pt) {
    if (apSelected.length === 0) return
    setApSaving(true)
    for (const s of apSelected) {
      const { error } = await supabase.from('points_log').insert({
        student_id: s.id, point_type: pt.label, points_awarded: pt.points,
        point_scope: 'both', awarded_at: new Date().toISOString(),
      })
      if (error) { alert(`Error awarding to ${s.members?.first_name}: ${error.message}`); continue }
      await supabase.rpc('adjust_student_points', { p_student_id: s.id, p_house_delta: pt.points, p_individual_delta: pt.points })
      const houseName = s.members?.houses?.name || s.house_name
      if (houseName) {
        const { error: houseErr } = await supabase.rpc('adjust_house_points', { p_house_name: houseName, p_delta: pt.points })
        if (houseErr) alert(`Points saved for ${s.members?.first_name}, but the house total failed to update: ${houseErr.message}`)
      }
    }
    setApLastAwarded({ label: pt.label, points: pt.points, count: apSelected.length, names: apSelected.map(s => s.members?.first_name).join(', ') })
    setTimeout(() => setApLastAwarded(null), 4000)
    setApSaving(false)
    // Keep the modal open and selection intact -- lets you stack another
    // point type onto the same group right away for speed
  }

  function closeAddPoints() {
    setShowAddPoints(false)
    setApSearch(''); setApResults([]); setApSelected([]); setApLastAwarded(null)
  }

  async function editRecentPoint(p, field, value) {
    const oldValue = p[field]
    if (value === oldValue) return
    const payload = { [field]: value }
    const { error } = await supabase.from('points_log').update(payload).eq('id', p.id)
    if (error) { alert('Error saving: ' + error.message); return }
    if (field === 'points_awarded') {
      const diff = parseFloat(value) - parseFloat(oldValue || 0)
      if (diff !== 0 && p.student_id) {
        await supabase.rpc('adjust_student_points', { p_student_id: p.student_id, p_house_delta: diff, p_individual_delta: diff })
        // point_scope on this log entry decides whether the house total
        // needs the same adjustment -- this used to be skipped entirely,
        // which is one of the two reasons house totals drifted from
        // what students actually held.
        if (p.point_scope === 'house' || p.point_scope === 'both') {
          const houseName = p.students?.members?.houses?.name || p.students?.house_name
          if (houseName) {
            const { error: houseErr } = await supabase.rpc('adjust_house_points', { p_house_name: houseName, p_delta: diff })
            if (houseErr) alert('Points total saved, but the house total failed to update: ' + houseErr.message)
          }
        }
      }
    }
    setRecentPts(prev => prev.map(x => x.id === p.id ? { ...x, ...payload } : x))
  }

  if (loading) return <div className="loading">Loading dashboard…</div>

  const dayName = new Date().toLocaleDateString('en-GB', { weekday: 'long' })
  const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div>
      {/* Header (shifted right on phones so the ☰ menu button doesn't cover it) */}
      <div className="dash-head" style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700 }}>
          Welcome back{profile?.first_name ? `, ${profile.first_name}` : ''} 👋
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{dayName}, {dateStr}</p>
      </div>
      <InstallAppButton subtitle="Open the Klass Champ dashboard straight from your home screen" />



      {/* Stats row */}
      <div className="kc-stat-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, marginBottom: 18 }}>
        {(() => {
          const MEMBER_BREAKDOWN_STEPS = [
            { key: 'all', label: isHeadCoach ? 'Your active members' : 'Active members' },
            { key: 'pka', label: 'PKA' },
            { key: 'krCentrePka', label: 'KR Centre PKA' },
            { key: 'derbyMoore', label: 'Derby Moore' },
            { key: 'moorways', label: 'Moorways' },
            { key: 'kr', label: 'KR' },
            { key: 'krba', label: 'KRBA' },
          ]
          const step = MEMBER_BREAKDOWN_STEPS[memberBreakdownIndex % MEMBER_BREAKDOWN_STEPS.length]
          const breakdownValue = stats.memberBreakdown ? stats.memberBreakdown[step.key] : stats.memberCount

          const ATHLETE_BREAKDOWN_STEPS = [
            { key: 'all', label: isHeadCoach ? 'Your athletes' : 'Athletes' },
            { key: 'kr', label: 'KR Athletes' },
            { key: 'krba', label: 'KRBA Athletes' },
          ]
          const athleteStep = ATHLETE_BREAKDOWN_STEPS[athleteBreakdownIndex % ATHLETE_BREAKDOWN_STEPS.length]
          const athleteBreakdownValue = stats.athleteBreakdown ? stats.athleteBreakdown[athleteStep.key] : stats.athleteCount

          return [
            { label: step.label, value: breakdownValue, icon: 'users', colour: '#378ADD', to: '/students', isMemberCard: true },
            { label: 'Register',       value: stats.todayCount, icon: 'clipboard', colour: '#1D9E75', to: '/registers' },
            { label: athleteStep.label, value: athleteBreakdownValue, icon: 'medal', colour: '#EF9F27', to: '/athletes', isAthleteCard: true },
            { label: 'Houses',         value: standings.length,   icon: 'shield', colour: '#E24B4A', to: '/league' },
          ].map(s => (
            <Link key={s.label === step.label ? 'members' : (s.isAthleteCard ? 'athletes' : s.label)} to={s.to} className="card"
              onContextMenu={e => { if (s.isMemberCard || s.isAthleteCard) e.preventDefault() }}
              onPointerDown={s.isMemberCard ? handleMemberIconDown : s.isAthleteCard ? handleAthleteIconDown : undefined}
              onPointerUp={s.isMemberCard ? handleMemberIconUp : s.isAthleteCard ? handleAthleteIconUp : undefined}
              onPointerLeave={s.isMemberCard ? () => clearTimeout(memberHoldTimerRef.current) : s.isAthleteCard ? () => clearTimeout(athleteHoldTimerRef.current) : undefined}
              onClick={s.isMemberCard ? handleMemberIconClick : s.isAthleteCard ? handleAthleteIconClick : undefined}
              title={s.isMemberCard ? 'Hold to cycle: All / PKA / KR Centre PKA / Derby Moore / Moorways / KR / KRBA' : s.isAthleteCard ? 'Hold to cycle: Total Athletes / KR Athletes / KRBA Athletes' : undefined}
              style={{ textAlign: 'center', borderTop: `3px solid ${s.colour}`, textDecoration: 'none', color: 'inherit', display: 'block', WebkitTouchCallout: 'none', userSelect: (s.isMemberCard || s.isAthleteCard) ? 'none' : undefined, WebkitUserSelect: (s.isMemberCard || s.isAthleteCard) ? 'none' : undefined }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 2 }}><KcIcon name={s.icon} size={22} color={s.colour} /></div>
              <div className="kc-stat-num" style={{ fontSize: 26, fontWeight: 700, color: (s.isMemberCard && trendColours.members) || (s.isAthleteCard && trendColours.athletes) || s.colour }}>{s.value}</div>
              <div style={{ fontSize: 11, color: 'var(--text)', fontWeight: 600, marginTop: 2, lineHeight: 1.2 }}>{s.label}</div>
            </Link>
          ))
        })()}
      </div>

      <div className="kc-dash-league" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
        {/* House standings */}
        <div className="card" style={{ padding: 0 }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, minHeight: 92, boxSizing: 'border-box' }}>
            {/* both league headers: three lines (title on two + link) so the two tables line up */}
            <h2 style={{ fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, lineHeight: 1.25 }}><KcIcon name="shield" size={16} color="#E24B4A" /><span>House<br />standings</span></h2>
            <Link to="/league" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Full league →</Link>
          </div>
          {standings.map((h, i) => {
            const colour = HOUSE_COLOURS[h.name] || '#888'
            const maxPts = standings[0]?.points || 1
            const pct = Math.round(((h.points || 0) / maxPts) * 100)
            return (
              <div key={h.id} style={{ padding: '10px 16px', borderBottom: i < standings.length-1 ? '1px solid var(--border)' : 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 5 }}>
                  <span style={{ width: 28, display: 'inline-flex', justifyContent: 'center' }}><Rank i={i} /></span>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: colour }}>{h.name}</span>
                      <span style={{ fontSize: 14, fontWeight: 700, color: colour }}>{h.points || 0}</span>
                    </div>
                    <div style={{ height: 6, background: 'var(--bg-tertiary)', borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: colour, borderRadius: 3, transition: 'width 0.5s ease' }} />
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Top students */}
        <div className="card" style={{ padding: 0 }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, minHeight: 92, boxSizing: 'border-box' }}>
            <h2 style={{ fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, lineHeight: 1.25 }}><KcIcon name="star" size={16} color="#F5C542" /><span>Top<br />students</span></h2>
            <Link to="/league" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Individual →</Link>
          </div>
          <table>
            <tbody>
              {topStudents.map((s, i) => {
                const m = s.members
                const houseName = s.house_name || m?.houses?.name
                const colour = HOUSE_COLOURS[houseName] || '#888'
                return (
                  <tr key={s.id}>
                    <td style={{ width: 28, textAlign: 'center', fontSize: 16 }}><Rank i={i} /></td>
                    <td>
                      <Link to={studentProfileLink(s)} style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', textDecoration: 'underline' }}>{m?.first_name} {m?.last_name}</Link>
                      <div style={{ fontSize: 10, color: colour }}>{houseName}</div>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: colour, paddingRight: 4 }}>{s.house_points || 0}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Current focus + Format moved to Coaching tools */}

      {showQuickEnquiry && <QuickEnquiry onClose={() => setShowQuickEnquiry(false)} />}
      {/* Quick tiles -- editable: ✏️ Edit tiles to move them (◀ ▶) and hide / show them; saved for this person */}
      {(() => {
        const ALL = [
          { key: 'classes', label: 'Classes', icon: 'calendar', to: '/classes', colour: '#378ADD', page: 'classes' },
          { key: 'checkin', label: 'Check in', icon: 'check', to: '/checkin', colour: '#1D9E75', page: 'registers' },
          { key: 'forms', label: 'Forms', icon: 'note', to: '/forms', colour: '#EF9F27', page: 'forms' },
          { key: 'quickEnquiry', label: 'Quick enquiry', icon: 'phone', action: 'quickEnquiry', colour: '#06B6D4', page: 'crm' },
          { key: 'myapp', label: 'My App', icon: 'app', to: '/athlete-app', colour: '#8B5CF6' },
          { key: 'addPoints', label: 'Add Points', icon: 'star', action: 'addPoints', colour: '#EC4899', page: 'registers', edit: true },
          { key: 'trackers', label: 'Trackers', icon: 'chart', to: '/crm?tab=trackers', colour: '#E24B4A', page: 'crm' },
          { key: 'coaching', label: 'Coaching tools', icon: 'tool', to: '/coaching-tools', colour: '#64748B' },
          { key: 'calendar', label: 'Calendar', icon: 'calendar', to: '/calendar', colour: '#378ADD', page: 'calendar' },
          { key: 'crm', label: 'CRM', icon: 'card', to: '/crm', colour: '#1D9E75', page: 'crm' },
          { key: 'media', label: 'Media', icon: 'film', to: '/media', colour: '#E24B4A', page: 'media' },
          ...(isAdmin ? [{ key: 'settings', label: 'Settings', icon: 'gear', to: '/settings', colour: '#64748B' }] : []),
        ].filter(l => !l.page || (l.edit ? pageAccess(l.page) === 'edit' : pageAccess(l.page) !== 'none'))
        const order = [...(tilePrefs.order || []).filter(k => ALL.some(t => t.key === k)), ...ALL.map(t => t.key).filter(k => !(tilePrefs.order || []).includes(k))]
        const hidden = new Set(tilePrefs.hidden || [])
        const shown = tileDrag?.order || order
        const tiles = shown.map(k => ALL.find(t => t.key === k)).filter(t => t && (editTiles || !hidden.has(t.key)))
        // ✋ drag to move: hold a tile and slide it over another -- they swap places as you go, saved when you let go
        const dragStart = (e, k) => {
          if (e.target.closest('button')) return
          e.currentTarget.setPointerCapture?.(e.pointerId)
          setTileDrag({ key: k, order: [...order] })
        }
        const dragMove = e => {
          if (!tileDrag) return
          const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-tile]')?.dataset.tile
          if (!over || over === tileDrag.key) return
          const o = tileDrag.order.filter(k => k !== tileDrag.key)
          o.splice(tileDrag.order.indexOf(over), 0, tileDrag.key)
          setTileDrag({ ...tileDrag, order: o })
        }
        const dragEnd = () => { if (!tileDrag) return; setTilePrefs({ ...tilePrefs, order: tileDrag.order }); setTileDrag(null) }
        const toggle = k => { const h = new Set(hidden); h.has(k) ? h.delete(k) : h.add(k); setTilePrefs({ ...tilePrefs, order, hidden: [...h] }) }
        const tileStyle = (l, off) => ({ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '14px 8px', background: l.colour + '12',
          border: `1px ${editTiles ? 'dashed' : 'solid'} ${l.colour}${editTiles ? '88' : '30'}`, borderRadius: 'var(--border-radius-lg)', cursor: 'pointer',
          fontFamily: 'var(--font-sans)', textDecoration: 'none', opacity: off ? 0.35 : 1, position: 'relative', minHeight: 76, boxSizing: 'border-box' })
        const inner = l => <><KcIcon name={l.icon} size={24} color={l.colour} /><span style={{ fontSize: 12, fontWeight: 500, color: l.colour, textAlign: 'center' }}>{l.label}</span></>
        return (
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginBottom: 6 }}>
              {editTiles && <button type="button" className="btn btn-sm" onClick={() => setTilePrefs({ order: [], hidden: [] })}>Reset</button>}
              <button type="button" className={`btn btn-sm${editTiles ? ' btn-primary' : ''}`} onClick={() => setEditTiles(v => !v)}>{editTiles ? '✓ Done' : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><KcIcon name="pencil" size={14} color="#EF9F27" />Edit tiles</span>}</button>
            </div>
            {editTiles && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>✋ drag a tile to move it · 👁 hide or show it · saved for you on every device</div>}
            <div className="kc-dash-tiles" style={{ display: 'grid', gap: 8 }}>
              {tiles.map((l, idx) => {
                const off = hidden.has(l.key)
                if (editTiles) return (
                  <div key={l.key} data-tile={l.key}
                    onPointerDown={e => dragStart(e, l.key)} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd}
                    style={{ ...tileStyle(l, off), cursor: 'grab', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
                      ...(tileDrag?.key === l.key ? { transform: 'scale(1.06)', boxShadow: `0 8px 24px ${l.colour}55`, borderStyle: 'solid', zIndex: 2, cursor: 'grabbing' } : {}) }}>
                    {inner(l)}
                    <button type="button" className="btn btn-sm" aria-label={`${off ? 'Show' : 'Hide'} ${l.label}`} onClick={() => toggle(l.key)} style={{ padding: '2px 12px', minHeight: 32, marginTop: 2 }}>{off ? '🚫' : '👁'}</button>
                  </div>
                )
                return l.action
                  ? <button key={l.key} type="button" onClick={() => l.action === 'quickEnquiry' ? setShowQuickEnquiry(true) : setShowAddPoints(true)} style={tileStyle(l)}>{inner(l)}</button>
                  : <Link key={l.key} to={l.to} style={tileStyle(l)}>{inner(l)}</Link>
              })}
            </div>
          </div>
        )
      })()}

      {/* Recent points */}
      {recentPts.length > 0 && (
        <div className="card" style={{ padding: 0 }}>
          <button type="button" onClick={() => setRecentOpen(o => !o)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', background: 'none', border: 'none', borderBottom: recentOpen ? '1px solid var(--border)' : 'none', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit', minHeight: 48 }}>
            <KcIcon name="chart" size={18} color="#1D9E75" /><b style={{ fontSize: 14, flex: 1, textAlign: 'left' }}>Recent points</b>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>last {recentPts.length} {recentOpen ? '▲' : '▼'}</span>
          </button>
          {recentOpen && <div style={{ maxHeight: 320, overflowY: 'auto' }}>
          <table>
            <thead><tr><th>Student</th><th>Reason</th><th style={{ textAlign: 'right' }}>Pts</th><th>When</th></tr></thead>
            <tbody>
              {recentPts.map((p, i) => {
                const m = p.students?.members
                return (
                  <tr key={i}>
                    <td style={{ fontSize: 13, fontWeight: 500 }}>
                      <Link to={studentProfileLink({ ...p.students, id: p.student_id })} style={{ color: 'var(--text)', textDecoration: 'underline' }}>{m?.first_name} {m?.last_name}</Link>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      <input defaultValue={p.point_type || ''} onBlur={e => editRecentPoint(p, 'point_type', e.target.value)}
                        style={{ width: '100%', minWidth: 90, padding: '3px 5px', fontSize: 12, border: '1px solid transparent', borderRadius: 4, background: 'transparent', color: 'var(--text-secondary)' }}
                        onFocus={e => e.target.style.border = '1px solid var(--border-strong)'}
                        onMouseLeave={e => { if (document.activeElement !== e.target) e.target.style.border = '1px solid transparent' }} />
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>
                      <input type="number" defaultValue={p.points_awarded} onBlur={e => editRecentPoint(p, 'points_awarded', parseFloat(e.target.value))}
                        style={{ width: 48, padding: '3px 5px', fontSize: 13, fontWeight: 700, textAlign: 'right', border: '1px solid transparent', borderRadius: 4, background: 'transparent', color: p.points_awarded < 0 ? '#a32d2d' : '#1d9e75' }}
                        onFocus={e => e.target.style.border = '1px solid var(--border-strong)'}
                        onMouseLeave={e => { if (document.activeElement !== e.target) e.target.style.border = '1px solid transparent' }} />
                    </td>
                    <td style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                      {new Date(p.awarded_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>}
        </div>
      )}

      {/* 🏆 coaches: award nominations (when open) */}
      <AwardsNominate />

      {/* 🎽 coaches: grading requests from their own students */}
      <MyGradingStudents />

      {/* 📸 coaches: send a photo for the club's social media (consent-checked) */}
      <SendMoment />


      {/* 🌐 Website profiles approval (teamkodered.com) -- bottom of the coach dashboard */}
      {showWebsite && <WebsiteProfiles profile={profile} onCount={setWebsiteWaiting} />}

      {/* 🥋 Black belt grading list -- bottom of the Dashboard, closed until pressed */}
      <BlackBeltList />

      {/* Add Points quick scorer */}
      {showAddPoints && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 50, padding: 16, overflowY: 'auto' }}
          onClick={closeAddPoints}>
          <div className="card" style={{ width: '100%', maxWidth: 480, marginTop: 16 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>⭐ Add points</h2>
              <button onClick={closeAddPoints} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', padding: 8 }}>✕</button>
            </div>

            <input value={apSearch} onChange={e => setApSearch(e.target.value)} placeholder="Search students to add… (min 3 letters)" autoFocus
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 14, background: 'var(--bg-secondary)', color: 'var(--text)', marginBottom: 10 }} />

            {apResults.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10, maxHeight: 160, overflowY: 'auto' }}>
                {apResults.map(s => (
                  <button key={s.id} onClick={() => toggleApSelect(s)} className="btn btn-sm" style={{ justifyContent: 'flex-start', textAlign: 'left' }}>
                    + {s.members?.first_name} {s.members?.last_name} <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--text-tertiary)' }}>{s.student_ref}</span>
                  </button>
                ))}
              </div>
            )}

            {apSelected.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  {apSelected.length} selected — tap a name to remove
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {apSelected.map(s => (
                    <button key={s.id} onClick={() => setApSelected(prev => prev.filter(x => x.id !== s.id))}
                      className="badge badge-blue" style={{ border: 'none', cursor: 'pointer', fontSize: 12 }}>
                      {s.members?.first_name} {s.members?.last_name} ✕
                    </button>
                  ))}
                </div>
              </div>
            )}

            {apLastAwarded && (
              <div style={{ background: '#1D9E7515', border: '1px solid #1D9E7530', color: '#1D9E75', borderRadius: 'var(--radius)', padding: '8px 12px', fontSize: 13, marginBottom: 12 }}>
                ✓ +{apLastAwarded.points} "{apLastAwarded.label}" awarded to {apLastAwarded.count} student{apLastAwarded.count === 1 ? '' : 's'} ({apLastAwarded.names})
              </div>
            )}

            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
              {apSelected.length === 0 ? 'Search and select students above, then tap a point type' : 'Tap a point type to award to everyone selected'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {pointTypes.map(pt => (
                <button key={pt.label} disabled={apSelected.length === 0 || apSaving} onClick={() => awardQuickPoints(pt)}
                  className="btn btn-sm" style={{ opacity: apSelected.length === 0 ? 0.4 : 1 }}>
                  {pt.label} <strong style={{ marginLeft: 4 }}>+{pt.points}</strong>
                </button>
              ))}
              {pointTypes.length === 0 && <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No point types configured — add some in Settings.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
