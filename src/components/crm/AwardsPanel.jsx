import { useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { supabase } from '../../lib/supabase.js'
import { CLASS_CATS, SQUAD_CATS, CLUB_CATS, VOTE_CATS, loadAwardsCurrent, saveAwardsCurrent, classLabel, awardGroupsFromClasses } from '../../lib/awards.js'

// 🏆 Admin: set up the awards year, open / close nominations, see coaches' nominations and the
// athletes' votes, pick the winners, houses from the points, export the register, past years.
// a bulk insert sends the same columns for every row -- missing ones arrive as null, so fill them all in
const fullRow = r => ({ class_id: null, squad: null, vote: false, winner_name: null, winner_student_id: null, winner_member_id: null, ...r })

// classes in week order (Mon, Mon/Fri, Tue, Tue/Thu, Wed ... Sun), then time
const DAY_ORDER = ['Monday', 'Mon/Fri', 'Tuesday', 'Tue/Thu', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sortClasses = cl => [...cl].sort((a, b) => ((DAY_ORDER.indexOf(a.day_of_week) + 1 || 99) - (DAY_ORDER.indexOf(b.day_of_week) + 1 || 99)) || String(a.start_time).localeCompare(String(b.start_time)))
// individual / extra sessions (Running, GB Boxing / S&C / Training, SnC, day sessions) -- not class awards,
// hidden from the setup list unless "Show other sessions" is pressed
const isOtherSession = c => /running|\bgb\b|s\s*&\s*c|\bsnc\b|day session/i.test(c.name || '')
const HOUSE_COL = { jet: '#2FB36B', dragon: '#E24B4A', ice: '#3B82F6', super: '#F28C28' }

export default function AwardsPanel() {
  const [cur, setCur] = useState(null)
  const [cats, setCats] = useState([])
  const [noms, setNoms] = useState([])
  const [votes, setVotes] = useState([])
  const [classes, setClasses] = useState([])
  const [setup, setSetup] = useState(null)        // { classIds:Set } -- starting a year
  const [openGrp, setOpenGrp] = useState({})
  const [houses, setHouses] = useState(null)
  const [past, setPast] = useState(null), [pastYear, setPastYear] = useState('')
  const [busy, setBusy] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [housesOpen, setHousesOpen] = useState(false)
  const [athOpen, setAthOpen] = useState(false), [ath, setAth] = useState(null)   // 🥊 athlete league winners
  // the athlete league = KR / KRBA athletes with an app login (left out of the club league / houses top 3)
  async function loadAthletes() {
    const { data: st } = await supabase.from('students').select('id, house_points, house_name, is_kr, discipline, league_hidden, members(first_name, last_name, status, auth_id, houses(name))')
    const list = (st || []).filter(s => !s.league_hidden && (s.members?.status || 'active') === 'active' && (s.is_kr || s.discipline === 'KRBA') && s.members?.auth_id)
      .map(s => ({ student_id: s.id, name: `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim(), pts: s.house_points || 0,
        house: s.members?.houses?.name || s.house_name || '', squad: s.discipline === 'KRBA' ? 'KRBA' : 'KR' }))
      .sort((a, b) => b.pts - a.pts)
    setAth({ top: list.slice(0, 3), kr: list.find(x => x.squad === 'KR'), krba: list.find(x => x.squad === 'KRBA'), count: list.length })
  }
  async function saveAthletes() {
    if (!ath) return
    const rows = []; let sort = 2000
    ath.top.forEach((p, i) => rows.push({ year: cur.year, grp: 'Athlete league', grp_kind: 'house', name: `Athlete league #${i + 1}`, winner_name: p.name, winner_student_id: p.student_id, sort: sort++ }))
    if (ath.kr) rows.push({ year: cur.year, grp: 'Athlete league', grp_kind: 'house', name: 'KR athlete league winner', winner_name: ath.kr.name, winner_student_id: ath.kr.student_id, sort: sort++ })
    if (ath.krba) rows.push({ year: cur.year, grp: 'Athlete league', grp_kind: 'house', name: 'KRBA athlete league winner', winner_name: ath.krba.name, winner_student_id: ath.krba.student_id, sort: sort++ })
    await supabase.from('awards_categories').delete().eq('year', cur.year).eq('grp', 'Athlete league')
    const { error } = await supabase.from('awards_categories').insert(rows)
    if (error) return alert('Could not save: ' + error.message)
    load(); alert('🥊 Athlete league winners saved to the register.')
  }
  const [showOther, setShowOther] = useState(false)   // the awards list starts closed -- press to view
  const holdT = useRef(null), held = useRef(false)
  // hold a group's header to delete that group's awards (and their nominations / votes)
  async function deleteGroup(g) {
    if (!confirm(`Delete "${g.grp}" from the Awards ${cur.year} list?\n\nIts ${g.cats.length} awards, and any nominations / votes for them, are removed.`)) return
    const { error } = await supabase.from('awards_categories').delete().in('id', g.cats.map(c => c.id))
    if (error) return alert('Could not delete: ' + error.message)
    load()
  }
  // delete the whole year's awards so it can be set up again
  async function deleteYear() {
    if (!confirm(`Delete ALL of Awards ${cur.year}?\n\nEvery award, nomination and vote for ${cur.year} is removed so you can start again. (Past years aren't touched.)`)) return
    const { error } = await supabase.from('awards_categories').delete().eq('year', cur.year)
    if (error) return alert('Could not delete: ' + error.message)
    await saveCur({ open: false })
    load()
  }

  async function load(c = cur) {
    const [{ data: cs }, { data: cl }] = await Promise.all([
      supabase.from('awards_categories').select('*').eq('year', c.year).order('sort'),
      supabase.from('classes').select('id, name, day_of_week, start_time, active').order('day_of_week'),
    ])
    setCats(cs || [])
    setClasses((cl || []).filter(x => x.active !== false && !/register/i.test(x.name || '')))
    const ids = (cs || []).map(x => x.id)
    if (ids.length) {
      const [{ data: n }, { data: v }] = await Promise.all([
        supabase.from('awards_nominations').select('*').in('category_id', ids),
        supabase.from('awards_votes').select('*').in('category_id', ids),
      ])
      setNoms(n || []); setVotes(v || [])
    } else { setNoms([]); setVotes([]) }
  }
  useEffect(() => { loadAwardsCurrent().then(c => { setCur(c); load(c) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function saveCur(patch) {
    const v = { ...cur, ...patch }
    const { error } = await saveAwardsCurrent(v)
    if (error) return alert('Could not save: ' + error.message)
    setCur(v)
  }

  // ✏️ change which classes get class awards after the year's been created (adds / removes class groups)
  function startEdit() {
    const ids = new Set(cats.filter(c => c.grp_kind === 'class').flatMap(c => c.class_ids?.length ? c.class_ids : [c.class_id]).filter(Boolean))
    setSetup({ classIds: ids, edit: true })
  }
  async function saveEdit() {
    const want = awardGroupsFromClasses(sortClasses(classes.filter(c => setup.classIds.has(c.id) && (showOther || !isOtherSession(c)))))
    const have = [...new Set(cats.filter(c => c.grp_kind === 'class').map(c => c.grp))]
    const add = want.filter(g => !have.includes(g.label)), drop = have.filter(l => !want.some(g => g.label === l))
    const dropNoms = noms.filter(n => cats.some(c => c.id === n.category_id && drop.includes(c.grp))).length
    if (!add.length && !drop.length) { setSetup(null); return }
    if (!confirm(`Update Awards ${cur.year}?\n\n${add.length ? `Add: ${add.map(g => g.label).join(', ')}\n` : ''}${drop.length ? `Remove: ${drop.join(', ')}${dropNoms ? ` (and ${dropNoms} nomination${dropNoms === 1 ? '' : 's'} for them)` : ''}` : ''}`)) return
    setBusy(true)
    if (drop.length) {
      const { error } = await supabase.from('awards_categories').delete().eq('year', cur.year).eq('grp_kind', 'class').in('grp', drop)
      if (error) { setBusy(false); return alert('Could not remove: ' + error.message) }
    }
    if (add.length) {
      let sort = Math.max(0, ...cats.map(c => c.sort || 0)) + 1
      const rows = []
      add.forEach(g => CLASS_CATS.forEach(n => rows.push({ year: cur.year, grp: g.label, grp_kind: 'class', class_id: g.ids[0], class_ids: g.ids, name: n, sort: sort++ })))
      const { error } = await supabase.from('awards_categories').insert(rows)
      if (error) { setBusy(false); return alert('Could not add: ' + error.message) }
    }
    setBusy(false); setSetup(null); load()
  }

  async function startYear() {
    const rows = []; let sort = 0
    awardGroupsFromClasses(sortClasses(classes.filter(c => setup.classIds.has(c.id) && (showOther || !isOtherSession(c))))).forEach(g => CLASS_CATS.forEach(n => rows.push({ year: cur.year, grp: g.label, grp_kind: 'class', class_id: g.ids[0], class_ids: g.ids, name: n, sort: sort++ })))
    ;['KR', 'KRBA'].forEach(sq => SQUAD_CATS.forEach(n => rows.push({ year: cur.year, grp: sq, grp_kind: 'squad', squad: sq, name: n, vote: VOTE_CATS.includes(n), sort: sort++ })))
    CLUB_CATS.forEach(n => rows.push({ year: cur.year, grp: 'Club awards', grp_kind: 'club', name: n, sort: sort++ }))
    setBusy(true)
    const { error } = await supabase.from('awards_categories').insert(rows.map(fullRow))
    setBusy(false)
    if (error) return alert('Could not create: ' + error.message + (/relation .*awards_categories.* does not exist/.test(error.message) ? ' (run supabase_awards.sql first)' : ''))
    setSetup(null); load()
  }

  async function pickWinner(cat, n) {
    const patch = n ? { winner_name: n.name, winner_student_id: n.student_id || null, winner_member_id: n.member_id || null } : { winner_name: null, winner_student_id: null, winner_member_id: null }
    const { error } = await supabase.from('awards_categories').update(patch).eq('id', cat.id)
    if (error) return alert('Could not save: ' + error.message)
    setCats(cs => cs.map(c => c.id === cat.id ? { ...c, ...patch } : c))
  }

  // houses: top 3 per house + house winner + student house winner, from the points
  async function loadHouses() {
    const [{ data: hs }, { data: st }] = await Promise.all([
      supabase.from('houses').select('name, points').order('points', { ascending: false }),
      supabase.from('students').select('id, house_points, house_name, is_kr, discipline, league_hidden, members(first_name, last_name, status, auth_id, houses(name))'),
    ])
    const by = {}
    // same as the club league: KR / KRBA athletes with an app login are left out (they're in the athlete league)
    ;(st || []).filter(s => (s.members?.status || 'active') === 'active' && !((s.is_kr || s.discipline === 'KRBA') && s.members?.auth_id)).forEach(s => {
      const h = s.members?.houses?.name || s.house_name; if (!h) return
      ;(by[h] ||= []).push({ student_id: s.id, name: `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim(), pts: s.house_points || 0 })
    })
    Object.values(by).forEach(l => l.sort((a, b) => b.pts - a.pts))
    const all = Object.values(by).flat().sort((a, b) => b.pts - a.pts)
    setHouses({ list: (hs || []).map(h => ({ ...h, top: (by[h.name] || []).slice(0, 3) })), winner: hs?.[0]?.name, student: all[0] })
  }
  async function saveHouses() {
    if (!houses) return
    const rows = []; let sort = 1000
    houses.list.forEach(h => h.top.forEach((p, i) => rows.push({ year: cur.year, grp: 'Houses', grp_kind: 'house', name: `${h.name} #${i + 1}`, winner_name: p.name, winner_student_id: p.student_id, sort: sort++ })))
    rows.push({ year: cur.year, grp: 'Houses', grp_kind: 'house', name: 'House winners', winner_name: houses.winner, sort: sort++ })
    if (houses.student) rows.push({ year: cur.year, grp: 'Houses', grp_kind: 'house', name: 'Student house winner', winner_name: houses.student.name, winner_student_id: houses.student.student_id, sort: sort++ })
    await supabase.from('awards_categories').delete().eq('year', cur.year).eq('grp', 'Houses')
    const { error } = await supabase.from('awards_categories').insert(rows.map(fullRow))
    if (error) return alert('Could not save: ' + error.message)
    load(); alert('🏠 House results saved to the register.')
  }

  function exportRegister() {
    const wb = XLSX.utils.book_new()
    // one row per nomination: nominee and the coach who nominated them in their own columns
    const rows = []
    cats.forEach(c => {
      const base = { Group: c.grp, Award: c.name, Winner: c.winner_name || '' }
      if (c.vote) {
        const tally = {}
        votes.filter(x => x.category_id === c.id).forEach(x => { tally[x.nominee_name || 'Athlete'] = (tally[x.nominee_name || 'Athlete'] || 0) + 1 })
        const list = Object.entries(tally).sort((a, b) => b[1] - a[1])
        if (!list.length) rows.push({ ...base, Nominee: '', 'Nominated by': '', Votes: 0, Reason: '' })
        list.forEach(([name, n]) => rows.push({ ...base, Nominee: name, 'Nominated by': 'Athlete vote', Votes: n, Reason: '' }))
      } else {
        const n = noms.filter(x => x.category_id === c.id)
        if (!n.length) rows.push({ ...base, Nominee: '', 'Nominated by': '', Votes: '', Reason: '' })
        n.forEach(x => rows.push({ ...base, Nominee: x.nominee_name, 'Nominated by': x.coach_name || 'Coach', Votes: '', Reason: x.reason || '' }))
      }
    })
    const ws = XLSX.utils.json_to_sheet(rows)
    ws['!cols'] = [{ wch: 30 }, { wch: 24 }, { wch: 24 }, { wch: 26 }, { wch: 22 }, { wch: 7 }, { wch: 40 }]
    XLSX.utils.book_append_sheet(wb, ws, `Awards ${cur.year}`)
    XLSX.writeFile(wb, `awards_register_${cur.year}.xlsx`)
  }
  async function loadPast() {
    const { data } = await supabase.from('awards_history').select('*').order('year', { ascending: false })
    setPast(data || []); setPastYear(String(data?.[0]?.year || ''))
  }

  const groups = useMemo(() => {
    const g = {}
    cats.forEach(c => { (g[c.grp] ||= { grp: c.grp, kind: c.grp_kind, cats: [] }).cats.push(c) })
    const order = { class: 0, squad: 1, club: 2, house: 3 }
    return Object.values(g).sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.grp.localeCompare(b.grp))
  }, [cats])

  if (!cur) return <div style={{ color: 'var(--text-tertiary)' }}>Loading…</div>
  const decided = cats.filter(c => c.winner_name).length

  return (
    <div>
      {/* year + nominations open / close */}
      <div className="card" style={{ marginBottom: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <b style={{ fontSize: 16 }}>🏆 Awards</b>
        <input type="number" value={cur.year} onChange={e => { const y = parseInt(e.target.value) || cur.year; saveCur({ year: y }).then(() => load({ ...cur, year: y })) }} style={{ width: 90 }} />
        <label style={{ fontSize: 13 }}>Nominations close <input type="date" value={cur.close || ''} onChange={e => saveCur({ close: e.target.value })} /></label>
        <button className={`btn btn-sm${cur.open ? ' btn-primary' : ''}`} onClick={() => saveCur({ open: !cur.open })}>{cur.open ? '✓ Nominations open' : 'Open nominations'}</button>
        {cats.length > 0 && <button type="button" title={`Delete all ${cur.year} awards to start again`} onClick={deleteYear}
          style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, border: '1px solid #E24B4A88', background: 'none', color: '#E24B4A', cursor: 'pointer' }}>🗑 Delete</button>}
        {cats.length > 0 && !setup?.edit && <button type="button" title="Change which classes get class awards" onClick={startEdit}
          style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'none', color: 'var(--text)', cursor: 'pointer' }}>✏️ Edit classes</button>}
        {cats.length > 0 && <span style={{ fontSize: 13, fontWeight: 700, background: '#EF9F2722', color: '#EF9F27', borderRadius: 999, padding: '2px 10px' }}>{cats.filter(c => c.grp_kind !== 'house').length} awards</span>}
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{cats.length ? `${decided} decided · ${noms.length} nominations · ${votes.length} votes` : ''}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {cats.length > 0 && <button className="btn btn-sm" onClick={exportRegister}>⬇ Awards register (Excel)</button>}
          <button className="btn btn-sm" onClick={past ? () => setPast(null) : loadPast}>📜 {past ? 'Hide past years' : 'Past years'}</button>
        </span>
      </div>

      {past && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <b>📜 Past awards (admin record)</b>
            <select value={pastYear} onChange={e => setPastYear(e.target.value)}>{[...new Set(past.map(p => p.year))].map(y => <option key={y}>{y}</option>)}</select>
          </div>
          {Object.entries(past.filter(p => String(p.year) === pastYear).reduce((g, p) => { (g[p.grp || ''] ||= []).push(p); return g }, {})).map(([g, l]) => (
            <div key={g} style={{ marginBottom: 8 }}><div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>{g}</div>
              {l.map(p => <div key={p.id} style={{ fontSize: 13, display: 'flex', gap: 8 }}><span style={{ width: 200, color: 'var(--text-secondary)' }}>{p.category}</span><b>{p.winner}</b></div>)}
            </div>
          ))}
        </div>
      )}

      {(!cats.length || setup?.edit) && (
        <div className="card" style={{ marginBottom: 12 }}>
          {!setup ? (
            <>
              <div style={{ fontSize: 14, marginBottom: 8 }}>No awards set up for {cur.year} yet.</div>
              <button className="btn btn-primary" onClick={() => setSetup({ classIds: new Set(classes.filter(c => !isOtherSession(c)).map(c => c.id)) })}>Start Awards {cur.year}</button>
            </>
          ) : (
            <>
              <div style={{ fontSize: 13, marginBottom: 6 }}>Classes that get class awards ({CLASS_CATS.join(', ')}). KR, KRBA and club awards are added too.</div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <button className="btn btn-sm" onClick={() => setSetup(s => ({ ...s, classIds: new Set(classes.filter(c => showOther || !isOtherSession(c)).map(c => c.id)) }))}>Tick all</button>
                <button className="btn btn-sm" onClick={() => setSetup(s => ({ ...s, classIds: new Set() }))}>Untick all</button>
                <span style={{ fontSize: 13, alignSelf: 'center', color: 'var(--text-secondary)' }}>{awardGroupsFromClasses(sortClasses(classes.filter(c => showOther || !isOtherSession(c)))).filter(g => g.ids.every(id => setup.classIds.has(id))).length} of {awardGroupsFromClasses(sortClasses(classes.filter(c => showOther || !isOtherSession(c)))).length} classes</span>
                <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setShowOther(v => !v)}>{showOther ? 'Hide other sessions' : `Show other sessions (${classes.filter(isOtherSession).length})`}</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 6, maxHeight: 420, overflowY: 'auto', marginBottom: 10 }}>
                {/* shown the way the awards will be grouped: pairs as in Classes (Mon/Fri, Tue/Thu) and Wed + Sun together */}
                {awardGroupsFromClasses(sortClasses(classes.filter(c => showOther || !isOtherSession(c)))).map(g => {
                  const on = g.ids.every(id => setup.classIds.has(id))
                  return (
                    <label key={g.ids.join('-')} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 16, padding: '10px 12px', borderRadius: 8, cursor: 'pointer',
                      border: `1px solid ${on ? '#1D9E75' : 'var(--border)'}`, background: on ? '#1D9E7518' : 'transparent' }}>
                      <input type="checkbox" checked={on} style={{ width: 24, height: 24, flex: '0 0 24px', margin: 0 }}
                        onChange={() => setSetup(s => { const n = new Set(s.classIds); g.ids.forEach(id => on ? n.delete(id) : n.add(id)); return { ...s, classIds: n } })} />
                      <span><b>{g.label.split(' ').slice(0, 2).join(' ')}</b> {g.label.split(' ').slice(2).join(' ')}</span>
                    </label>
                  )
                })}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary" disabled={busy} onClick={setup.edit ? saveEdit : startYear}>{busy ? 'Saving…' : setup.edit ? 'Save classes' : 'Create awards'}</button>
                <button className="btn" onClick={() => setSetup(null)}>Cancel</button>
              </div>
            </>
          )}
        </div>
      )}

      {cats.length > 0 && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
          <button type="button" className="btn" style={{ flex: 1, justifyContent: 'space-between' }} onClick={() => setListOpen(o => !o)}>
            <b>🏆 Awards {cur.year} -- {groups.filter(g => g.kind !== 'house').length} groups</b><span>{listOpen ? '▲' : '▼'}</span>
          </button>
        </div>
      )}
      {cats.length > 0 && listOpen && <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 6 }}>Press a group to open it · hold a group to delete it from the list</div>}
      {listOpen && groups.filter(g => g.kind !== 'house').map(g => {
        const gDecided = g.cats.filter(c => c.winner_name).length
        return (
          <div key={g.grp} className="card" style={{ padding: 0, marginBottom: 8, overflow: 'hidden' }}>
            <button type="button" title="Press to open · hold to delete"
              onPointerDown={() => { held.current = false; clearTimeout(holdT.current); holdT.current = setTimeout(() => { held.current = true; navigator.vibrate?.(30); deleteGroup(g) }, 650) }}
              onPointerUp={() => clearTimeout(holdT.current)} onPointerLeave={() => clearTimeout(holdT.current)} onContextMenu={e => e.preventDefault()}
              onClick={() => { if (held.current) { held.current = false; return } setOpenGrp(o => ({ ...o, [g.grp]: !o[g.grp] })) }} style={{ width: '100%', display: 'flex', gap: 8, padding: '11px 14px', userSelect: 'none', WebkitUserSelect: 'none', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', textAlign: 'left', fontFamily: 'var(--font-sans)' }}>
              {(() => {
                // how many of this group's awards have nominations (or votes) in -- colours the group name
                const gNom = g.cats.filter(c => noms.some(n => n.category_id === c.id) || votes.some(v => v.category_id === c.id)).length
                const col = gNom === 0 ? 'var(--text)' : gNom === g.cats.length ? '#1D9E75' : '#EF9F27'
                return (
                  <>
                    <b style={{ flex: 1, color: col }}>{g.grp}</b>
                    <span style={{ fontSize: 12, textAlign: 'right', color: 'var(--text-secondary)' }}>
                      <span style={{ color: col === 'var(--text)' ? 'var(--text-tertiary)' : col, fontWeight: 600 }}>{gNom} of {g.cats.length} nominated</span>
                      <br /><span style={{ color: gDecided === g.cats.length ? '#1D9E75' : 'var(--text-secondary)' }}>{gDecided} decided</span>
                    </span>
                  </>
                )
              })()}
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{openGrp[g.grp] ? '▲' : '▼'}</span>
            </button>
            <div className={`kc-slide${openGrp[g.grp] ? ' open' : ''}`}><div style={{ padding: openGrp[g.grp] ? '0 14px 10px' : 0 }}>
              {g.cats.map(c => {
                // nominees (coaches) or votes (athletes), grouped by person
                const src = c.vote ? votes.filter(v => v.category_id === c.id).map(v => ({ key: v.student_id, student_id: v.student_id, name: v.nominee_name || 'Athlete', by: null }))
                  : noms.filter(n => n.category_id === c.id).map(n => ({ key: n.student_id || n.member_id || n.nominee_name, student_id: n.student_id, member_id: n.member_id, name: n.nominee_name, by: n.coach_name, reason: n.reason }))
                const people = Object.values(src.reduce((m, x) => { const p = (m[x.key] ||= { ...x, count: 0, bys: [], reasons: [] }); p.count++; if (x.by) p.bys.push(x.by); if (x.reason) p.reasons.push(x.reason); return m }, {})).sort((a, b) => b.count - a.count)
                return (
                  <div key={c.id} style={{ borderTop: '1px solid var(--border)', padding: '8px 0' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)', flex: 1 }}>{c.name}{c.vote ? ' · athletes vote' : ''}</span>
                      {c.winner_name && <span style={{ fontSize: 13, fontWeight: 700, color: '#1D9E75' }}>🏆 {c.winner_name} <button className="btn btn-sm" style={{ fontSize: 10, padding: '1px 6px' }} onClick={() => pickWinner(c, null)}>clear</button></span>}
                    </div>
                    {people.length === 0 && <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{c.vote ? 'No votes yet' : 'No nominations yet'}</div>}
                    {people.map(p => (
                      <div key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0' }}>
                        <span style={{ flex: 1, fontSize: 14, fontWeight: c.winner_name === p.name ? 700 : 500 }}>{p.name}
                          {p.reasons.length > 0 && <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 400 }}> -- {p.reasons.join(' / ')}</span>}</span>
                        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{c.vote ? `${p.count} vote${p.count === 1 ? '' : 's'}` : p.bys.join(', ')}</span>
                        {c.winner_name !== p.name && <button className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => pickWinner(c, p)}>Pick</button>}
                      </div>
                    ))}
                    {c.grp_kind === 'club' && (
                      <button className="btn btn-sm" style={{ fontSize: 11, marginTop: 4 }} onClick={() => { const nm = prompt(`Winner for ${c.name}:`, c.winner_name || ''); if (nm != null) pickWinner(c, nm.trim() ? { name: nm.trim() } : null) }}>✏️ Type a winner</button>
                    )}
                  </div>
                )
              })}
            </div></div>
          </div>
        )
      })}

      {/* 🥊 athlete league winners (KR / KRBA athletes with an app login) -- press to show / hide */}
      {cats.length > 0 && (
        <div className="card" style={{ marginBottom: 8, padding: 0, overflow: 'hidden' }}>
          <button type="button" onClick={() => { const o = !athOpen; setAthOpen(o); if (o && !ath) loadAthletes() }}
            style={{ width: '100%', display: 'flex', gap: 8, alignItems: 'center', padding: '12px 14px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', textAlign: 'left', fontFamily: 'var(--font-sans)' }}>
            <b style={{ flex: 1 }}>🥊 Athlete league <span style={{ fontWeight: 400, color: 'var(--text-secondary)', fontSize: 12 }}>from the points</span></b>
            {groups.find(g => g.grp === 'Athlete league') && <span style={{ fontSize: 12, color: '#1D9E75' }}>✓ saved</span>}
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{athOpen ? '▲' : '▼'}</span>
          </button>
          <div className={`kc-slide${athOpen ? ' open' : ''}`}><div style={{ padding: athOpen ? '0 14px 14px' : 0 }}>
            {!ath ? <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</div> : (
              <>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 6 }}>KR and KRBA athletes using the app ({ath.count}) -- the ones left out of the club league and house top 3s.</div>
                {ath.top.map((p, i) => (
                  <div key={p.student_id} style={{ display: 'flex', gap: 10, alignItems: 'baseline', fontSize: 14, padding: '3px 0', borderTop: i ? 'none' : '1px solid var(--border)', paddingTop: i ? 3 : 10 }}>
                    <span style={{ width: 22, color: ['#EF9F27', '#9CA3AF', '#B87333'][i], fontWeight: 800 }}>{i + 1}</span>
                    <span style={{ flex: 1 }}>{p.name} <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{p.squad} · {p.house}</span></span>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.pts}</span>
                  </div>
                ))}
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 8, display: 'grid', gap: 4, fontSize: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>🥇 KR athlete league winner</span><b>{ath.kr ? `${ath.kr.name} (${ath.kr.pts})` : '—'}</b></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>🥇 KRBA athlete league winner</span><b>{ath.krba ? `${ath.krba.name} (${ath.krba.pts})` : '—'}</b></div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button className="btn btn-sm" onClick={loadAthletes}>🔄 Refresh</button>
                  <button className="btn btn-sm btn-primary" onClick={saveAthletes}>Save to register</button>
                </div>
              </>
            )}
          </div></div>
        </div>
      )}

      {/* houses from the points -- press to show / hide */}
      {cats.length > 0 && (
        <div className="card" style={{ marginBottom: 8, padding: 0, overflow: 'hidden' }}>
          <button type="button" onClick={() => { const o = !housesOpen; setHousesOpen(o); if (o && !houses) loadHouses() }}
            style={{ width: '100%', display: 'flex', gap: 8, alignItems: 'center', padding: '12px 14px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', textAlign: 'left', fontFamily: 'var(--font-sans)' }}>
            <b style={{ flex: 1 }}>🏠 Houses <span style={{ fontWeight: 400, color: 'var(--text-secondary)', fontSize: 12 }}>from the points</span></b>
            {groups.find(g => g.grp === 'Houses') && <span style={{ fontSize: 12, color: '#1D9E75' }}>✓ saved</span>}
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{housesOpen ? '▲' : '▼'}</span>
          </button>
          <div className={`kc-slide${housesOpen ? ' open' : ''}`}><div style={{ padding: housesOpen ? '0 14px 14px' : 0 }}>
            {!houses ? <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</div> : (
              <>
                {houses.list.map(h => (
                  <div key={h.name} style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                      <b style={{ fontSize: 15, color: HOUSE_COL[h.name.split(' ')[0].toLowerCase()] || 'var(--text)' }}>{h.name}</b>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{h.points} pts</span>
                    </div>
                    {h.top.map((p, i) => (
                      <div key={p.student_id} style={{ display: 'flex', gap: 10, alignItems: 'baseline', fontSize: 14, padding: '2px 0' }}>
                        <span style={{ width: 22, color: ['#EF9F27', '#9CA3AF', '#B87333'][i], fontWeight: 800 }}>{i + 1}</span>
                        <span style={{ flex: 1 }}>{p.name}</span>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.pts}</span>
                      </div>
                    ))}
                  </div>
                ))}
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'grid', gap: 4, fontSize: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>🏆 House winners</span><b>{houses.winner}</b></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>🥇 Student house winner</span><b>{houses.student?.name}{houses.student ? ` (${houses.student.pts})` : ''}</b></div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button className="btn btn-sm" onClick={loadHouses}>🔄 Refresh</button>
                  <button className="btn btn-sm btn-primary" onClick={saveHouses}>Save to register</button>
                </div>
              </>
            )}
          </div></div>
        </div>
      )}
    </div>
  )
}
