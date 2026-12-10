import { useEffect, useState } from 'react'
import AppBackBar from '../components/shared/AppBackBar.jsx'
import { useBackableTab } from '../hooks/useBackableTab.js'
import { supabasePublic as supabase } from '../lib/supabasePublic.js'
import { leagueHiddenIds, dropHidden } from '../lib/leagueHidden.js'

// Supabase/PostgREST caps any query with no explicit range at 1000
// rows -- a date range spanning a long period (or a growing club) can
// easily exceed that, silently dropping rows past the cutoff with no
// error. Fetches every matching page until exhausted, so point totals
// are always computed from the complete data set.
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

const HOUSE_COLOURS = {
  'Dragon House': '#E24B4A', 'Super House': '#378ADD',
  'Ice House': '#1D9E75', 'Jet House': '#EF9F27',
}
const HOUSE_LOGOS = {
  'Dragon House': '/logos/house-dragon.png', 'Super House': '/logos/house-super.png',
  'Ice House': '/logos/house-ice.png', 'Jet House': '/logos/house-jet.png',
}
const HOUSE_TEXT_LOGOS = {
  'Dragon House': '/logos/text-dragon.png', 'Super House': '/logos/text-super.png',
  'Ice House': '/logos/text-ice.png', 'Jet House': '/logos/text-jet.png',
}

function maskName(first, last) {
  if (!first) return '—'
  const lastInitial = last ? last[0].toUpperCase() + '.' : ''
  return `${first} ${lastInitial}`
}

export default function LeaguePublic() {
  const [houses, setHouses]     = useState([])
  const [individual, setIndividual] = useState([])
  const [clubName, setClubName] = useState('KR Centre')
  const [clubEmoji, setClubEmoji] = useState('🔥')
  const [loading, setLoading]   = useState(true)
  const [tab, setTab]           = useBackableTab('houses')
  const [topN, setTopN]         = useState(50)
  const [houseTopN, setHouseTopN] = useState(8)
  const [showMedals, setShowMedals] = useState(true)
  const [dateFrom, setDateFrom] = useState(() => { const d = new Date(); d.setMonth(d.getMonth()-3); return d.toISOString().split('T')[0] })
  const [dateTo, setDateTo]     = useState(new Date().toISOString().split('T')[0])

  useEffect(() => {
    async function load() {
      try {
      // Fetch settings first so the date range (and any other
      // mirrored settings) are resolved BEFORE querying points_log --
      // otherwise this would query using the hardcoded default dates
      // and only apply the real range too late to matter, which is
      // exactly what caused this page to show different totals than
      // the internal League page.
      //
      // league_date_to: read from settings, but only actually use it
      // if it's today or later. A forgotten stale PAST date (the
      // original problem here -- this page silently freezing on an
      // old one-off cutoff while the internal page moved on) still
      // falls back to live "today" automatically. But a deliberately
      // chosen FUTURE end date (e.g. extending the current league
      // period out to a set finish date) is now respected instead of
      // being unconditionally overwritten back to "today" every time
      // -- which is what broke a real admin-chosen end date before.
      const { data: settings } = await supabase.from('settings').select('key,value')
        .in('key', ['club_name','club_emoji','league_topn_individual','league_topn_house','league_date_from','league_date_to'])
      const sm = Object.fromEntries((settings || []).map(r => [r.key, r.value]))
      const resolvedFrom = sm.league_date_from || dateFrom
      const todayStr = new Date().toISOString().split('T')[0]
      const resolvedTo = (sm.league_date_to && sm.league_date_to >= todayStr) ? sm.league_date_to : todayStr
      if (sm.league_date_from) setDateFrom(sm.league_date_from)
      if (resolvedTo !== dateTo) setDateTo(resolvedTo)

      const [{ data: h }, pts, { data: studentsData }, appAth] = await Promise.all([
        supabase.from('houses').select('*'),
        // Points come from kc_public_league_points (points only, no reasons/notes);
        // falls back to the table read until that function exists
        (async () => {
          const args = { p_from: resolvedFrom, p_to: resolvedTo + 'T23:59:59' }
          const probe = await supabase.rpc('kc_public_league_points', args).range(0, 0)
          if (!probe.error) return fetchAllRows(() => supabase.rpc('kc_public_league_points', args))   // paged, like the table read
          return fetchAllRows(() => supabase.from('points_log')
            .select('points_awarded, point_scope, student_id')
            .gte('awarded_at', resolvedFrom).lte('awarded_at', resolvedTo + 'T23:59:59'))
        })(),
        // Uses a SECURITY DEFINER RPC rather than a raw table read --
        // students also holds medical/guardian data that must stay
        // locked down from anonymous public access, so this function
        // deliberately returns only name + house, nothing else.
        supabase.rpc('public_league_students'),
        supabase.rpc('public_league_app_athletes'),
      ])

      // Build student lookup map (separate query avoids unreliable nested joins)
      const studentMap = {}
      const hidL = await leagueHiddenIds()
      for (const s of dropHidden(studentsData || [], hidL)) {
        studentMap[s.id] = {
          first: s.first_name || '',
          last:  s.last_name  || '',
          house: s.house_name || '',
        }
      }

      // Aggregate individual + house totals from the SAME points_log data (matches internal League page)
      const map = {}
      const houseTotals = {}
      for (const r of (pts || [])) {
        const sid = r.student_id
        if (!sid) continue
        const info = studentMap[sid] || { first: '', last: '', house: '' }
        if (!map[sid]) {
          map[sid] = { first: info.first, last: info.last, house: info.house, total: 0 }
        }
        map[sid].total += r.points_awarded || 0

        if (info.house && (r.point_scope === 'house' || r.point_scope === 'both')) {
          houseTotals[info.house] = (houseTotals[info.house] || 0) + (r.points_awarded || 0)
        }
      }
      // Keep the FULL ranked list here -- do not slice to a top-N yet.
      // Slicing here (as this used to do) would cut the pool down to
      // (say) the club-wide top 50 BEFORE splitting by house, so any
      // student who ranks well within their own house but outside the
      // overall club-wide top 50 would vanish from their house's list
      // entirely -- which is exactly why houses were showing fewer
      // than their configured top-N. Each tab applies its own slice
      // (topN for the Individual tab, houseTopN per house below) from
      // this same full list, independently.
      // app athletes (KR / KRBA / PTs / 📱 app) are ranked in the athlete league, not here -- their points
      // still count for their house above (houseTotals uses everyone)
      const appIds = new Set((appAth?.data || []).map(x => x.student_id || x.id || x))
      const ranked = Object.entries(map).filter(([sid]) => !appIds.has(sid)).map(([, v]) => v).sort((a, b) => b.total - a.total)
      setIndividual(ranked)

      // House standings use session points (date-filtered) to match internal League page
      const housesWithSessionPoints = (h || []).map(house => ({
        ...house,
        points: houseTotals[house.name] || 0,
      })).sort((a, b) => b.points - a.points)
      setHouses(housesWithSessionPoints)

      if (sm.club_name)  setClubName(sm.club_name)
      if (sm.club_emoji) setClubEmoji(sm.club_emoji)
      // A ?limit= param (used by the in-app "Leagues" tiles, so athletes/
      // coaches browsing from inside the app see a shorter top-10 list)
      // caps whatever the normal public setting is, but never raises it --
      // a genuinely public/TV display with no ?limit= param is unaffected
      // and keeps showing the full configured amount.
      const urlLimit = parseInt(new URLSearchParams(window.location.search).get('limit'))
      const configuredIndividual = sm.league_topn_individual ? parseInt(sm.league_topn_individual) : 50
      const configuredHouse = sm.league_topn_house ? parseInt(sm.league_topn_house) : 8
      setTopN(urlLimit ? Math.min(configuredIndividual, urlLimit) : configuredIndividual)
      setHouseTopN(urlLimit ? Math.min(configuredHouse, urlLimit) : configuredHouse)
      setLoading(false)
    } catch(e) {
      console.error('LeaguePublic load error:', e)
      setLoading(false)
    }
  }
    load()
  }, [])

  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-tertiary)' }}>
      <div className="loading">Loading league…</div>
    </div>
  )

  const MEDALS = showMedals ? ['🥇','🥈','🥉','🎖️'] : ['1','2','3','4']

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-tertiary)', padding: '24px 16px' }}>
      <AppBackBar />
      <div style={{ maxWidth: tab === 'student-house' ? 960 : 560, margin: '0 auto', transition: 'max-width 0.2s' }}>
        <button onClick={() => window.history.back()} className="btn btn-sm" style={{ marginBottom: 14 }}>← Back</button>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>{clubEmoji}</div>
          <h1 style={{ fontSize: 22, fontWeight: 700 }}>{clubName}</h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>League standings</p>
          <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
            {new Date(dateFrom).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – {new Date(dateTo).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · Updated live
          </p>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 16 }}>
          {[['houses','🛡️ House league'], ['individual','👤 Individual'], ['student-house','🏠 By house']].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)} style={{
              flex: 1, padding: '10px', fontSize: 13, border: 'none', background: 'none', cursor: 'pointer',
              borderBottom: `2px solid ${tab === key ? 'var(--text)' : 'transparent'}`,
              color: tab === key ? 'var(--text)' : 'var(--text-secondary)',
              fontWeight: tab === key ? 600 : 400,
            }}>{label}</button>
          ))}
        </div>

        {/* House standings */}
        {tab === 'houses' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {houses.map((h, i) => {
              const colour = HOUSE_COLOURS[h.name] || '#888'
              return (
                <div key={h.id} className="card" style={{ borderLeft: `4px solid ${colour}`, borderRadius: '0 var(--border-radius-lg) var(--border-radius-lg) 0', display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ fontSize: 28 }}>{MEDALS[i] || `${i+1}`}</div>
                  <div style={{ flex: 1 }}>
                    {HOUSE_TEXT_LOGOS[h.name] ? (
                      <img src={HOUSE_TEXT_LOGOS[h.name]} alt={h.name} style={{ height: 34, width: 'auto', objectFit: 'contain', display: 'block' }} />
                    ) : (
                      <div style={{ fontSize: 16, fontWeight: 700, color: colour }}>{h.name}</div>
                    )}
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      W: {h.wins||0} · D: {h.draws||0} · L: {h.losses||0}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 28, fontWeight: 800, color: colour }}>{h.points || 0}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>points</div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Individual standings — names masked to First + Last initial */}
        {tab === 'individual' && (
          <div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Showing top {Math.min(topN, individual.length)} of {individual.length}</span>
            </div>
          <div className="card" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: 40 }}>#</th>
                  <th>Student</th>
                  <th>House</th>
                  <th style={{ textAlign: 'right', fontWeight: 700 }}>Points</th>
                </tr>
              </thead>
              <tbody>
                {individual.length === 0 ? (
                  <tr><td colSpan={4} style={{ textAlign: 'center', padding: 32, color: 'var(--text-tertiary)' }}>No scores yet</td></tr>
                ) : individual.slice(0, topN).map((s, i) => {
                  const colour = HOUSE_COLOURS[s.house] || '#888'
                  return (
                    <tr key={i} style={i < 3 ? { background: 'var(--bg-secondary)' } : {}}>
                      <td style={{ fontSize: 16, textAlign: 'center' }}>{MEDALS[i] || <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>{i+1}</span>}</td>
                      <td style={{ fontWeight: 500 }}>{maskName(s.first, s.last)}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: colour, display: 'inline-block' }} />
                          {s.house || '—'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, fontSize: 15, color: colour }}>{s.total}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {/* Student house view */}
        {tab === 'student-house' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
            {houses.map((h, hIdx) => {
              const colour = HOUSE_COLOURS[h.name] || '#888'
              const houseStudents = individual.filter(s => s.house === h.name)
              return (
                <div key={h.id} className="card" style={{ padding: 0, borderTop: `3px solid ${colour}` }}>
                  <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: colour, display: 'flex', alignItems: 'center', gap: 8 }}>
                      {hIdx+1}. {HOUSE_TEXT_LOGOS[h.name] ? (
                        <img src={HOUSE_TEXT_LOGOS[h.name]} alt={h.name} style={{ height: 24, width: 'auto', objectFit: 'contain', display: 'block' }} />
                      ) : h.name}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{h.points || 0} pts</span>
                  </div>
                  <table>
                    <tbody>
                      {houseStudents.length === 0 ? (
                        <tr><td colSpan={3} style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-tertiary)' }}>No students yet</td></tr>
                      ) : houseStudents.slice(0, houseTopN).map((s, i) => (
                        <tr key={i} style={i < 3 ? { background: colour + '08' } : {}}>
                          <td style={{ width: 32, textAlign: 'center', fontSize: 14 }}>{MEDALS[i] || <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{i+1}</span>}</td>
                          <td style={{ fontSize: 13, fontWeight: i < 3 ? 600 : 400 }}>{maskName(s.first, s.last)}</td>
                          <td style={{ textAlign: 'right', fontSize: 13, fontWeight: 700, color: colour, paddingRight: 12 }}>{s.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            })}
          </div>
        )}

        <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-tertiary)', marginTop: 20 }}>
          {clubName} · Powered by KR Centre app
        </p>
      </div>
    </div>
  )
}
