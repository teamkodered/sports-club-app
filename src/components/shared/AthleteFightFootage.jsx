import { useState, useEffect } from 'react'
import { footageCategory, FOOTAGE_TYPES } from '../../lib/footageType.js'
import { supabase } from '../../lib/supabase.js'
import { footageUrl } from '../../lib/footageUrl.js'
import FightFootagePlayer from './FightFootagePlayer.jsx'
import FightList from './FightList.jsx'

// Shows an athlete the fight footage a coach has shared with them
// (tagged specifically, or sent to the whole team).
//
// IMPORTANT: this deliberately does NOT rely on RLS alone to scope
// what's visible here. RLS on fight_footage correctly grants staff
// (admin/captain) full access to everything -- which is the right
// behaviour generally, but it also means a coach who's *also*
// registered as a student (a common setup, training under their own
// account) would see every coach-only clip when using this
// athlete-facing view too, since their account genuinely has staff
// privileges. This component is specifically the "what would a plain
// athlete see" experience, so it explicitly filters to only
// published clips that are whole-team, or that this exact student is on
// the viewer list for / tagged as being in (depending on access_mode),
// regardless of what the signed-in account's broader role can reach.
export default function AthleteFightFootage({ studentId, onlyStudy = false, noStudy = false, title }) {
  const [footage, setFootage] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [playingUrl, setPlayingUrl] = useState(null)
  const [playingTitle, setPlayingTitle] = useState('')
  const [playingItem, setPlayingItem] = useState(null)

  useEffect(() => {
    if (!studentId) return
    Promise.all([
      supabase.from('fight_footage').select('*, fight_footage_athletes(student_id), fight_footage_featured(student_id)').order('uploaded_at', { ascending: false }),
      supabase.from('students').select('is_kr, discipline, discipline_codes').eq('id', studentId).maybeSingle(),
    ]).then(([{ data }, { data: me }]) => {
      const isKrba = me?.discipline === 'KRBA' || /(^|\/)\s*KRBA\s*(\/|$)/i.test(String(me?.discipline_codes || '')), isKrk = !!me?.is_kr
      // Mirrors the fight_footage_athlete_read policy exactly: published,
      // and either whole team, on the viewer list, or in the fight.
      const has = (rows) => (rows || []).some(a => a.student_id === studentId)
      const visible = (data || []).filter(item => item.published && (
        item.access_mode === 'all'
        || (item.access_mode === 'team_kr' && isKrk)
        || (item.access_mode === 'team_krba' && isKrba)
        || (item.access_mode === 'select_athletes' && has(item.fight_footage_athletes))
        || (item.access_mode === 'featured' && has(item.fight_footage_featured))
      ))
      setFootage(onlyStudy ? visible.filter(i => i.kind === 'study') : noStudy ? visible.filter(i => i.kind !== 'study') : visible)
      setLoaded(true)
    })
  }, [studentId])

  async function open(item) {
    // Study links (Media > 📚 Study) open the web page; videos play here as before
    if (item.link_url) { window.open(item.link_url, '_blank', 'noopener'); return }
    const data = await footageUrl(item)
    if (data.error) { alert("Couldn't open this video: " + data.error); return }
    setPlayingUrl(data.url)
    setPlayingTitle(item.title)
    setPlayingItem(item)
  }

  if (onlyStudy && loaded && footage.length === 0) return <div className="card" style={{ padding: 14, marginBottom: 10, fontSize: 13, color: 'var(--text-tertiary)' }}>No study videos shared with you yet.</div>
  if (!loaded || footage.length === 0) return null

  // Fights (Dec 2026): Bouts / Sparring / Training / Opponents folders, each press to open,
  // newest first with sortable Date / Title columns. Study keeps its single list.
  const groups = onlyStudy ? [['study', footage]] : ['bout', 'sparring', 'training', 'opponent'].map(cat => [cat, footage.filter(item => {
    const c = item.kind === 'study' ? 'study' : footageCategory(item)
    return cat === 'bout' ? (c === 'bout' || c === 'other' || c === 'study') : c === cat
  })]).filter(([, list]) => list.length)
  return (
    <div style={{ marginBottom: 2 }}>
      {onlyStudy
        ? <div className="card" style={{ padding: 14, marginBottom: 10 }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{title || '📚 Study videos'}</div>
            <FightList items={footage} onPlay={open} />
          </div>
        : groups.map(([cat, list]) => (
            <FightFolder key={cat} icon={FOOTAGE_TYPES[cat].icon} label={FOOTAGE_TYPES[cat].section} count={list.length}>
              <FightList items={list} onPlay={open} />
            </FightFolder>
          ))}

      {playingUrl && (
        <FightFootagePlayer videoUrl={playingUrl} title={playingTitle} footageId={playingItem?.id} storagePath={playingItem?.storage_path}
          rotation={playingItem?.rotation}
          onClose={() => { setPlayingUrl(null); setPlayingTitle(''); setPlayingItem(null) }} />
      )}
    </div>
  )
}

function FightFolder({ icon, label, count, children }) {
  const [o, setO] = useState(false)
  return (
    <div style={{ marginBottom: 12 }}>
      <button type="button" className="card" onClick={() => setO(v => !v)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: 16, marginBottom: o ? 8 : 0, cursor: 'pointer', textAlign: 'left', color: 'var(--text)', fontSize: 16, fontWeight: 700 }}>
        <span style={{ fontSize: 20 }}>{icon}</span><span style={{ flex: 1 }}>{label}</span>
        <span style={{ minWidth: 24, textAlign: 'center', fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: '#378ADD', color: '#fff' }}>{count}</span>
        <span style={{ color: 'var(--text-tertiary)', fontSize: 14 }}>{o ? '▲' : '▼'}</span>
      </button>
      {o && children}
    </div>
  )
}
