import { useState, useEffect } from 'react'
import { footageCategory, FOOTAGE_TYPES } from '../../lib/footageType.js'
import { supabase } from '../../lib/supabase.js'
import { footageUrl } from '../../lib/footageUrl.js'
import FightFootagePlayer from './FightFootagePlayer.jsx'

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

  return (
    <div className="card" style={{ padding: 14, marginBottom: 10 }}>
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{title || '🥊 Fight footage from your coach'}</div>
      {/* grouped by type (Dec 2026): Bouts / Sparring / Training / Opponents */}
      {['bout', 'sparring', 'training', 'opponent', 'study'].map(cat => {
        const list = footage.filter(item => { const c = item.kind === 'study' ? 'study' : footageCategory(item); return cat === 'bout' ? (c === 'bout' || c === 'other') : c === cat })
        if (!list.length) return null
        const groups = new Set(footage.map(item => item.kind === 'study' ? 'study' : footageCategory(item) === 'other' ? 'bout' : footageCategory(item)))
        return (
      <div key={cat} style={{ marginBottom: 10 }}>
      {groups.size > 1 && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', margin: '2px 0 6px' }}>{FOOTAGE_TYPES[cat].icon} {FOOTAGE_TYPES[cat].section} · {list.length}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {list.map(item => (
          <div key={item.id} onClick={() => open(item)} style={{ cursor: 'pointer', padding: '8px 10px', background: 'var(--bg-secondary)', borderRadius: 8, display: 'flex', gap: 10, alignItems: 'center' }}>
            {item.thumb && <img src={item.thumb} alt="" style={{ width: 64, height: 36, objectFit: 'cover', borderRadius: 6, flexShrink: 0, background: '#000' }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{item.link_url ? '🔗' : '▶️'} {item.kind === 'study' ? '📚 ' : ''}{item.title}</div>
            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
              {new Date(item.uploaded_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            </div>
            {item.description && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{item.description}</div>}
            </div>
          </div>
        ))}
      </div>
      </div>
        )
      })}

      {playingUrl && (
        <FightFootagePlayer videoUrl={playingUrl} title={playingTitle} footageId={playingItem?.id} storagePath={playingItem?.storage_path}
          rotation={playingItem?.rotation}
          onClose={() => { setPlayingUrl(null); setPlayingTitle(''); setPlayingItem(null) }} />
      )}
    </div>
  )
}
