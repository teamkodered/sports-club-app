// 📚 Media library -- the app's only link to Dropbox. READ-ONLY: it lists, indexes and
// fetches previews; it never changes, moves or deletes anything in Dropbox.
// Admins only (checked on every call). The Dropbox refresh token lives in public.dropbox_auth,
// which only this server code can read (RLS on, no policies).
//
// POST { action } with the admin's session:
//   status            -> { connected, account }
//   connect           -> { url }  (open it, approve, Dropbox sends you back via dropbox-callback)
//   disconnect
//   folders  {path}   -> subfolders, for choosing what to include
//   sync              -> indexes included folders for ~8 seconds; { more } says call again
//   thumbs   {paths}  -> small previews (up to 25), as data URLs
//   image    {path}   -> large version (2048px) for the graphic maker, as a data URL
//   link     {path}   -> 4-hour link to play / download the original (videos)
//   footage_link {footage_id} -> 4-hour link to play a 🥊 Fights video that is a link to Dropbox.
//            NOT admin-only: anyone the fight_footage security rules let see that row
//            (e.g. the athlete in the bout) gets the link; everyone else gets 403.
//   my_photo_thumbs {ids} / my_photo {id} -> 📸 pictures shared with the signed-in athlete. NOT admin-only:
//            kc_my_photos (run as the CALLER) decides which ids they may see; anything else gets 403.
const API = 'https://api.dropboxapi.com/2'
const CONTENT = 'https://content.dropboxapi.com/2'
const PHOTO = /\.(jpe?g|png|heic|heif|webp|gif|tiff?)$/i
const VIDEO = /\.(mp4|mov|m4v|avi|mkv|3gp|wmv)$/i

const env = () => ({
  url: process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  key: process.env.DROPBOX_APP_KEY,
  secret: process.env.DROPBOX_APP_SECRET,
  site: process.env.URL || 'https://klasschamp.netlify.app',
})
const redirectUri = () => `${env().site}/.netlify/functions/dropbox-callback`

async function db(path, opts = {}) {
  const e = env()
  const r = await fetch(`${e.url}/rest/v1/${path}`, { ...opts, headers: { apikey: e.service, Authorization: `Bearer ${e.service}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } })
  if (!r.ok) throw new Error(`database ${path.split('?')[0]}: ${r.status} ${await r.text()}`)
  return r.status === 204 || r.headers.get('content-length') === '0' ? null : r.json().catch(() => null)
}
const getAuth = async () => (await db('dropbox_auth?id=eq.1&select=*'))?.[0] || null
const saveAuth = patch => db('dropbox_auth?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ id: 1, ...patch }) })

// header values must be plain ASCII -- escape anything else (accents etc. in folder names)
const asciiJson = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))

async function client() {
  const e = env(), auth = await getAuth()
  if (!auth?.refresh_token) throw Object.assign(new Error('Dropbox is not connected'), { code: 409 })
  const t = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: auth.refresh_token, client_id: e.key, client_secret: e.secret }),
  })
  const tj = await t.json()
  if (!t.ok) throw new Error('Dropbox sign-in expired -- press Connect Dropbox again (' + (tj.error_description || tj.error) + ')')
  const base = { Authorization: `Bearer ${tj.access_token}`, ...(auth.root_namespace_id ? { 'Dropbox-API-Path-Root': asciiJson({ '.tag': 'root', root: auth.root_namespace_id }) } : {}) }
  return {
    async rpc(endpoint, body) {
      const r = await fetch(`${API}/${endpoint}`, { method: 'POST', headers: { ...base, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(`Dropbox ${endpoint}: ${j.error_summary || r.status}`)
      return j
    },
    async contentJson(endpoint, body) {
      const r = await fetch(`${CONTENT}/${endpoint}`, { method: 'POST', headers: { ...base, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(`Dropbox ${endpoint}: ${j.error_summary || r.status}`)
      return j
    },
    async download(endpoint, arg) {
      const r = await fetch(`${CONTENT}/${endpoint}`, { method: 'POST', headers: { ...base, 'Dropbox-API-Arg': asciiJson(arg) } })
      if (!r.ok) throw new Error(`Dropbox ${endpoint}: ${r.status} ${(await r.text()).slice(0, 200)}`)
      return Buffer.from(await r.arrayBuffer())
    },
  }
}

function takenAt(f) {
  const t = f.media_info?.metadata?.time_taken
  if (t) return t
  // phone names like 20261218_201227 or "2026-12-18 20.12.27" carry the time too (used to match the class)
  const m = f.name.match(/(20\d{2}|19\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[ _\-T.]+([01]\d|2[0-3])[.\-:]?([0-5]\d)[.\-:]?([0-5]\d))?/)
  if (m) return m[4] ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : `${m[1]}-${m[2]}-${m[3]}T12:00:00Z`
  return f.client_modified || null
}

// 🤖 Claude review key (Dec 2026): read-only small previews for Claude's sorting reviews.
// The key is checked against a scrambled copy in Settings "claude_review_key" ({ hash, enabled }).
// It can ONLY return small previews of files inside included folders -- no full files, no listing
// outside the Library, no moves, no changes. Switch it off: set enabled to false in Settings.
async function reviewThumbs(event, body) {
  const key = event.headers['x-review-key'] || event.headers['X-Review-Key']
  if (!key) return [401, { error: 'No review key' }]
  const rows = await db('settings?key=eq.claude_review_key&select=value')
  const cfg = rows?.[0]?.value
  const hash = require('crypto').createHash('sha256').update(String(key)).digest('hex')
  if (!cfg?.enabled || !cfg.hash || cfg.hash !== hash) return [403, { error: 'Review key not accepted' }]
  const inc = ((await db('media_folders?included=eq.true&select=path')) || []).map(f => f.path.toLowerCase() + '/')
  const out = ((await db('media_folders?included=eq.false&select=path')) || []).map(f => f.path.toLowerCase() + '/')
  const ok = p => { const l = String(p).toLowerCase(); return inc.some(x => l.startsWith(x)) && !out.some(x => l.startsWith(x)) }
  const paths = (body.paths || []).filter(ok).slice(0, 25)
  if (!paths.length) return [200, { thumbs: {} }]
  const dbx = await client()
  const size = ['w256h256', 'w480h320', 'w640h480'].includes(body.size) ? body.size : 'w480h320'
  const r = await dbx.contentJson('files/get_thumbnail_batch', { entries: paths.map(p => ({ path: p, format: 'jpeg', size, mode: 'fitone_bestfit' })) })
  const thumbs = {}
  r.entries.forEach((en, i) => { if (en['.tag'] === 'success') thumbs[paths[i]] = en.thumbnail })
  return [200, { thumbs }]
}

// Index included folders until the time budget runs out. Safe to call over and over:
// the first pass walks everything, later calls only pick up what changed in Dropbox.
async function runSync(budgetMs = 8000) {
  const started = Date.now()
  const dbx = await client()
  const folders = (await db('media_folders?included=eq.true&select=*&order=done.asc,last_synced.asc.nullsfirst')) || []
  // subfolders marked "Leave out" inside an included folder are never indexed
  const leftOut = ((await db('media_folders?included=eq.false&select=path')) || []).map(f => f.path.toLowerCase() + '/')
  const isLeftOut = p => leftOut.some(x => (String(p).toLowerCase() + '/').startsWith(x))
  let added = 0, more = false
  for (const folder of folders) {
    if (Date.now() - started > budgetMs) { more = true; break }
    let cursor = folder.cursor, hasMore = true, count = 0, finished = folder.done
    while (hasMore && Date.now() - started < budgetMs) {
      const fresh = () => dbx.rpc('files/list_folder', { path: folder.path, recursive: true, include_media_info: true, limit: 2000 })
        .catch(() => dbx.rpc('files/list_folder', { path: folder.path, recursive: true, limit: 2000 }))   // in case Dropbox drops the old media-info option
      let page
      if (cursor) {
        try { page = await dbx.rpc('files/list_folder/continue', { cursor }) }
        catch (e) {
          // a saved bookmark stops working after Dropbox is reconnected (new sign-in) or when Dropbox resets it:
          // walk the folder again from the top. Files are matched by their Dropbox id, so nothing is added twice.
          if (!/: (400|409)|reset|invalid/i.test(e.message)) throw e
          console.log('dropbox-api: bookmark for', folder.path, 'no longer valid -- re-walking the folder')
          cursor = null; folder.file_count = 0
          page = await fresh()
        }
      } else page = await fresh()
      const rows = [], gone = []
      for (const en of page.entries) {
        if (en['.tag'] === 'deleted') { gone.push(en.path_lower); continue }
        if (en['.tag'] !== 'file') continue
        if (isLeftOut(en.path_display)) continue
        const kind = PHOTO.test(en.name) ? 'photo' : VIDEO.test(en.name) ? 'video' : null
        if (!kind) continue
        rows.push({ dropbox_id: en.id, path: en.path_display, name: en.name, folder_path: folder.path, kind, taken_at: takenAt(en), size: en.size || null, content_hash: en.content_hash || null, missing: false })
      }
      for (let i = 0; i < rows.length; i += 500) {
        await db('media_items?on_conflict=dropbox_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 500)) })
      }
      for (const p of gone.slice(0, 200)) {
        await db(`media_items?path=ilike.${encodeURIComponent(p.replace(/[*%]/g, ''))}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ missing: true }) })
      }
      count += rows.length; added += rows.length
      cursor = page.cursor; hasMore = page.has_more
      if (!hasMore) finished = true
      // save progress after every page, so a timeout never loses work
      await db(`media_folders?id=eq.${folder.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ cursor, done: finished, file_count: (folder.file_count || 0) + count, last_synced: new Date().toISOString() }) })
    }
    if (hasMore) more = true
  }
  // all caught up: work out the duplicate sets (identical fingerprints). Nothing in Dropbox changes.
  let duplicates = null
  if (!more) {
    try { duplicates = await db('rpc/kc_media_mark_duplicates', { method: 'POST', body: '{}' }) } catch (e) { console.error('duplicates:', e.message) }
    try { await db('rpc/kc_media_auto_sort', { method: 'POST', body: '{}' }) } catch (e) { console.error('auto sort:', e.message) }   // club / type / event from folder names
  }
  return { added, more, duplicates }
}

async function isAdmin(event) {
  const e = env()
  const authHeader = event.headers.authorization || event.headers.Authorization
  if (!authHeader) return false
  const u = await fetch(`${e.url}/auth/v1/user`, { headers: { apikey: e.anon, Authorization: authHeader } })
  if (!u.ok) return false
  const user = await u.json()
  const rows = await db(`members?auth_id=eq.${user.id}&select=role`)
  return rows?.some(r => r.role === 'admin')
}
// 🥊 a Fights video stored as a link to Dropbox: the row is read with the CALLER's own
// session, so the database security rules decide who may watch it (staff, or the athlete in it)
async function footageLink(event, footageId) {
  const e = env()
  const authHeader = event.headers.authorization || event.headers.Authorization
  if (!authHeader || !footageId) throw Object.assign(new Error('Not signed in'), { code: 401 })
  const r = await fetch(`${e.url}/rest/v1/fight_footage?id=eq.${encodeURIComponent(footageId)}&select=id,source,source_ref`, { headers: { apikey: e.anon, Authorization: authHeader } })
  const row = r.ok ? (await r.json())?.[0] : null
  if (!row) throw Object.assign(new Error('You can’t watch this video'), { code: 403 })
  if (row.source !== 'dropbox' || !row.source_ref) throw Object.assign(new Error('Not a Dropbox video'), { code: 400 })
  const dbx = await client()
  const t = await dbx.rpc('files/get_temporary_link', { path: row.source_ref })
  return { url: t.link }
}
// 📸 My photos: ask the database, with the CALLER's own session, which photos they may see
async function myPhotos(event, body) {
  const e = env()
  const authHeader = event.headers.authorization || event.headers.Authorization
  if (!authHeader) throw Object.assign(new Error('Not signed in'), { code: 401 })
  const one = body.action === 'my_photo'
  const ids = (one ? [body.id] : Array.isArray(body.ids) ? body.ids : []).filter(x => /^[0-9a-f-]{36}$/i.test(x || '')).slice(0, 25)
  const r = await fetch(`${e.url}/rest/v1/rpc/kc_my_photos`, { method: 'POST', headers: { apikey: e.anon, Authorization: authHeader, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_student: body.student_id || null }) })
  const mine = new Set((r.ok ? await r.json() : []).map(x => x.id))
  const allowed = ids.filter(id => mine.has(id))
  if (!allowed.length) throw Object.assign(new Error('You can’t see this photo'), { code: 403 })
  const rows = await db(`media_items?id=in.(${allowed.join(',')})&select=id,path`)
  const dbx = await client()
  if (one) {
    const buf = await dbx.download('files/get_thumbnail_v2', { resource: { '.tag': 'path', path: rows[0].path }, format: 'jpeg', size: 'w2048h1536', mode: 'fitone_bestfit' })
    return { dataUrl: 'data:image/jpeg;base64,' + buf.toString('base64') }
  }
  const t = await dbx.contentJson('files/get_thumbnail_batch', { entries: rows.map(x => ({ path: x.path, format: 'jpeg', size: 'w256h256', mode: 'fitone_bestfit' })) })
  const thumbs = {}
  t.entries.forEach((en, i) => { if (en['.tag'] === 'success') thumbs[rows[i].id] = 'data:image/jpeg;base64,' + en.thumbnail })
  return { thumbs }
}
const json = (status, body) => ({ statusCode: status, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' })
  const e = env()
  if (!e.key || !e.secret) return json(500, { error: 'DROPBOX_APP_KEY / DROPBOX_APP_SECRET are not set in Netlify yet' })
  try {
    const body = JSON.parse(event.body || '{}')
    if (body.action === 'footage_link') return json(200, await footageLink(event, body.footage_id))
    if (body.action === 'my_photo' || body.action === 'my_photo_thumbs') return json(200, await myPhotos(event, body))
    if (body.action === 'review_thumbs') return json(...(await reviewThumbs(event, body)))
    if (!(await isAdmin(event))) return json(403, { error: 'Admins only' })
    switch (body.action) {
      case 'status': {
        const a = await getAuth()
        return json(200, { connected: !!a?.refresh_token, account: a?.account_name || null })
      }
      case 'connect': {
        const state = require('crypto').randomBytes(16).toString('hex')
        await saveAuth({ pending_state: state })
        const q = new URLSearchParams({ client_id: e.key, response_type: 'code', token_access_type: 'offline', redirect_uri: redirectUri(), state })
        return json(200, { url: `https://www.dropbox.com/oauth2/authorize?${q}` })
      }
      case 'disconnect':
        await saveAuth({ refresh_token: null, account_name: null, root_namespace_id: null, connected_at: null })
        return json(200, { ok: true })
      case 'folders': {
        const dbx = await client()
        let page = await dbx.rpc('files/list_folder', { path: body.path || '', limit: 2000 })
        const out = [...page.entries]
        for (let i = 0; page.has_more && i < 5; i++) { page = await dbx.rpc('files/list_folder/continue', { cursor: page.cursor }); out.push(...page.entries) }
        return json(200, { folders: out.filter(x => x['.tag'] === 'folder').map(x => ({ name: x.name, path: x.path_display })).sort((a, b) => a.name.localeCompare(b.name)) })
      }
      case 'sync':
        return json(200, await runSync(8000))
      case 'thumbs': {
        const paths = (body.paths || []).slice(0, 25)
        if (!paths.length) return json(200, { thumbs: {} })
        const dbx = await client()
        const size = ['w256h256', 'w480h320', 'w640h480'].includes(body.size) ? body.size : 'w256h256'
        const r = await dbx.contentJson('files/get_thumbnail_batch', { entries: paths.map(p => ({ path: p, format: 'jpeg', size, mode: 'fitone_bestfit' })) })
        const thumbs = {}
        r.entries.forEach((en, i) => { if (en['.tag'] === 'success') thumbs[paths[i]] = 'data:image/jpeg;base64,' + en.thumbnail })
        return json(200, { thumbs })
      }
      case 'image': {
        const dbx = await client()
        const buf = await dbx.download('files/get_thumbnail_v2', { resource: { '.tag': 'path', path: body.path }, format: 'jpeg', size: 'w2048h1536', mode: 'fitone_bestfit' })
        return json(200, { dataUrl: 'data:image/jpeg;base64,' + buf.toString('base64') })
      }
      case 'link': {
        const dbx = await client()
        const r = await dbx.rpc('files/get_temporary_link', { path: body.path })
        return json(200, { url: r.link })
      }
      // 📥 To sort (Dec 2026): move one file to its sorted folder. Needs the Dropbox app's
      // files.content.write permission and an editable share; otherwise Dropbox refuses and we say why.
      // Never deletes or overwrites: a clash gets "(1)" added by Dropbox.
      case 'move': {
        const from = String(body.from || ''), to = String(body.to || '')
        if (!from || !to || !to.startsWith('/')) return json(400, { error: 'from and to paths needed' })
        // safety: the app only ever moves files that are already inside Club Media, to somewhere else inside Club Media
        const rs = await db('settings?key=eq.club_media_root&select=value')
        const root = (rs?.[0]?.value?.path || '/KR Centre/Club Media').toLowerCase() + '/'
        if (!from.toLowerCase().startsWith(root) || !to.toLowerCase().startsWith(root)) return json(403, { error: 'Only files inside Club Media can be moved, and only to somewhere inside Club Media.' })
        const dbx = await client()
        try {
          const r = await dbx.rpc('files/move_v2', { from_path: from, to_path: to, autorename: true, allow_ownership_transfer: false })
          return json(200, { path: r.metadata.path_display, id: r.metadata.id })
        } catch (e) {
          const m = String(e.message || '')
          if (/missing_scope|files\.content\.write|insufficient|no_write_permission|access/i.test(m))
            return json(403, { error: 'read_only', detail: 'Dropbox is read-only for the app: tick files.content.write in the Dropbox App Console, give KR Centre "Can edit" on Club Media, then Disconnect and Connect Dropbox again.' })
          throw e
        }
      }
      default:
        return json(400, { error: 'Unknown action' })
    }
  } catch (err) {
    console.error('dropbox-api:', err.message)
    return json(err.code || 500, { error: err.message })
  }
}

exports.runSync = runSync
exports.saveAuth = saveAuth
exports.getAuth = getAuth
exports.redirectUri = redirectUri
exports.env = env
