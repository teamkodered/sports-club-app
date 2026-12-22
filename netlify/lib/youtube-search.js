// YouTube search for an athlete's division / opponents (Dec 2026). Coaches only.
// Netlify env: YOUTUBE_API_KEY (Google Cloud project "Klass Champ - KR Centre" > YouTube Data API v3 key).
// POST { queries: ['Women 70kg boxing', 'Lekeisha Pergoliti boxing', …], max } -> videos from all the
// searches, duplicates removed, newest first.
const json = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

async function signedInStaff(event) {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL, anon = process.env.VITE_SUPABASE_ANON_KEY, svc = process.env.SUPABASE_SERVICE_ROLE_KEY
  const auth = event.headers.authorization || event.headers.Authorization
  if (!auth) return false
  const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: auth } })
  if (!u.ok) return false
  const user = await u.json()
  const r = await fetch(`${url}/rest/v1/members?auth_id=eq.${user.id}&select=role`, { headers: { apikey: svc, Authorization: `Bearer ${svc}` } })
  const rows = r.ok ? await r.json() : []
  return rows.some(x => ['admin', 'head_coach', 'captain', 'leader', 'coach'].includes(x.role))
}

exports.handler = async event => {
  try {
    if (event.httpMethod !== 'POST') return json(405, { error: 'POST only' })
    const key = process.env.YOUTUBE_API_KEY
    if (!key) return json(409, { error: 'YouTube search is not set up yet (YOUTUBE_API_KEY missing in Netlify)' })
    if (!(await signedInStaff(event))) return json(403, { error: 'Coaches only' })
    const { queries = [], max = 15 } = JSON.parse(event.body || '{}')
    const qs = [...new Set(queries.map(q => String(q || '').trim()).filter(Boolean))].slice(0, 8)
    const seen = new Map()
    await Promise.all(qs.map(async q => {
      const p = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: String(Math.min(25, max)), q, key, order: 'relevance', safeSearch: 'none' })
      const r = await fetch(`https://www.googleapis.com/youtube/v3/search?${p}`)
      const j = await r.json()
      if (!r.ok) throw new Error(j.error?.message || `YouTube ${r.status}`)
      for (const it of j.items || []) {
        const id = it.id?.videoId
        if (!id) continue
        const prev = seen.get(id)
        if (prev) { prev.matched.push(q); continue }
        seen.set(id, { id, title: it.snippet.title, channel: it.snippet.channelTitle, published: it.snippet.publishedAt, thumb: it.snippet.thumbnails?.medium?.url || it.snippet.thumbnails?.default?.url, matched: [q] })
      }
    }))
    const videos = [...seen.values()].sort((a, b) => String(b.published).localeCompare(String(a.published)))
    return json(200, { videos })
  } catch (e) {
    return json(500, { error: e.message })
  }
}
