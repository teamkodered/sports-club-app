import { useEffect, useMemo, useState } from 'react'
import { footageCategory } from '../../lib/footageType.js'
import { supabase } from '../../lib/supabase.js'
import { footageUrl } from '../../lib/footageUrl.js'
import SessionFootage from '../shared/SessionFootage.jsx'
import FightFootagePlayer from '../shared/FightFootagePlayer.jsx'
import FightList from '../shared/FightList.jsx'
import MediaViewer from '../shared/MediaViewer.jsx'

// Media > Athletes (Oct 2026): a register-style list (filters at the top); press a name
// to see that athlete's footage underneath -- Training (CCTV), Fights, Opponents,
// Uploads (grouped by the section they were uploaded from). Each heading shows a count.
const SECTION_NAMES = { mentality: '🧠 Mentality', tactical: '🧩 Tactical', technique: '🥊 Technical', physical: '💪 Physical', wellbeing: '🌱 Foundation', test: '📋 Tests', notes: '📝 Notes' }
const nameOf = s => `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()

export default function AthleteMedia({ students = [], useOwnFilters = true }) {
  // useOwnFilters = false: the list is already filtered by the caller (coach dashboard TEAM banner)
  const [show, setShow] = useState('all') // all | kr | krba
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(null)
  const list = useMemo(() => students
    .filter(s => s.is_kr || s.is_pts || s.discipline === 'KRBA')
    .filter(s => show === 'all' || (show === 'krba' ? s.discipline === 'KRBA' : s.discipline !== 'KRBA'))
    .filter(s => !search || nameOf(s).toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b))), [students, show, search])
  return (
    <div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search athlete…" style={{ flex: '1 1 160px', minWidth: 140 }} />
        {useOwnFilters && [['all', 'All'], ['kr', 'KR'], ['krba', 'KRBA']].map(([k, l]) => <button key={k} type="button" className={show === k ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => setShow(k)}>{l}</button>)}
        <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{list.length} athletes</span>
      </div>
      {list.map(s => (
        <div key={s.id} className="card" style={{ padding: 0, marginBottom: 6, overflow: 'hidden' }}>
          <button type="button" onClick={() => setOpen(o => o === s.id ? null : s.id)}
            style={{ all: 'unset', boxSizing: 'border-box', width: '100%', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px' }}>
            <span style={{ width: 34, height: 34, borderRadius: '50%', background: '#9B1C1C', color: '#fff', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
              {s.photo_url ? <img src={s.photo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : `${s.members?.first_name?.[0] || ''}${s.members?.last_name?.[0] || ''}`}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, fontSize: 15 }}>{nameOf(s)}</span>
              <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{s.discipline === 'KRBA' ? 'KRBA' : 'KR'}{s.in_comp ? ' · In comp' : ''}</span>
            </span>
            <span style={{ color: 'var(--text-tertiary)' }}>{open === s.id ? '▾' : '▸'}</span>
          </button>
          {open === s.id && <AthleteFolders student={s} />}
        </div>
      ))}
      {!list.length && <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No athletes match.</p>}
    </div>
  )
}

function Folder({ icon, title, count, children, defaultOpen = false }) {
  const [o, setO] = useState(defaultOpen)
  return (
    <div style={{ borderTop: '1px solid var(--border)' }}>
      <button type="button" onClick={() => setO(v => !v)} style={{ all: 'unset', boxSizing: 'border-box', width: '100%', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px' }}>
        <span>{icon}</span><b style={{ flex: 1, fontSize: 13 }}>{title}</b>
        <span style={{ minWidth: 22, textAlign: 'center', fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 10, background: count && !String(count).startsWith('0 ') ? '#378ADD' : 'var(--bg-secondary)', color: count && !String(count).startsWith('0 ') ? '#fff' : 'var(--text-tertiary)' }}>{count ?? '…'}</span>
        <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{o ? '▲' : '▼'}</span>
      </button>
      {o && <div style={{ padding: '0 14px 12px' }}>{children}</div>}
    </div>
  )
}

function AthleteFolders({ student }) {
  const [fights, setFights] = useState(null)
  const [opps, setOpps] = useState(null)
  const [uploads, setUploads] = useState(null)
  const [cctvCount, setCctvCount] = useState(null)
  const [playing, setPlaying] = useState(null)
  const [viewer, setViewer] = useState(null)
  useEffect(() => {
    supabase.from('fight_footage_featured').select('fight_footage(*)').eq('student_id', student.id)
      .then(({ data }) => setFights((data || []).map(r => r.fight_footage).filter(f => f && f.kind !== 'study').sort((a, b) => String(b.uploaded_at || b.created_at).localeCompare(String(a.uploaded_at || a.created_at)))), () => setFights([]))
    supabase.from('opponent_notes').select('*').eq('student_id', student.id).order('created_at', { ascending: false })
      .then(({ data }) => setOpps(data || []), () => setOpps([]))
    supabase.from('athlete_profiles').select('media_files').eq('student_id', student.id).maybeSingle()
      .then(({ data }) => setUploads(Array.isArray(data?.media_files) ? data.media_files : []), () => setUploads([]))
  }, [student.id])

  async function playFight(f) {
    const d = await footageUrl(f)
    if (d.error) { alert('Could not open this video: ' + d.error); return }
    setPlaying({ url: d.url, item: f })
  }

  const oppVideos = (fights || []).filter(f => footageCategory(f) === 'opponent')
  const opponents = useMemo(() => { const m = {}; for (const n of opps || []) (m[n.opponent_name || 'Unknown'] ||= []).push(n); return m }, [opps])
  const bySection = useMemo(() => { const m = {}; for (const f of uploads || []) (m[f.section_key || 'other'] ||= []).push(f); return m }, [uploads])
  const thumb = f => (
    <button key={f.url} type="button" onClick={() => setViewer({ items: uploads.filter(x => (x.section_key || 'other') === (f.section_key || 'other')), index: uploads.filter(x => (x.section_key || 'other') === (f.section_key || 'other')).indexOf(f) })}
      style={{ all: 'unset', cursor: 'pointer', width: 64, height: 64, borderRadius: 6, overflow: 'hidden', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }} title={f.name}>
      {f.type?.startsWith('image') ? <img src={f.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : f.type?.includes('video') ? '🎬' : '📄'}
    </button>
  )
  return (
    <div>
      <Folder icon="📹" title="Training (CCTV)" count={cctvCount == null ? null : `${cctvCount.sessions} session${cctvCount.sessions === 1 ? '' : 's'} · ${cctvCount.clips} clip${cctvCount.clips === 1 ? '' : 's'}`}>
        <SessionFootage studentId={student.id} onCount={setCctvCount} collapsible={false} />
      </Folder>
      {/* Fights split by type (Dec 2026): bouts, sparring and training each have their own folder */}
      {[['bout', '🥊', 'Bouts'], ['sparring', '🤜', 'Sparring'], ['training', '🏋️', 'Training videos']].map(([k, icon, label]) => {
        const list = (fights || []).filter(f => { const c = footageCategory(f); return k === 'bout' ? (c === 'bout' || c === 'other') : c === k })
        if (k !== 'bout' && fights && !list.length) return null
        return (
          <Folder key={k} icon={icon} title={label} count={fights ? list.length : null}>
            <FightList items={list} onPlay={playFight} canEdit empty="No bout footage featuring them." />
          </Folder>
        )
      })}
      <Folder icon="👤" title="Opponents" count={opps ? Object.keys(opponents).length + oppVideos.length : null}>
        {oppVideos.length > 0 && <div style={{ marginBottom: 10 }}><FightList items={oppVideos} onPlay={playFight} canEdit /></div>}
        {Object.keys(opponents).length ? Object.entries(opponents).map(([name, notes]) => (
          <div key={name} style={{ marginBottom: 8 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{name} <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-tertiary)' }}>· {notes.length} note{notes.length === 1 ? '' : 's'}</span></div>
            {notes.slice(0, 3).map(n => <div key={n.id} style={{ fontSize: 12, color: 'var(--text-secondary)', paddingLeft: 8 }}>• {n.note_text || n.notes || n.text || ''}{n.video_url ? <> · <a href={n.video_url} target="_blank" rel="noreferrer">video</a></> : null}</div>)}
          </div>
        )) : !oppVideos.length && <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: 0 }}>No opponents recorded.</p>}
      </Folder>
      <Folder icon="⬆️" title="Uploads" count={uploads?.length}>
        {uploads?.length ? Object.entries(bySection).map(([sec, files]) => (
          <div key={sec} style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{SECTION_NAMES[sec] || sec} <span style={{ fontSize: 10, padding: '0 6px', borderRadius: 8, background: 'var(--bg-secondary)', color: 'var(--text-tertiary)' }}>{files.length}</span></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{files.map(thumb)}</div>
          </div>
        )) : <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: 0 }}>Nothing uploaded yet.</p>}
      </Folder>
      {playing && <FightFootagePlayer videoUrl={playing.url} title={playing.item.title} footageId={playing.item.id} storagePath={playing.item.storage_path} rotation={playing.item.rotation} noteStudentId={student?.id} isCoach onClose={() => setPlaying(null)} />}
      {viewer && <MediaViewer items={viewer.items} start={Math.max(0, viewer.index)} onClose={() => setViewer(null)} />}
    </div>
  )
}

// The athlete's fight videos on their own (Bouts / Sparring / Training / Opponent videos) -- used on
// the coach's student record (Athlete profiles > Media), in a card like Session footage.
// YouTube titles come with &amp; / &#39; -- turn them back into text (never inserted as HTML)
const decodeEntities = t => { const d = document.createElement('textarea'); d.innerHTML = String(t || ''); return d.value }

// "A (ENG) 70kg v B (IRL) 70kg Final Strandja 2026 (women)" -> the side that isn't the athlete
function opponentOf(title, surname) {
  const t = String(title || '').replace(/^.*? – /, '')                       // drop "Event – " prefix added on import
  const m = t.split(/\s+(?:v|vs|V|VS|Vs)\.?\s+/)
  if (m.length < 2) return null
  const clean = x => x.replace(/\s*-\s*\d{1,2}[ _]\d{1,2}[ _]\d{4}.*$/, '').replace(/\s+\d+\s*kg\b.*$/i, '').replace(/\s+(final|semi|quarter|prelim|round|sixteen|additional).*$/i, '').trim()
  const a = clean(m[0]), b = clean(m[1])
  const s = String(surname || '').toLowerCase()
  const opp = s && a.toLowerCase().includes(s) ? b : s && b.toLowerCase().includes(s) ? a : null
  if (!opp || opp.length < 3) return null
  const cm = opp.match(/^(.*?)\s*\(([A-Za-z]{2,3})\)\s*$/)
  return cm ? { name: cm[1].trim(), country: cm[2].toUpperCase() } : { name: opp, country: '' }
}

export function FightFolders({ studentId }) {
  const [fights, setFights] = useState(null)
  const [playing, setPlaying] = useState(null)
  const [who, setWho] = useState(null)            // { first, last }
  const [oppQ, setOppQ] = useState(''), [oppOpen, setOppOpen] = useState(null)
  const [yt, setYt] = useState(null), [ytQ, setYtQ] = useState(''), [ytBusy, setYtBusy] = useState(false), [ytErr, setYtErr] = useState(null)
  useEffect(() => {
    if (!studentId) return
    Promise.all([
      supabase.from('students').select('gender, discipline, members(first_name, last_name)').eq('id', studentId).maybeSingle(),
      supabase.from('athlete_profiles').select('weight_division, age_division_boxing, age_division_kickboxing').eq('student_id', studentId).maybeSingle(),
    ]).then(([{ data }, { data: ap }]) => setWho({
      first: data?.members?.first_name || '', last: data?.members?.last_name || '',
      gender: data?.gender || null, boxer: data?.discipline === 'KRBA',
      weight: ap?.weight_division || '', age: (data?.discipline === 'KRBA' ? ap?.age_division_boxing : ap?.age_division_kickboxing) || '',
    }))
  }, [studentId])
  useEffect(() => {
    if (!studentId) return
    supabase.from('fight_footage_featured').select('fight_footage(*)').eq('student_id', studentId)
      .then(({ data }) => setFights((data || []).map(r => r.fight_footage).filter(f => f && f.kind !== 'study')), () => setFights([]))
  }, [studentId])
  async function playFight(f) {
    if (f.link_url) { window.open(f.link_url, '_blank', 'noopener'); return }
    const d = await footageUrl(f)
    if (d.error) { alert('Could not open this video: ' + d.error); return }
    setPlaying({ url: d.url, item: f })
  }
  // 👤 opponents, read from the bout / sparring titles ("A (ENG) v B (IRL) …")
  const opponents = useMemo(() => {
    const map = {}
    for (const f of fights || []) {
      const o = opponentOf(f.title, who?.last)
      if (!o) continue
      const k = o.name.toLowerCase()
      const e = (map[k] = map[k] || { ...o, videos: [] })
      if (!e.country && o.country) e.country = o.country
      e.videos.push(f)
    }
    return Object.values(map).sort((a, b) => b.videos.length - a.videos.length || a.name.localeCompare(b.name))
  }, [fights, who])
  // the athlete's division from their bout titles: most common "70kg" + women / men
  const division = useMemo(() => {
    const kg = {}, sex = { women: 0, men: 0 }
    for (const f of fights || []) {
      const t = String(f.title || '')
      const m = t.match(/(\d{2,3})\s*kg/i); if (m) kg[m[1]] = (kg[m[1]] || 0) + 1
      if (/\bwomen\b/i.test(t)) sex.women++; else if (/\bmen\b/i.test(t)) sex.men++
    }
    const w = Object.entries(kg).sort((a, b) => b[1] - a[1])[0]?.[0]
    return w ? `${sex.women >= sex.men && sex.women ? "Women's" : sex.men ? "Men's" : ''} ${w}kg`.trim() : ''
  }, [fights])
  // the division from their PROFILE (weight division + age division + sex + sport), e.g. "Women's Elite 70kg boxing"
  const profileDivision = useMemo(() => {
    if (!who?.weight) return ''
    const kg = String(who.weight).replace(/^[-\s]+/, '').replace(/\s*kg$/i, '') + 'kg'
    const sexW = who.gender === 'F' ? "Women's" : who.gender === 'M' ? "Men's" : ''
    const age = /^(elite|senior|open)$/i.test(who.age || '') ? '' : (who.age || '')
    return [sexW, age, kg, who.boxer ? 'boxing' : 'kickboxing'].filter(Boolean).join(' ')
  }, [who])
  async function ytSearch(extra = []) {
    setYtBusy(true); setYtErr(null)
    try {
      const { data: sd } = await supabase.auth.getSession()
      const sport = who?.boxer ? 'boxing' : 'kickboxing'
      const base = (ytQ.trim() || profileDivision || `${division} ${sport}`).trim()
      // the division from the profile AND the one read from their bout titles (if different), plus their own name
      const queries = [base, profileDivision, division && `${division} ${sport}`, `${who?.first || ''} ${who?.last || ''} ${sport}`.trim(), ...extra].filter(Boolean)
      const r = await fetch('/.netlify/functions/youtube-search', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sd?.session?.access_token}` }, body: JSON.stringify({ queries }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || r.statusText)
      setYt(j.videos || [])
    } catch (e) { setYtErr(e.message) }
    setYtBusy(false)
  }
  const groups = [['bout', '🥊', 'Bouts'], ['sparring', '🤜', 'Sparring'], ['training', '🏋️', 'Training videos'], ['opponent', '👤', 'Opponent videos']]
    .map(([k, icon, label]) => [k, icon, label, (fights || []).filter(f => { const c = footageCategory(f); return k === 'bout' ? (c === 'bout' || c === 'other') : c === k })])
  return (
    <div className="card" style={{ padding: 0, marginBottom: 12, overflow: 'hidden' }}>
      <div style={{ padding: '12px 14px 4px', fontSize: 14, fontWeight: 600 }}>🥊 Fight videos <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-tertiary)' }}>{fights ? `${fights.length} · press a folder to open` : 'loading…'}</span></div>
      {groups.filter(([k, , , list]) => k === 'bout' || list.length).map(([k, icon, label, list]) => (
        <Folder key={k} icon={icon} title={label} count={fights ? list.length : null}>
          <FightList items={list} onPlay={playFight} canEdit empty="No bout footage featuring them." />
        </Folder>
      ))}
      {/* 🔍 opponent search: everyone they've boxed / sparred, from the video titles */}
      {opponents.length > 0 && (
        <Folder icon="🔍" title="Opponent search" count={opponents.length}>
          <input type="search" value={oppQ} onChange={e => setOppQ(e.target.value)} placeholder="Search opponents or country (e.g. IRL)…"
            style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14, marginBottom: 8 }} />
          {opponents.filter(o => !oppQ.trim() || `${o.name} ${o.country}`.toLowerCase().includes(oppQ.trim().toLowerCase())).map(o => (
            <div key={o.name} style={{ marginBottom: 6 }}>
              <button type="button" className="btn btn-sm" onClick={() => setOppOpen(x => x === o.name ? null : o.name)} style={{ width: '100%', justifyContent: 'space-between' }}>
                <span>{o.name}{o.country ? ` (${o.country})` : ''}</span><span style={{ color: 'var(--text-tertiary)' }}>{o.videos.length} video{o.videos.length === 1 ? '' : 's'} {oppOpen === o.name ? '▲' : '▼'}</span>
              </button>
              {oppOpen === o.name && <div style={{ marginTop: 6 }}><FightList items={o.videos} onPlay={playFight} canEdit /></div>}
            </div>
          ))}
        </Folder>
      )}
      {/* ▶ YouTube: their division's bouts (and their opponents), newest first */}
      <Folder icon="▶️" title="YouTube bouts" count={yt ? yt.length : null}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <input type="search" value={ytQ} onChange={e => setYtQ(e.target.value)} placeholder={profileDivision || (division ? `${division} ${who?.boxer ? 'boxing' : 'kickboxing'}` : 'e.g. Women\'s 70kg boxing')}
            onKeyDown={e => { if (e.key === 'Enter') ytSearch() }}
            style={{ flex: 1, minWidth: 0, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14 }} />
          <button className="btn btn-sm btn-primary" disabled={ytBusy} onClick={() => ytSearch()}>{ytBusy ? 'Searching…' : 'Search'}</button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 6 }}>
          Division: {profileDivision ? <b>{profileDivision}</b> : <i>not set on their profile</i>} (profile){division && <> · <b>{division}</b> (from their bouts)</>}
        </div>
        {opponents.length > 0 && (
          <button className="btn btn-sm" disabled={ytBusy} style={{ marginBottom: 8 }} title="Also search YouTube for their recent opponents in the division"
            onClick={() => ytSearch(opponents.slice(0, 5).map(o => `${o.name} boxing`))}>+ Include top opponents ({Math.min(5, opponents.length)})</button>
        )}
        {ytErr && <p style={{ fontSize: 12, color: '#E24B4A', margin: '4px 0' }}>{ytErr}</p>}
        {yt && !yt.length && <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: 0 }}>No videos found.</p>}
        {(yt || []).map(v => (
          <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer" className="card"
            style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 8, marginBottom: 6, textDecoration: 'none', color: 'var(--text)' }}>
            {v.thumb && <img src={v.thumb} alt="" style={{ width: 96, height: 54, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{decodeEntities(v.title)}</div>
              <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>{v.channel} · {new Date(v.published).toLocaleDateString('en-GB')}</div>
            </div>
          </a>
        ))}
      </Folder>
      {playing && <FightFootagePlayer videoUrl={playing.url} title={playing.item.title} footageId={playing.item.id} storagePath={playing.item.storage_path} rotation={playing.item.rotation} noteStudentId={studentId} isCoach onClose={() => setPlaying(null)} />}
    </div>
  )
}
