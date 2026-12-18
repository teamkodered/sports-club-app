// 🟢 Weekly: new videos in the club Google Drive folder that aren't linked to an athlete yet.
// Runs Monday morning (schedule in netlify.toml). Read-only in Drive; changes nothing in the app
// except remembering what it has already announced (Settings key "drive_new_videos").
// Sends one phone notification to admins: "N new Drive videos to add" -> Media › 🟢 Google Drive,
// where the athlete and type are already filled in from the folder names, ready to tick and add.
// Nothing reaches athletes until an admin adds it there. PKA Media folders are left out (as in the tab).
const { videosUnder, listAll, FOLDER } = require('./google-drive.js')

exports.handler = async () => {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  const H = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  const db = async (path, opts = {}) => {
    const r = await fetch(`${url}/rest/v1/${path}`, { ...opts, headers: { ...H, ...(opts.headers || {}) } })
    if (!r.ok) throw new Error(`${path.split('?')[0]}: ${r.status} ${await r.text()}`)
    return r.status === 204 ? null : r.json()
  }
  try {
    const folders = await listAll(`sharedWithMe and mimeType = '${FOLDER}' and trashed = false`, 'id,name')
    const vids = []
    for (const f of folders) vids.push(...(await videosUnder(f.id, `${f.name}/`)))
    const brandOf = v => (v.path.split('/')[1] || '')
    const usable = vids.filter(v => !/^pka/i.test(brandOf(v)))

    const linked = new Set()
    for (let from = 0; ; from += 1000) {
      const rows = await db(`fight_footage?select=source_ref&source=eq.gdrive`, { headers: { Range: `${from}-${from + 999}` } })
      rows.forEach(r => linked.add(r.source_ref))
      if (rows.length < 1000) break
    }
    const waiting = usable.filter(v => !linked.has(v.id))

    const prev = (await db('settings?key=eq.drive_new_videos&select=value'))?.[0]?.value || {}
    const seen = new Set(prev.announced || [])
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString()
    // first run: only videos put in Drive in the last week count as new (older ones aren't announced)
    const fresh = prev.checked_at ? waiting.filter(v => !seen.has(v.id)) : waiting.filter(v => String(v.created) > weekAgo)
    const athletes = [...new Set(fresh.map(v => v.path.split('/')[2]).filter(Boolean))]

    let sent = 0
    if (fresh.length) {
      const admins = (await db('members?role=eq.admin&select=id')) || []
      const who = athletes.slice(0, 3).join(', ') + (athletes.length > 3 ? ` + ${athletes.length - 3} more` : '')
      for (const a of admins) {
        const r = await fetch(`${url}/functions/v1/send-push`, { method: 'POST', headers: H, body: JSON.stringify({
          member_id: a.id,
          title: `🟢 ${fresh.length} new Drive video${fresh.length === 1 ? '' : 's'} to add`,
          body: `${who ? who + '. ' : ''}Open Media › Google Drive to check and add them.`,
          url: '/media',
        }) })
        sent += (await r.json().catch(() => ({}))).sent || 0
      }
    }
    const value = {
      checked_at: new Date().toISOString(), waiting: waiting.length, new_this_week: fresh.length,
      athletes, announced: [...new Set([...seen, ...waiting.map(v => v.id)])].slice(-20000),
    }
    await db('settings?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ key: 'drive_new_videos', value, updated_at: value.checked_at }) })
    console.log('drive-new-videos', JSON.stringify({ folders: folders.length, videos: vids.length, waiting: waiting.length, fresh: fresh.length, sent }))
    return { statusCode: 200, body: JSON.stringify({ waiting: waiting.length, fresh: fresh.length, sent }) }
  } catch (e) {
    console.error('drive-new-videos:', e.message)
    return { statusCode: 500, body: e.message }
  }
}
