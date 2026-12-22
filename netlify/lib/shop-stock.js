// 🌐 krsportz.co.uk stock: Cimac's stock list (sent most working days by Sales@cimac.net, to krsportzshop@gmail.com) -> supplier_stock -> website.
// Used two ways:
//   • shop-stock-sync.js runs syncJob() every hour (schedule in netlify.toml)
//   • the krsportz.co.uk card in CRM -> Shop -> Stock calls this function (admins only)
// PREVIEW is the default: the list is loaded, but the website is only changed once an admin switches it to live,
// or presses "Update" on one product. The mailbox is only ever read (opened read-only, nothing marked or moved).
// The mailbox password and website key are in shop_auth (server only, no browser access), entered on the card.
// Not Netlify variables on purpose: Netlify caps all of them together at 4KB and the app is close to it.
// (optional: SHOP_STOCK_SENDER = who the list comes from, default "cimac"; WC_SITE)
const { ImapFlow } = require('imapflow')

const SHOP_EMAIL = 'krsportzshop@gmail.com'
const SITE = () => (process.env.WC_SITE || 'https://krsportz.co.uk').replace(/\/$/, '')
const KEY = 'web_shop_sync'
const DEFAULT_MARGIN = 3
const LOOK_BACK_DAYS = 21
const STALE_DAYS = 5   // Cimac sends one most working days
const MAX_FILE = 5 * 1024 * 1024

// ── the list: in stock (1/0), description, code, quantity ──
function splitCsv(line) {
  const out = []; let cur = '', q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c }
    else if (c === '"') q = true
    else if (c === ',') { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out.map(s => s.trim())
}
function parseList(text) {
  const byCode = new Map()
  for (const line of String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const [flag, desc, code, qty] = splitCsv(line)
    if (!/^[01]$/.test(flag || '') || !code || !/^-?\d+(\.\d+)?$/.test(qty || '')) continue
    byCode.set(code, { code, in_stock: flag === '1', description: desc.replace(/\*/g, '').replace(/\s+/g, ' ').trim(), qty: Math.max(0, Math.round(parseFloat(qty))) })
  }
  return [...byCode.values()]
}

// what the website should hold for one size: null = leave alone
function targetQty(link, stock, margin) {
  if (link.rule === 'leave') return null
  if (link.rule === 'out') return 0
  if (!link.supplier_code) return null
  const s = stock[link.supplier_code]
  if (!s || !s.in_stock) return 0
  return Math.max(0, s.qty - margin)
}

function database() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  const H = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  const db = async (path, opts = {}) => {
    const r = await fetch(`${url}/rest/v1/${path}`, { ...opts, headers: { ...H, ...(opts.headers || {}) } })
    const t = await r.text()
    if (!r.ok) throw new Error(`${path.split('?')[0]}: ${r.status} ${t.slice(0, 200)}`)
    return t ? JSON.parse(t) : null
  }
  const getState = async () => (await db(`settings?key=eq.${KEY}&select=value`))?.[0]?.value || {}
  const setState = async patch => {
    const value = { ...(await getState()), ...patch }
    await db('settings?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ key: KEY, value, updated_at: new Date().toISOString() }) })
    return value
  }
  const notify = async (title, body) => {
    const admins = (await db('members?role=eq.admin&select=id')) || []
    await Promise.all(admins.map(a => fetch(`${url}/functions/v1/send-push`, { method: 'POST', headers: H, body: JSON.stringify({ member_id: a.id, title, body, url: '/crm' }) }).catch(() => {})))
  }
  return { db, getState, setState, notify }
}

async function getAuth({ db }) {
  return (await db('shop_auth?id=eq.1&select=email_password,wc_key,wc_secret'))?.[0] || {}
}

async function saveList({ db }, rows) {
  // a cut-off or wrong file must never empty the shop
  const have = (await db('supplier_stock?select=code&in_stock=eq.true&limit=1000')) || []
  if (rows.length < 100 || rows.length < have.length * 0.6) throw new Error(`The list only has ${rows.length} lines, which looks incomplete, so it wasn't used.`)
  const now = new Date().toISOString()
  for (let i = 0; i < rows.length; i += 500) {
    await db('supplier_stock?on_conflict=code', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(rows.slice(i, i + 500).map(r => ({ ...r, updated_at: now }))) })
  }
  // anything Cimac has dropped from the list counts as out (it used to keep its old number)
  await db(`supplier_stock?updated_at=lt.${encodeURIComponent(now)}`, { method: 'PATCH', body: JSON.stringify({ in_stock: false, qty: 0 }) })
}

// ── the shop mailbox (read-only) ──
function csvParts(node, out = []) {
  if (!node) return out
  const name = node.dispositionParameters?.filename || node.parameters?.name || ''
  if (/\.csv$/i.test(name) || node.type === 'text/csv') out.push({ part: node.part || '1', name: name || 'stock list.csv', size: node.size || 0 })
  for (const c of node.childNodes || []) csvParts(c, out)
  return out
}
const mailbox = pass => new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: SHOP_EMAIL, pass }, logger: false })
async function newestList(lastId, pass) {
  if (!pass) throw new Error('The shop mailbox is not connected yet.')
  const sender = (process.env.SHOP_STOCK_SENDER || 'cimac').toLowerCase()
  const client = mailbox(pass)
  await client.connect()
  try {
    const lock = await client.getMailboxLock('INBOX', { readOnly: true })
    try {
      const uids = (await client.search({ since: new Date(Date.now() - LOOK_BACK_DAYS * 864e5), from: sender }, { uid: true })) || []
      const msgs = []
      if (uids.length) for await (const m of client.fetch(uids, { envelope: true, bodyStructure: true, internalDate: true }, { uid: true })) msgs.push(m)
      msgs.sort((a, b) => new Date(b.internalDate) - new Date(a.internalDate))
      let without = 0
      for (const m of msgs) {
        // match the address itself, not just a display name
        if (!(m.envelope?.from?.[0]?.address || '').toLowerCase().includes(sender)) continue
        const files = csvParts(m.bodyStructure).filter(f => f.size <= MAX_FILE)
        if (!files.length) { without++; continue }
        const id = m.envelope?.messageId || `uid-${m.uid}`
        if (id === lastId) return { same: true }
        for (const f of files) {
          const { content } = await client.download(m.uid, f.part, { uid: true })
          const chunks = []
          for await (const c of content) chunks.push(c)
          const rows = parseList(Buffer.concat(chunks).toString('utf8'))
          if (rows.length) return { id, file: f.name, emailed_at: new Date(m.internalDate).toISOString(), rows }
        }
        without++
      }
      return { none: true, without }
    } finally { lock.release() }
  } finally { try { await client.logout() } catch { /* ignore */ } }
}

// ── the website (WooCommerce) ──
async function woo({ wc_key: k, wc_secret: s }, path, opts = {}) {
  if (!k || !s) throw new Error('The website is not connected yet.')
  const r = await fetch(`${SITE()}/wp-json/wc/v3/${path}`, { ...opts, headers: { Authorization: 'Basic ' + Buffer.from(`${k}:${s}`).toString('base64'), 'Content-Type': 'application/json' } })
  const t = await r.text()
  let j = null
  try { j = JSON.parse(t) } catch { /* not JSON */ }
  if (!r.ok || !j) throw new Error(`Website said ${r.status}: ${j?.message || 'unexpected reply'}`)
  return j
}
async function loadAll({ db }) {
  const links = (await db('web_shop_links?select=*&order=sort')) || []
  const codes = [...new Set(links.map(l => l.supplier_code).filter(Boolean))]
  const stock = {}
  if (codes.length) {
    const rows = await db(`supplier_stock?select=code,in_stock,qty,updated_at&code=in.(${encodeURIComponent(codes.map(c => `"${c}"`).join(','))})`)
    rows.forEach(r => { stock[r.code] = r })
  }
  return { links, stock }
}
// undo = back to how the shop was: always "in stock", quantity not tracked
async function pushStock(d, { productId = null, undo = false } = {}) {
  const state = await d.getState()
  const margin = state.margin ?? DEFAULT_MARGIN
  const auth = await getAuth(d)
  const { links, stock } = await loadAll(d)
  const todo = {}
  for (const l of links) {
    if (productId && String(l.product_id) !== String(productId)) continue
    const qty = targetQty(l, stock, margin)
    if (qty === null) continue
    ;(todo[l.product_id] ||= []).push({ id: l.variation_id, qty, was: l.pushed_qty, name: `${l.product} ${l.option}` })
  }
  const now = new Date().toISOString()
  const report = { updated: 0, out: 0, failed: [], gone: [], back: [] }
  await Promise.all(Object.entries(todo).map(async ([pid, sizes]) => {
    try {
      const res = await woo(auth, `products/${pid}/variations/batch`, { method: 'POST', body: JSON.stringify({ update: sizes.map(s => undo
        ? { id: s.id, manage_stock: false, stock_status: 'instock' }
        : { id: s.id, manage_stock: true, stock_quantity: s.qty, backorders: 'no' }) }) })
      const bad = new Set((res.update || []).filter(x => x.error).map(x => String(x.id)))
      const ok = sizes.filter(s => !bad.has(String(s.id)))
      bad.forEach(id => report.failed.push(id))
      report.updated += ok.length
      report.out += ok.filter(s => s.qty === 0).length
      if (!undo) {
        report.gone.push(...ok.filter(s => s.was > 0 && s.qty === 0).map(s => s.name))
        report.back.push(...ok.filter(s => s.was === 0 && s.qty > 0).map(s => s.name))
      }
      await Promise.all([...new Set(ok.map(s => s.qty))].map(q => d.db(`web_shop_links?variation_id=in.(${ok.filter(s => s.qty === q).map(s => s.id).join(',')})`,
        { method: 'PATCH', body: JSON.stringify({ pushed_qty: undo ? null : q, pushed_at: now }) })))
    } catch (e) { report.failed.push(`product ${pid}: ${e.message}`) }
  }))
  await d.setState({ last_push: { at: now, undo, ...report } })
  return report
}

async function tell(d, pushed) {
  // a list comes most days, so only message when something needs knowing
  const few = l => l.slice(0, 3).join(', ') + (l.length > 3 ? ` + ${l.length - 3} more` : '')
  if (pushed.failed.length) await d.notify('Website stock: some sizes failed', `${pushed.updated} sizes updated. It will try the rest again in an hour.`)
  else if (pushed.gone.length || pushed.back.length) await d.notify('Website stock changed', [pushed.gone.length && `Now out: ${few(pushed.gone)}`, pushed.back.length && `Back in: ${few(pushed.back)}`].filter(Boolean).join('. '))
}

// ── the hourly job, and "Check email now" ──
async function syncJob() {
  const d = database()
  const state = await d.getState()
  const found = await newestList(state.last_message_id, (await getAuth(d)).email_password)
  const checked_at = new Date().toISOString()
  if (!found.rows) {
    await d.setState({ checked_at, last_error: null })
    const last = state.last_email_at
    if (last && Date.now() - new Date(last) > STALE_DAYS * 864e5 && state.stale_warned_for !== last) {
      await d.notify('Cimac stock list is late', `The last one was emailed ${new Date(last).toLocaleDateString('en-GB')}. Website stock may be out of date.`)
      await d.setState({ stale_warned_for: last })
    }
    // the list loaded but the website update failed last time -> try again
    if (state.push_pending && state.mode === 'live') {
      const report = await pushStock(d)
      if (!report.failed.length) { await d.setState({ push_pending: false }); await tell(d, report) }   // already told about the failure
      return { new_list: false, pushed: report }
    }
    return { new_list: false, emails_without_list: found.without || 0 }
  }
  await saveList(d, found.rows)
  const live = state.mode === 'live'
  await d.setState({ checked_at, last_error: null, last_message_id: found.id, last_email_at: found.emailed_at, last_file: found.file, last_lines: found.rows.length, push_pending: live })
  if (!live) {
    return { new_list: true, lines: found.rows.length, file: found.file }
  }
  const pushed = await pushStock(d)
  if (!pushed.failed.length) await d.setState({ push_pending: false })
  await tell(d, pushed)
  return { new_list: true, lines: found.rows.length, file: found.file, pushed }
}

async function isAdmin(event) {
  const auth = event.headers.authorization || event.headers.Authorization
  if (!auth) return false
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: process.env.VITE_SUPABASE_ANON_KEY, Authorization: auth } })
  if (!u.ok) return false
  const { id } = await u.json()
  const r = await fetch(`${url}/rest/v1/members?auth_id=eq.${id}&select=role`, { headers: { apikey: service, Authorization: `Bearer ${service}` } })
  return (await r.json())?.[0]?.role === 'admin'
}

exports.handler = async (event) => {
  const reply = (statusCode, o) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) })
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' })
  if (!(await isAdmin(event))) return reply(403, { error: 'Admins only' })
  const d = database()
  try {
    const b = JSON.parse(event.body || '{}')
    if (b.action === 'status') {
      const state = await d.getState()
      const margin = state.margin ?? DEFAULT_MARGIN
      const { links, stock } = await loadAll(d)
      const auth = await getAuth(d)
      return reply(200, {
        mode: state.mode || 'preview', margin, state,
        connected: { email: !!auth.email_password, website: !!(auth.wc_key && auth.wc_secret) },
        sizes: links.map(l => ({ ...l, cimac: l.supplier_code ? stock[l.supplier_code] || null : null, target: targetQty(l, stock, margin) })),
      })
    }
    if (b.action === 'connect') {
      // each one is tried first and only kept if it works; nothing is ever sent back
      const clean = v => String(v || '').replace(/\s/g, '')
      const row = { id: 1, updated_at: new Date().toISOString() }
      if (clean(b.email_password)) {
        const c = mailbox(clean(b.email_password))
        try { await c.connect() } catch { return reply(400, { error: 'Gmail refused that app password. Check it is the 16 letters made while signed in as krsportzshop.' }) }
        try { await c.logout() } catch { /* ignore */ }
        row.email_password = clean(b.email_password)
      }
      if (clean(b.wc_key) || clean(b.wc_secret)) {
        const pair = { wc_key: clean(b.wc_key), wc_secret: clean(b.wc_secret) }
        if (!/^ck_/.test(pair.wc_key) || !/^cs_/.test(pair.wc_secret)) return reply(400, { error: 'The consumer key starts ck_ and the consumer secret starts cs_. Both are needed.' })
        await woo(pair, 'products?per_page=1&_fields=id')
        Object.assign(row, pair)
      }
      if (!row.email_password && !row.wc_key) return reply(400, { error: 'Nothing entered.' })
      await d.db('shop_auth?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(row) })
      return reply(200, { email: !!row.email_password, website: !!row.wc_key })
    }
    if (['catalog', 'create', 'photo', 'publish', 'remove', 'item', 'edit'].includes(b.action)) {
      const items = require('./shop-items.js')({ d, auth: await getAuth(d), woo, pushStock })
      return reply(200, await items[b.action](b))
    }
    if (b.action === 'check') return reply(200, await syncJob())
    if (b.action === 'push') return reply(200, await pushStock(d, { productId: b.product_id || null, undo: !!b.undo }))
    if (b.action === 'set') {
      const patch = {}
      if (['preview', 'live'].includes(b.mode)) patch.mode = b.mode
      if (Number.isInteger(b.margin) && b.margin >= 0 && b.margin <= 50) patch.margin = b.margin
      return reply(200, await d.setState(patch))
    }
    return reply(400, { error: 'Unknown action' })
  } catch (e) {
    console.error('shop-stock:', e.message)
    return reply(e.status || 500, { error: e.responseText || e.message })
  }
}
Object.assign(exports, { getAuth, syncJob, parseList, targetQty, database, csvParts, pushStock, saveList })
