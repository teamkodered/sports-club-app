// Google Drive (Dec 2026): read-only link to the club's Drive bouts folder, through a Google
// "service account" (klasschamp-drive@klass-champ-kr-centre.iam.gserviceaccount.com) that the
// folder is shared with as Viewer. Nothing in Drive is ever changed; nothing is copied.
//
// Netlify env: GOOGLE_SERVICE_ACCOUNT_JSON (the whole key file), plus the usual Supabase values.
//
// Actions (POST JSON, signed-in admin):
//   status            -> is the key set, which folders are shared with the robot, videos found
//   list {folder_id}  -> videos in a folder (and its subfolders), newest first
//   test_link {file_id} -> a 4-hour play link for one video (streams through /drive-stream)
// Not admin-only:
//   footage_link {footage_id} -> play link for a Fights / Study row that links to Drive. The row is
//            read with the CALLER's own session, so the database security rules decide who may watch.
const crypto = require('crypto')

const VIDEO_MIME = /^video\//
const FOLDER = 'application/vnd.google-apps.folder'

const env = () => ({
  url: process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  key: process.env.GOOGLE_SERVICE_ACCOUNT_JSON,
})
const json = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const b64url = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

function serviceAccount() {
  const raw = env().key
  if (!raw) throw Object.assign(new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not set in Netlify yet'), { code: 409 })
  try { return JSON.parse(raw) } catch { throw Object.assign(new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON -- paste the whole key file'), { code: 409 }) }
}

let cached = null
async function googleToken() {
  if (cached && cached.exp > Date.now() + 60000) return cached.token
  const sa = serviceAccount(), now = Math.floor(Date.now() / 1000)
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }))
  const sig = b64url(crypto.sign('RSA-SHA256', Buffer.from(`${head}.${claim}`), sa.private_key))
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error('Google sign-in for the robot account failed: ' + (j.error_description || j.error))
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return cached.token
}

async function drive(path, params = {}) {
  const q = new URLSearchParams({ supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', ...params })
  const r = await fetch(`https://www.googleapis.com/drive/v3/${path}?${q}`, { headers: { Authorization: `Bearer ${await googleToken()}` } })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`Drive ${path}: ${j.error?.message || r.status}`)
  return j
}

async function listAll(q, fields = 'id,name,mimeType,size,createdTime,modifiedTime,parents,thumbnailLink,videoMediaMetadata') {
  const out = []
  let pageToken
  do {
    const j = await drive('files', { q, fields: `nextPageToken,files(${fields})`, pageSize: '1000', ...(pageToken ? { pageToken } : {}) })
    out.push(...(j.files || []))
    pageToken = j.nextPageToken
  } while (pageToken && out.length < 20000)
  return out
}

// every video under a folder, walking subfolders (path kept so athletes/events can be read from names)
async function videosUnder(folderId, path = '', depth = 0, acc = []) {
  const items = await listAll(`'${folderId}' in parents and trashed = false`)
  // subfolders read side by side (keeps the whole walk well inside the function time limit)
  await Promise.all(items.filter(it => it.mimeType === FOLDER && depth < 6).map(it => videosUnder(it.id, `${path}${it.name}/`, depth + 1, acc)))
  for (const it of items) {
    if (it.mimeType === FOLDER) continue
    else if (VIDEO_MIME.test(it.mimeType)) acc.push({ id: it.id, name: it.name, path, size: Number(it.size || 0), created: it.createdTime, thumb: it.thumbnailLink || null, ms: Number(it.videoMediaMetadata?.durationMillis || 0) })
  }
  return acc
}

// short-lived signed link to the same-site streaming proxy (netlify/edge-functions/drive-stream.ts)
function playLink(fileId, hours = 4) {
  const exp = Math.floor(Date.now() / 1000) + hours * 3600
  const secret = crypto.createHash('sha256').update('drive-stream:' + serviceAccount().private_key_id).digest()
  const sig = b64url(crypto.createHmac('sha256', secret).update(`${fileId}.${exp}`).digest())
  return `${process.env.URL || 'https://klasschamp.netlify.app'}/drive-stream?f=${encodeURIComponent(fileId)}&e=${exp}&s=${sig}`
}

async function isAdmin(event) {
  const e = env()
  const authHeader = event.headers.authorization || event.headers.Authorization
  if (!authHeader) return false
  const u = await fetch(`${e.url}/auth/v1/user`, { headers: { apikey: e.anon, Authorization: authHeader } })
  if (!u.ok) return false
  const user = await u.json()
  const r = await fetch(`${e.url}/rest/v1/members?auth_id=eq.${user.id}&select=role`, { headers: { apikey: e.service, Authorization: `Bearer ${e.service}` } })
  const rows = r.ok ? await r.json() : []
  return rows.some(x => x.role === 'admin')
}

async function footageLink(event, footageId) {
  const e = env()
  const authHeader = event.headers.authorization || event.headers.Authorization
  if (!authHeader || !footageId) throw Object.assign(new Error('Not signed in'), { code: 401 })
  const r = await fetch(`${e.url}/rest/v1/fight_footage?id=eq.${encodeURIComponent(footageId)}&select=id,source,source_ref`, { headers: { apikey: e.anon, Authorization: authHeader } })
  const row = r.ok ? (await r.json())?.[0] : null
  if (!row) throw Object.assign(new Error('You can’t watch this video'), { code: 403 })
  if (row.source !== 'gdrive' || !row.source_ref) throw Object.assign(new Error('Not a Google Drive video'), { code: 400 })
  return { url: playLink(row.source_ref) }
}


// 🤖 Claude review key (Dec 2026): READ-ONLY list of Drive videos not linked to an athlete yet
// (the same "waiting" list as the weekly check), so Claude can suggest athlete/type before an admin
// adds them in Media › Google Drive. Checked against Settings "claude_review_key" ({hash, enabled}).
// Adds nothing, changes nothing. thumbs: [file ids] (max 25, waiting videos only) -> small previews.
async function reviewWaiting(event, body) {
  const e = env()
  const key = event.headers['x-review-key'] || event.headers['X-Review-Key']
  if (!key) return [401, { error: 'No review key' }]
  const H = { apikey: e.service, Authorization: `Bearer ${e.service}` }
  const get = async path => { const r = await fetch(`${e.url}/rest/v1/${path}`, { headers: H }); if (!r.ok) throw new Error(path.split('?')[0] + ': ' + r.status); return r.json() }
  const cfg = (await get('settings?key=eq.claude_review_key&select=value'))?.[0]?.value
  const hash = crypto.createHash('sha256').update(String(key)).digest('hex')
  if (!cfg?.enabled || !cfg.hash || cfg.hash !== hash) return [403, { error: 'Review key not accepted' }]
  const folders = await listAll(`sharedWithMe and mimeType = '${FOLDER}' and trashed = false`, 'id,name')
  const vids = []
  for (const f of folders) vids.push(...(await videosUnder(f.id, `${f.name}/`)))
  const usable = vids.filter(v => !/^pka/i.test(v.path.split('/')[1] || ''))
  const linked = new Set()
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${e.url}/rest/v1/fight_footage?select=source_ref&source=eq.gdrive`, { headers: { ...H, Range: `${from}-${from + 999}` } })
    const rows = await r.json(); rows.forEach(x => linked.add(x.source_ref)); if (rows.length < 1000) break
  }
  const waiting = usable.filter(v => !linked.has(v.id))
  if (Array.isArray(body.thumbs)) {
    const want = new Map(waiting.map(v => [v.id, v]))
    const out = {}
    const tok = await googleToken()
    for (const id of body.thumbs.slice(0, 25)) {
      const v = want.get(id)
      if (!v?.thumb) { out[id] = null; continue }
      const r = await fetch(v.thumb.replace(/=s\d+$/, '') + '=s480', { headers: { Authorization: `Bearer ${tok}` } })
      out[id] = r.ok ? Buffer.from(await r.arrayBuffer()).toString('base64') : null
    }
    return [200, { thumbs: out }]
  }
  return [200, { count: waiting.length, videos: waiting.map(({ thumb, ...v }) => ({ ...v, has_thumb: !!thumb })) }]
}

exports.handler = async event => {
  try {
    if (event.httpMethod !== 'POST') return json(405, { error: 'POST only' })
    const body = JSON.parse(event.body || '{}')
    if (body.action === 'review_waiting') return json(...(await reviewWaiting(event, body)))
    if (body.action === 'footage_link') return json(200, await footageLink(event, body.footage_id))
    if (!(await isAdmin(event))) return json(403, { error: 'Admins only' })
    switch (body.action) {
      case 'status': {
        const sa = serviceAccount()
        const shared = await listAll(`sharedWithMe and mimeType = '${FOLDER}' and trashed = false`, 'id,name,parents')
        return json(200, { robot: sa.client_email, folders: shared.map(f => ({ id: f.id, name: f.name })) })
      }
      case 'list': {
        if (!body.folder_id) return json(400, { error: 'folder_id needed' })
        const vids = await videosUnder(body.folder_id)
        vids.sort((a, b) => String(b.created).localeCompare(String(a.created)))
        return json(200, { count: vids.length, videos: vids.slice(0, body.limit || 5000) })
      }
      case 'test_link': {
        if (!body.file_id) return json(400, { error: 'file_id needed' })
        const meta = await drive(`files/${body.file_id}`, { fields: 'id,name,mimeType,size' })
        return json(200, { file: meta, url: playLink(body.file_id) })
      }
      default: return json(400, { error: 'Unknown action' })
    }
  } catch (e) {
    return json(e.code || 500, { error: e.message })
  }
}
module.exports.playLink = playLink

// shared with drive-new-videos (weekly check)
exports.videosUnder = videosUnder
exports.listAll = listAll
exports.FOLDER = FOLDER
