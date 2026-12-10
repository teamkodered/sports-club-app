import { useEffect, useMemo, useRef, useState } from 'react'
import KcIcon from '../shared/KcIcon.jsx'
import { createPortal } from 'react-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import { loadAwardsCurrent, nominationsOpen, catHint } from '../../lib/awards.js'

// 🏆 Coaches: nominate ONE student per award category -- their own classes' awards, plus the
// KR / KRBA squad and club awards (any coach). Results are admin-only.
const fmt = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export default function AwardsNominate() {
  const { profile, registerAccess, isAdmin } = useAuth()
  const [cur, setCur] = useState(null)
  const [cats, setCats] = useState([])
  const [mine, setMine] = useState({})            // category_id -> my nomination
  const [open, setOpen] = useState(false)
  const [openGrp, setOpenGrp] = useState({})
  const [pick, setPick] = useState(null)          // { cat } -- picker open
  const myClassIds = registerAccess?.classes || null
  const [allowed, setAllowed] = useState(null)    // coaches: ids of students in their classes (admins: null = everyone)
  const [reminder, setReminder] = useState(false)
  const cardRef = useRef(null)

  async function load() {
    const c = await loadAwardsCurrent()
    setCur(c)
    if (!nominationsOpen(c)) return
    const [{ data: cs }, { data: noms }] = await Promise.all([
      supabase.from('awards_categories').select('*').eq('year', c.year).eq('vote', false).neq('grp_kind', 'house').order('sort'),
      supabase.from('awards_nominations').select('*').eq('coach_member_id', profile?.id),
    ])
    // coaches only see / nominate students from THEIR classes: class awards for their classes, and the
    // KR / KRBA / club awards only if some of their students are in them (admins see everything)
    let ids = null, squads = null
    if (!isAdmin && myClassIds) {
      const today = new Date().toISOString().split('T')[0]
      const { data: asg } = await supabase.from('student_class_assignments').select('*').in('class_id', myClassIds.length ? myClassIds : ['00000000-0000-0000-0000-000000000000'])
      ids = [...new Set((asg || []).filter(a => (!a.start_date || a.start_date <= today) && (!a.end_date || a.end_date >= today)).map(a => a.student_id))]
      const { data: st } = ids.length ? await supabase.from('students').select('id, is_kr, discipline').in('id', ids) : { data: [] }
      squads = new Set([(st || []).some(x => x.is_kr) && 'KR', (st || []).some(x => x.discipline === 'KRBA') && 'KRBA'].filter(Boolean))
    }
    setAllowed(ids)
    const visible = (cs || []).filter(x => isAdmin || !myClassIds ? true
      : x.grp_kind === 'class' ? (x.class_ids?.length ? x.class_ids : [x.class_id]).some(id => myClassIds.includes(id))
      : x.grp_kind === 'squad' ? squads.has(x.squad)
      : (ids || []).length > 0)
    setCats(visible)
    const mineMap = {}
    ;(noms || []).forEach(n => { (mineMap[n.category_id] ||= []).push(n) })   // category -> my nominations (several for multi awards)
    setMine(mineMap)
    // 🔔 reminder once per login while some are still to do
    const left = visible.filter(x => !mineMap[x.id]).length
    let shown = false; try { shown = sessionStorage.getItem('kc_awards_reminder') === '1' } catch { /* */ }
    if (left && !shown) { setReminder(true); try { sessionStorage.setItem('kc_awards_reminder', '1') } catch { /* */ } }
  }
  useEffect(() => { if (profile?.id) load() }, [profile?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const g = {}
    cats.forEach(c => { (g[c.grp] ||= { grp: c.grp, kind: c.grp_kind, cats: [] }).cats.push(c) })
    const order = { class: 0, squad: 1, club: 2 }
    return Object.values(g).sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.grp.localeCompare(b.grp))
  }, [cats])

  if (!cur || !nominationsOpen(cur) || !groups.length) return null
  const done = cats.filter(c => mine[c.id]?.length).length

  return (
    <div ref={cardRef} className="card" style={{ marginBottom: 16, border: '1px solid #EF9F2766', scrollMarginTop: 70 }}>
      <button type="button" onClick={() => setOpen(o => !o)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text)', textAlign: 'left', fontFamily: 'var(--font-sans)' }}>
        <b style={{ fontSize: 15, flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}><KcIcon name="medal" size={18} color="#EF9F27" /> Awards {cur.year} nominations</b>
        <span style={{ fontSize: 11, fontWeight: 700, color: '#EF9F27' }}>{done} of {cats.length} done{cur.close ? ` · close ${fmt(cur.close)}` : ''}</span>
        <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{open ? '▲' : '▼'}</span>
      </button>
      <div className={`kc-slide${open ? ' open' : ''}`}><div>
        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '8px 0' }}>Pick one student for each award -- only students from your classes are shown. You can change it until nominations close.</div>
        {groups.map(g => {
          const gDone = g.cats.filter(c => mine[c.id]?.length).length
          return (
            <div key={g.grp} style={{ border: '1px solid var(--border)', borderRadius: 8, marginBottom: 8 }}>
              <button type="button" onClick={() => setOpenGrp(o => ({ ...o, [g.grp]: !o[g.grp] }))} style={{ width: '100%', display: 'flex', gap: 8, padding: '9px 10px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', textAlign: 'left', fontFamily: 'var(--font-sans)' }}>
                <b style={{ flex: 1, fontSize: 13 }}>{g.grp}</b>
                <span style={{ fontSize: 11, color: gDone === g.cats.length ? '#1D9E75' : 'var(--text-tertiary)' }}>{gDone}/{g.cats.length}</span>
                <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{openGrp[g.grp] ? '▲' : '▼'}</span>
              </button>
              <div className={`kc-slide${openGrp[g.grp] ? ' open' : ''}`}><div style={{ padding: openGrp[g.grp] ? '0 10px 6px' : 0 }}>
                {g.cats.map(c => (
                  <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderTop: '1px solid var(--border)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</div>
                      {mine[c.id]?.length ? mine[c.id].map(n => (
                          <div key={n.id} style={{ fontSize: 12, color: '#1D9E75', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>✓ {n.nominee_name}{n.reason ? <span style={{ color: 'var(--text-tertiary)' }}> -- {n.reason}</span> : null}</span>
                            {isMulti(c) && <button type="button" className="btn btn-sm" style={{ fontSize: 10, padding: '1px 6px' }} onClick={() => setPick({ cat: c, edit: n })}>change</button>}
                          </div>
                        ))
                        : <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{catHint(c.name).hint ? `Suggested: ${catHint(c.name).hint}` : isMulti(c) ? 'Not nominated yet -- you can nominate several' : 'Not nominated yet'}</div>}
                    </div>
                    {isMulti(c)
                      ? <button type="button" className={`btn btn-sm${mine[c.id]?.length ? '' : ' btn-primary'}`} onClick={() => setPick({ cat: c, edit: null })}>{mine[c.id]?.length ? '+ Add another' : 'Nominate'}</button>
                      : <button type="button" className={`btn btn-sm${mine[c.id]?.length ? '' : ' btn-primary'}`} onClick={() => setPick({ cat: c, edit: mine[c.id]?.[0] || null })}>{mine[c.id]?.length ? 'Change' : 'Nominate'}</button>}
                  </div>
                ))}
              </div></div>
            </div>
          )
        })}
      </div></div>
      {reminder && createPortal(
        <div onClick={() => setReminder(false)} style={{ position: 'fixed', inset: 0, zIndex: 600, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="card" onClick={e => e.stopPropagation()} style={{ maxWidth: 360, width: '100%', padding: 20, textAlign: 'center' }}>
            <div style={{ fontSize: 30 }}>🏆</div>
            <div style={{ fontSize: 17, fontWeight: 700, margin: '6px 0' }}>Awards {cur.year} nominations</div>
            <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 14 }}>
              {cats.length - done} award{cats.length - done === 1 ? '' : 's'} still to nominate for{cur.close ? <> · nominations close <b>{fmt(cur.close)}</b></> : ''}. Pick one student from your classes for each.
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setReminder(false)}>Later</button>
              <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => {
                setReminder(false); setOpen(true)
                // open the awards list and scroll down to it (the class groups stay closed until pressed)
                setTimeout(() => cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
              }}>Nominate now</button>
            </div>
          </div>
        </div>, document.body)}
      {pick && createPortal(<Picker cat={pick.cat} current={pick.edit} year={cur.year} profile={profile} allowed={allowed}
        already={(mine[pick.cat.id] || []).filter(n => n.id !== pick.edit?.id)}
        myNoms={Object.entries(mine).flatMap(([cid, list]) => { const c = cats.find(x => x.id === cid); return c ? (list || []).map(n => ({ student_id: n.student_id, category: c.name, grp: c.grp })) : [] })}
        onClose={() => setPick(null)}
        onSaved={n => { setMine(m => ({ ...m, [pick.cat.id]: [...(m[pick.cat.id] || []).filter(x => x.id !== n.id), n] })); setPick(null) }}
        onRemoved={id => { setMine(m => ({ ...m, [pick.cat.id]: (m[pick.cat.id] || []).filter(x => x.id !== id) })); setPick(null) }} />, document.body)}
    </div>
  )
}

// awards a coach can nominate several people for
export const MULTI_CATS = ['Special warrior award', 'Mentions']
const isMulti = c => MULTI_CATS.includes(c?.name)

const fmtJoined = d => new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function Picker({ cat, current, year, profile, allowed, already = [], myNoms = [], onClose, onSaved, onRemoved }) {
  const [people, setPeople] = useState(null)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(current ? { student_id: current.student_id, member_id: current.member_id, name: current.nominee_name } : null)
  const [reason, setReason] = useState(current?.reason || '')
  const [busy, setBusy] = useState(false)
  const [bigPhoto, setBigPhoto] = useState(null)   // 🔍 tapped photo, shown large
  const how = catHint(cat.name)

  useEffect(() => {
    (async () => {
      const today = new Date().toISOString().split('T')[0], y0 = `${year}-01-01`
      let list = []
      if (cat.name === 'Coaches coach') {
        // coaches only: coaching logins (not leaders) + students in the Coach group -- ALL of them, for every
        // coach (kc_awards_coach_list gets past 'own classes only'); falls back to what this login can read
        const { data: allCoaches, error: acErr } = await supabase.rpc('kc_awards_coach_list')
        if (!acErr && allCoaches?.length) {
          list = allCoaches.map(c => ({ member_id: c.member_id, name: c.name, sub: c.role === 'member' ? 'coach' : String(c.role || 'coach').replace('_', ' '), photo: c.photo_url }))
        } else {
        const [{ data }, { data: stc }] = await Promise.all([
          supabase.from('members').select('id, first_name, last_name, role, status').in('role', ['admin', 'captain', 'coach', 'head_coach']),
          supabase.from('students').select('member_id, is_coach, photo_url, members(id, first_name, last_name, status)').eq('is_coach', true),
        ])
        const byId = {}
        ;(data || []).filter(m => (m.status || 'active') !== 'stopped' && !/^test|^u$/i.test(m.first_name || '')).forEach(m => { byId[m.id] = { member_id: m.id, name: `${m.first_name} ${m.last_name}`.trim(), sub: m.role.replace('_', ' ') } })
        ;(stc || []).filter(x => x.members && (x.members.status || 'active') === 'active').forEach(x => { byId[x.members.id] ||= { member_id: x.members.id, name: `${x.members.first_name} ${x.members.last_name}`.trim(), sub: 'coach', photo: x.photo_url } })
        list = Object.values(byId)
        }
      } else {
        let ids = null
        if (cat.grp_kind === 'class' && cat.class_id) {
          const { data: asg } = await supabase.from('student_class_assignments').select('*').in('class_id', cat.class_ids?.length ? cat.class_ids : [cat.class_id])
          ids = [...new Set((asg || []).filter(a => (!a.start_date || a.start_date <= today) && (!a.end_date || a.end_date >= today)).map(a => a.student_id))]
        }
        let qs = supabase.from('students').select('id, is_kr, is_leader, discipline, house_points, photo_url, league_hidden, members(first_name, last_name, joined_date, status)')
        if (ids) qs = qs.in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
        const { data: st } = await qs
        let rows = (st || []).filter(s => !s.league_hidden && (s.members?.status || 'active') === 'active' && (!allowed || allowed.includes(s.id)))   // coaches: their classes only
        if (cat.squad === 'KR') rows = rows.filter(s => s.is_kr)
        if (cat.squad === 'KRBA') rows = rows.filter(s => s.discipline === 'KRBA')
        if (/leader/i.test(cat.name)) rows = rows.filter(s => s.is_leader)   // Junior / Tinys leader: leaders only
        // sessions this year
        const sids = rows.map(s => s.id), sess = {}
        for (let i = 0; i < sids.length; i += 150) {
          const { data: att } = await supabase.from('attendance').select('student_id, session_date, attendance_type').in('student_id', sids.slice(i, i + 150)).gte('session_date', y0)
          const seen = new Set()
          ;(att || []).filter(a => ['attended', 'full_kit'].includes(a.attendance_type)).forEach(a => { const k = a.student_id + a.session_date; if (!seen.has(k)) { seen.add(k); sess[a.student_id] = (sess[a.student_id] || 0) + 1 } })
        }
        list = rows.map(s => ({ student_id: s.id, photo: s.photo_url, name: `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim(),
          joined: s.members?.joined_date || '', sessions: sess[s.id] || 0, points: s.house_points || 0 }))
      }
      const sorters = { joined: (a, b) => String(b.joined).localeCompare(String(a.joined)), sessions: (a, b) => b.sessions - a.sessions, points: (a, b) => b.points - a.points, name: (a, b) => a.name.localeCompare(b.name) }
      // 🏆 awards they've won before (past registers + earlier years in the app)
      try {
        const { data: past } = await supabase.rpc('kc_awards_won', { p_names: list.map(p => p.name) })
        const byName = {}
        ;(past || []).forEach(a => { (byName[String(a.name).toLowerCase()] ||= []).push(a) })
        list.forEach(p => { p.past = (byName[p.name.toLowerCase()] || []).sort((a, b) => b.year - a.year) })
      } catch { /* not set up yet */ }
      // 🎖 already nominated this year (any award, any group, by any coach)
      try {
        const ids = list.map(p => p.student_id).filter(Boolean)
        if (ids.length) {
          const { data: noms, error: nErr } = await supabase.rpc('kc_awards_nominated', { p_year: Number(year), p_students: ids })
          const by = {}
          // everyone's nominations (needs supabase_awards_nominated.sql); your own always show either way
          const rows = nErr ? myNoms.map(n => ({ ...n, times: 1 })) : (noms || [])
          if (nErr) console.warn('kc_awards_nominated', nErr.message)
          rows.forEach(n => { (by[n.student_id] ||= []).push(n) })
          list.forEach(p => { p.noms = by[p.student_id] || [] })
        }
      } catch { /* not set up yet */ }
      setPeople(list.sort(sorters[how.sort] || sorters.name))
    })()
  }, [cat.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (!sel) return alert('Choose a student first.')
    setBusy(true)
    const row = { category_id: cat.id, student_id: sel.student_id || null, member_id: sel.member_id || null, nominee_name: sel.name,
      coach_member_id: profile.id, coach_name: `${profile.first_name || ''} ${profile.last_name || ''}`.trim(), reason: reason.trim() || null }
    if (already.some(n => (n.student_id && n.student_id === row.student_id) || (n.member_id && n.member_id === row.member_id))) { setBusy(false); return alert(`You've already nominated ${sel.name} for this.`) }
    const { data, error } = current
      ? await supabase.from('awards_nominations').update(row).eq('id', current.id).select().single()
      : await supabase.from('awards_nominations').insert(row).select().single()
    setBusy(false)
    if (error) return alert('Could not save: ' + error.message)
    onSaved(data)
  }
  async function remove() {
    if (!current || !confirm('Remove your nomination?')) return
    const { error } = await supabase.from('awards_nominations').delete().eq('id', current.id)
    if (error) return alert('Could not remove: ' + error.message)
    onRemoved(current.id)
  }
  const y = String(year)
  const shown = (people || []).filter(p => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div onClick={onClose} style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 'calc(var(--kc-vh, 1vh) * 100)', zIndex: 500, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <div className="card" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 440, maxHeight: 'calc(var(--kc-vh, 1vh) * 88)', overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <b style={{ fontSize: 15 }}>🏆 {cat.name}</b><button className="btn btn-sm" onClick={onClose}>✕</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>{cat.grp}{how.hint ? ` · sorted by ${how.hint}` : ''}</div>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Type a name…" style={{ marginBottom: 8 }} />
        {!people ? <div style={{ color: 'var(--text-tertiary)' }}>Loading…</div> : shown.map(p => {
          const on = sel && ((p.student_id && p.student_id === sel.student_id) || (p.member_id && p.member_id === sel.member_id))
          return (
            <button key={p.student_id || p.member_id} type="button" onClick={() => setSel(p)}
              style={{ display: 'flex', flexWrap: 'wrap', width: '100%', alignItems: 'center', gap: 10, padding: '8px 10px', marginBottom: 4, borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                border: `1px solid ${on ? '#1D9E75' : 'var(--border)'}`, background: on ? '#1D9E7522' : 'transparent', color: 'var(--text)' }}>
              {p.photo ? <img src={p.photo} alt="" title="Tap to see it bigger" onClick={e => { e.stopPropagation(); setBigPhoto({ src: p.photo, name: p.name }) }}
                style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover', cursor: 'zoom-in' }} /> : <span style={{ width: 34 }} />}
              <span style={{ flex: 1, fontSize: 14, fontWeight: on ? 700 : 500 }}>{p.name}</span>
              <span style={{ fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'right' }}>
                {p.sub || <>{p.sessions} sessions · {p.points} pts{p.joined ? <><br />{p.joined.startsWith(y) ? <b style={{ color: '#1D9E75' }}>joined {fmtJoined(p.joined)}</b> : <>joined {fmtJoined(p.joined)}</>}</> : null}</>}
              </span>
              {p.noms?.length > 0 && (
                <span style={{ flexBasis: '100%', fontSize: 11, color: '#8B5CF6', paddingLeft: 44, fontWeight: 600 }}>
                  🎖 Nominated {year}: {p.noms.map(n => `${n.category} (${n.grp})${n.times > 1 ? ` ×${n.times}` : ''}`).join(' · ')}
                </span>
              )}
              {p.past?.length > 0 && (
                <span style={{ flexBasis: '100%', fontSize: 11, color: '#EF9F27', paddingLeft: 44 }}>
                  🏆 {p.past.map(a => `${a.year} ${a.category}${a.grp ? ` (${a.grp})` : ''}`).join(' · ')}
                </span>
              )}
            </button>
          )
        })}
        {bigPhoto && (
          <div onClick={e => { e.stopPropagation(); setBigPhoto(null) }} style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 'calc(var(--kc-vh, 1vh) * 100)', zIndex: 700, background: 'rgba(0,0,0,0.85)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 16, cursor: 'zoom-out' }}>
            <img src={bigPhoto.src} alt={bigPhoto.name} style={{ maxWidth: '92vw', maxHeight: 'calc(var(--kc-vh, 1vh) * 75)', borderRadius: 14, objectFit: 'contain' }} />
            <div style={{ color: '#fff', fontWeight: 700, fontSize: 18, marginTop: 12 }}>{bigPhoto.name}</div>
            <div style={{ color: '#bbb', fontSize: 12, marginTop: 4 }}>Tap anywhere to close</div>
          </div>
        )}
        <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Why? (optional, e.g. never misses a session)" style={{ margin: '8px 0' }} />
        <div style={{ display: 'flex', gap: 8 }}>
          {current && <button className="btn" onClick={remove}>Remove</button>}
          <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={busy || !sel} onClick={save}>{busy ? 'Saving…' : `Nominate ${sel?.name?.split(' ')[0] || ''}`}</button>
        </div>
      </div>
    </div>
  )
}
