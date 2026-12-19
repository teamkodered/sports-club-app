import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { footageUrl } from '../../lib/footageUrl.js'
import { footageCategory } from '../../lib/footageType.js'
import FightList from '../shared/FightList.jsx'
import FightFootagePlayer from '../shared/FightFootagePlayer.jsx'

// 👤 Media › Opponents (coaches, Dec 2026): every opponent video in one place.
//   🛡 Team   -- videos added for the whole team (Library "👤 Add to Opponents" › Team)
//   one folder per athlete -- videos added to that athlete's opponents (Library, Google Drive, uploads)
// All coach only. Played from where they live (Dropbox / Drive / app storage); nothing copied.
const nameOf = s => `${s?.members?.first_name || s?.first_name || ''} ${s?.members?.last_name || s?.last_name || ''}`.trim()

function Folder({ icon, title, count, children }) {
  const [o, setO] = useState(false)
  return (
    <div style={{ marginBottom: 10 }}>
      <button type="button" className="card" onClick={() => setO(v => !v)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: 14, marginBottom: o ? 8 : 0, cursor: 'pointer', textAlign: 'left', color: 'var(--text)', fontSize: 15, fontWeight: 700 }}>
        <span style={{ fontSize: 18 }}>{icon}</span><span style={{ flex: 1 }}>{title}</span>
        <span style={{ fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: '#378ADD', color: '#fff' }}>{count}</span>
        <span style={{ color: 'var(--text-tertiary)', fontSize: 14 }}>{o ? '▲' : '▼'}</span>
      </button>
      {o && children}
    </div>
  )
}

export default function OpponentsMedia({ students = [] }) {
  const [rows, setRows] = useState(null)
  const [links, setLinks] = useState([])
  const [playing, setPlaying] = useState(null)
  const byId = useMemo(() => Object.fromEntries((students || []).map(s => [s.id, s])), [students])

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('fight_footage').select('*').eq('kind', 'fight').order('uploaded_at', { ascending: false }).limit(5000)
      const opp = (data || []).filter(f => footageCategory(f) === 'opponent')
      setRows(opp)
      if (opp.length) {
        const ids = opp.map(f => f.id)
        const all = []
        for (let i = 0; i < ids.length; i += 200) {
          const { data: a } = await supabase.from('fight_footage_athletes').select('footage_id, student_id').in('footage_id', ids.slice(i, i + 200))
          all.push(...(a || []))
        }
        setLinks(all)
      }
    })()
  }, [])

  async function play(f) {
    const d = await footageUrl(f)
    if (d.error) return alert('Could not open this video: ' + d.error)
    setPlaying({ url: d.url, item: f })
  }

  if (rows === null) return <div style={{ padding: 16, color: 'var(--text-tertiary)' }}>Loading opponents…</div>
  const team = rows.filter(f => (f.tags || []).includes('Team'))
  const perAthlete = {}
  for (const l of links) { const f = rows.find(r => r.id === l.footage_id); if (f) (perAthlete[l.student_id] ||= []).push(f) }
  const athletes = Object.keys(perAthlete).sort((a, b) => nameOf(byId[a]).localeCompare(nameOf(byId[b])))

  return (
    <div>
      <p style={{ fontSize: 13, color: 'var(--text-tertiary)', marginTop: 0 }}>
        Opponent footage — coach only. Add videos from 📚 Library (open a video › 👤 Add to Opponents) or Google Drive “opponents” folders.
      </p>
      <Folder icon="🛡" title="Team opponents" count={team.length}>
        <FightList items={team} onPlay={play} canEdit empty="No team opponent videos yet." />
      </Folder>
      {athletes.map(id => (
        <Folder key={id} icon="👤" title={nameOf(byId[id]) || 'Unknown athlete'} count={perAthlete[id].length}>
          <FightList items={perAthlete[id]} onPlay={play} canEdit />
        </Folder>
      ))}
      {!team.length && !athletes.length && <div className="card" style={{ padding: 14, fontSize: 13, color: 'var(--text-tertiary)' }}>No opponent videos yet.</div>}
      {playing && <FightFootagePlayer videoUrl={playing.url} title={playing.item.title} footageId={playing.item.id} storagePath={playing.item.storage_path} isCoach onClose={() => setPlaying(null)} />}
    </div>
  )
}
