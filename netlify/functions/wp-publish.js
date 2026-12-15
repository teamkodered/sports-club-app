// 🌐 Website profiles -- step 2: publish an APPROVED athlete profile to teamkodered.com
// (WordPress "Staff members" post type, opened to the API by the "Klass Champ API" snippet).
//
// Called by the coach Dashboard card after Approve (or "Send to website").
// Safety:
//  - the caller's own Supabase session is used for every read/write, so RLS decides
//    whether this coach may publish this athlete (staff, or Head Coach of their classes)
//  - only the snapshot a coach APPROVED is published, never live profile data
//  - the page's previous text is kept (published.previous_content) the first time it is
//    overwritten, so nothing on the website is lost
//  - WP_USERNAME / WP_APP_PASSWORD live only in Netlify (klasschamp Editor user)
//  - TRIAL: only the slugs below are sent until WP_PUBLISH_ALL=true is set in Netlify

const WP = 'https://www.teamkodered.com/wp-json/wp/v2'
const TRIAL_SLUGS = ['kynsley-roberts-downing']

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const lines = s => String(s || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean)
const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const linkify = l => /^https?:\/\//i.test(l) ? `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(l.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))}</a>`
  : /^www\./i.test(l) ? `<a href="https://${esc(l)}" target="_blank" rel="noopener">${esc(l)}</a>` : esc(l)

function roleFor(snap, existingRole) {
  // keep a coach's own wording (e.g. "Kickboxing Coach & Boxing Club Chair")
  if (existingRole && /coach|chair|secretary|officer/i.test(existingRole)) return existingRole
  // pages is "Boxing", "Kickboxing" or "Boxing + Kickboxing"
  const kb = /Kickboxing/.test(snap.pages || ''), bx = /(^|\+ )Boxing/.test(snap.pages || '')
  if (kb && bx) return 'Kickboxer & Boxer'
  return kb ? 'Kickboxer' : bx ? 'Boxer' : (existingRole || 'Athlete')
}

function buildContent(snap, role) {
  const field = (label, html) => html ? `<h4><strong>${label}</strong></h4>\n${html}\n<hr />\n` : ''
  const p = v => v ? `<p>${esc(v)}</p>` : ''
  const ul = arr => arr.length ? `<ul>\n${arr.map(x => `<li>${x}</li>`).join('\n')}\n</ul>` : ''
  const house = snap.house ? (/house$/i.test(snap.house) ? snap.house : `${snap.house} House`) : ''
  const age = [snap.age_kickboxing && (snap.age_boxing ? `Kickboxing: ${snap.age_kickboxing}` : snap.age_kickboxing),
    snap.age_boxing && (snap.age_kickboxing ? `Boxing: ${snap.age_boxing}` : snap.age_boxing)].filter(Boolean)
  const name = snap.name || ''
  let html = `<h2>${esc(String(role).toUpperCase())}</h2>\n<h4>Name</h4>\n<p>${esc(name)}</p>\n<hr />\n`
  html += field('House', p(house))
  html += field('Age Division', age.length > 1 ? `<p>${age.map(esc).join('<br />')}</p>` : p(age[0]))
  html += field('Weight Division', p(snap.weight_division))
  html += field('Kode Red Debut', p(snap.debut))
  html += field('Fight Record', p(snap.record))
  html += field('Top Achievements', ul(lines(snap.top_achievements).map(esc)))
  html += field('Favourite Technique', p(snap.favourite_technique))
  html += field('Training Music', p(snap.training_music))
  html += field('Social Media', ul(lines(snap.social_media).map(linkify)))
  html = html.replace(/<hr \/>\n$/, '')
  const results = lines(snap.results)
  if (results.length) html += `\n<p>&nbsp;</p>\n<h2>RESULTS</h2>\n${ul(results.map(esc))}\n`
  const sponsors = lines(snap.sponsors)
  if (sponsors.length) html += `\n<p>&nbsp;</p>\n<h2>SPONSORS</h2>\n${ul(sponsors.map(linkify))}\n`
  const subj = s => encodeURIComponent(`I would like to sponsor ${s}`)
  html += `\n<p>&nbsp;</p>\n<h2>SPONSOR ME</h2>\n<p>If you would like to sponsor this team member, please click <a href="mailto:teamkodered@gmail.com?subject=${subj(name)}"><strong>here</strong></a> to email us accordingly.</p>\n<p>If you would like to sponsor the team as a whole, please click <a href="mailto:teamkodered@gmail.com?subject=${subj('Team Kode Red')}"><strong>here</strong></a> to email us accordingly.</p>\n`
  return html
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' })
  const { studentId } = JSON.parse(event.body || '{}')
  const authHeader = event.headers.authorization || event.headers.Authorization
  if (!studentId) return json(400, { error: 'studentId required' })
  if (!authHeader) return json(401, { error: 'Missing session' })

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY
  const wpUser = process.env.WP_USERNAME, wpPass = process.env.WP_APP_PASSWORD
  if (!wpUser || !wpPass) return json(500, { error: 'Website connection not set up (WP_USERNAME / WP_APP_PASSWORD missing in Netlify).' })

  // everything in Supabase is done as the coach who pressed the button (RLS applies)
  const sb = { apikey: anonKey, Authorization: authHeader, 'Content-Type': 'application/json' }
  const rowUrl = `${supabaseUrl}/rest/v1/website_profile_reviews?student_id=eq.${encodeURIComponent(studentId)}`
  const saveRow = patch => fetch(rowUrl, { method: 'PATCH', headers: { ...sb, Prefer: 'return=representation' }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) })

  const rowRes = await fetch(`${rowUrl}&select=*`, { headers: sb })
  if (!rowRes.ok) return json(401, { error: 'Could not check your access — try signing in again.' })
  const row = (await rowRes.json())?.[0]
  if (!row) return json(403, { error: "You don't have access to this athlete, or they haven't been approved yet." })
  const snap = row.approved
  if (!snap?.name) return json(400, { error: 'Nothing approved to publish yet.' })

  const slug = slugify(snap.name)
  if (process.env.WP_PUBLISH_ALL !== 'true' && !TRIAL_SLUGS.includes(slug) && !row.published?.wp_id) {
    return json(200, { skipped: 'trial', message: 'Trial: only the trial athlete is sent to the website for now.' })
  }

  const wpAuth = { Authorization: 'Basic ' + Buffer.from(`${wpUser}:${wpPass}`).toString('base64') }
  const wp = async (path, opts = {}) => {
    const r = await fetch(`${WP}${path}`, { ...opts, headers: { ...wpAuth, ...(opts.headers || {}) } })
    const t = await r.text(); let b; try { b = JSON.parse(t) } catch { b = t }
    if (!r.ok) throw new Error(`Website said ${r.status}: ${(b && b.message) || String(t).slice(0, 200)}`)
    return b
  }

  try {
    // 1. find the athlete's existing page (by id from a previous publish, else by name)
    let post = null
    if (row.published?.wp_id) post = await wp(`/members/${row.published.wp_id}?context=edit`).catch(() => null)
    if (!post) post = (await wp(`/members?slug=${slug}&status=publish,draft,private&context=edit`))?.[0] || null
    if (!post) {
      const found = await wp(`/members?search=${encodeURIComponent(snap.name)}&status=publish,draft,private&context=edit&per_page=20`)
      post = (found || []).find(p => slugify(p.title?.raw || p.title?.rendered) === slug) || null
    }

    // 2. Boxing / Kickboxing types
    const terms = await wp('/membertype?per_page=100&_fields=id,name')
    const termId = n => (terms || []).find(t => String(t.name).toLowerCase() === n)?.id
    const typeIds = [/Kickboxing/.test(snap.pages || '') && termId('kickboxing'), /(^|\+ )Boxing/.test(snap.pages || '') && termId('boxing')].filter(Boolean)

    // 3. photo: upload only when it changed since the last publish
    let mediaId = row.published?.media_id || null
    const photoChanged = snap.photo && snap.photo !== row.published?.photo_src
    if (photoChanged) {
      const img = await fetch(snap.photo)
      if (!img.ok) throw new Error(`Couldn't download the photo (${img.status})`)
      const type = img.headers.get('content-type') || 'image/jpeg'
      const ext = (type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').split(';')[0]
      const media = await wp('/media', { method: 'POST', headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${slug}-klasschamp.${ext}"` }, body: Buffer.from(await img.arrayBuffer()) })
      mediaId = media.id
      await wp(`/media/${mediaId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alt_text: snap.name, title: snap.name }) }).catch(() => {})
    }

    // 4. create or update the page
    const role = roleFor(snap, post?.meta?.member_role)
    const body = {
      title: snap.name,
      content: buildContent(snap, role),
      meta: { member_role: role, ...(photoChanged && mediaId ? { portrait: String(mediaId) } : {}) },
      ...(typeIds.length ? { membertype: typeIds } : {}),
      ...(photoChanged && mediaId ? { featured_media: mediaId } : {}),
    }
    const saved = post
      ? await wp(`/members/${post.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      : await wp('/members', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, status: 'publish', slug }) })

    // 5. remember what's live (and keep the page's original text, once)
    const published = {
      ...snap,
      wp_id: saved.id, link: saved.link, media_id: mediaId, photo_src: snap.photo || row.published?.photo_src || null,
      previous_content: row.published?.previous_content ?? (post ? (post.content?.raw ?? post.content?.rendered ?? '') : null),
      created: !post || !!row.published?.created,
    }
    const upd = await saveRow({ published, published_at: new Date().toISOString(), publish_error: null })
    if (!upd.ok) return json(200, { ok: true, link: saved.link, warning: 'Published, but Klass Champ could not record it.' })
    return json(200, { ok: true, link: saved.link, created: !post })
  } catch (e) {
    await saveRow({ publish_error: String(e.message || e).slice(0, 300) }).catch(() => {})
    return json(502, { error: String(e.message || e) })
  }
}

// exported for a quick local check
exports._buildContent = buildContent
exports._roleFor = roleFor
