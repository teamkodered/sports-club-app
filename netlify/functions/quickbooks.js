// 📒 QuickBooks Online -> Standing orders. READ-ONLY: it only reads money-in that QuickBooks has
// already added from the bank feed (Deposits, Sales receipts, Payments into a bank account) and
// never creates, changes or deletes anything in QuickBooks. Admins only (checked on every call).
// The QuickBooks refresh token lives in public.qb_auth, which only this server code can read.
//
// POST { action } with the admin's session:
//   status            -> { configured, connected, company, accounts, last_sync_at, last_error, sync_from }
//   connect           -> { url }  (open it, sign in to QuickBooks, Allow -> quickbooks-callback)
//   disconnect
//   accounts          -> refreshes the list of bank accounts from QuickBooks
//   set_venue {id, venue}
//   set_from  {date}  -> how far back to pull
//   sync              -> pulls new money-in now (the same as the nightly run)
//
// Netlify env vars: QB_CLIENT_ID, QB_CLIENT_SECRET (from developer.intuit.com), optional QB_ENV=sandbox
const crypto = require('crypto')

const env = () => ({
  url: process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  id: process.env.QB_CLIENT_ID,
  secret: process.env.QB_CLIENT_SECRET,
  sandbox: process.env.QB_ENV === 'sandbox',
  site: process.env.URL || 'https://klasschamp.netlify.app',
})
const redirectUri = () => `${env().site}/.netlify/functions/quickbooks-callback`
const apiBase = () => env().sandbox ? 'https://sandbox-quickbooks.api.intuit.com' : 'https://quickbooks.api.intuit.com'
const TOKEN_URL = 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer'
const VENUES = ['kr-centre', 'derby-moore', 'moorways', 'krba']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

async function db(path, opts = {}) {
  const e = env()
  const r = await fetch(`${e.url}/rest/v1/${path}`, { ...opts, headers: { apikey: e.service, Authorization: `Bearer ${e.service}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } })
  if (!r.ok) throw new Error(`database ${path.split('?')[0]}: ${r.status} ${await r.text()}`)
  return r.status === 204 || r.headers.get('content-length') === '0' ? null : r.json().catch(() => null)
}
const getAuth = async () => (await db('qb_auth?id=eq.1&select=*'))?.[0] || null
const saveAuth = patch => db('qb_auth?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ id: 1, ...patch }) })

async function tokens(params) {
  const e = env()
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', Authorization: 'Basic ' + Buffer.from(`${e.id}:${e.secret}`).toString('base64') },
    body: new URLSearchParams(params),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || `QuickBooks sign-in ${r.status}`), { qbAuth: true })
  return j
}

// a short-lived access token; QuickBooks hands out a NEW refresh token each time, so it's saved straight away
async function client() {
  const a = await getAuth()
  if (!a?.refresh_token || !a.realm_id) throw Object.assign(new Error('QuickBooks is not connected'), { code: 409 })
  let t
  try { t = await tokens({ grant_type: 'refresh_token', refresh_token: a.refresh_token }) } catch (err) {
    await saveAuth({ last_error: 'QuickBooks sign-in has expired -- press Connect QuickBooks again.' })
    throw err
  }
  if (t.refresh_token && t.refresh_token !== a.refresh_token) await saveAuth({ refresh_token: t.refresh_token })
  const base = `${apiBase()}/v3/company/${encodeURIComponent(a.realm_id)}`
  const get = async path => {
    const r = await fetch(`${base}/${path}${path.includes('?') ? '&' : '?'}minorversion=75`, { headers: { Authorization: `Bearer ${t.access_token}`, Accept: 'application/json' } })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(`QuickBooks: ${j?.Fault?.Error?.[0]?.Detail || j?.Fault?.Error?.[0]?.Message || r.status}`)
    return j
  }
  return { auth: a, get, query: q => get(`query?query=${encodeURIComponent(q)}`) }
}

async function refreshAccounts(qb) {
  const j = await qb.query("select Id, Name, AcctNum, AccountType, Active from Account where AccountType = 'Bank' maxresults 200")
  const list = (j.QueryResponse?.Account || []).filter(a => a.Active !== false)
  if (list.length) await db('qb_accounts?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify(list.map(a => ({ id: String(a.Id), name: String(a.Name || 'Bank account').slice(0, 80), acct_num: a.AcctNum ? String(a.AcctNum).slice(-4) : null, updated_at: new Date().toISOString() }))) })
  return list.length
}

const iso = d => d.toISOString().slice(0, 10)
const clean = s => String(s || '').replace(/\s+/g, ' ').trim()

// money-in for the chosen bank accounts -> qb_transactions -> that venue's Standing orders list
async function syncAll() {
  const qb = await client()
  const accts = (await db('qb_accounts?select=id,name,venue&venue=not.is.null')) || []
  const venueOf = new Map(accts.map(a => [String(a.id), a.venue]))
  if (!venueOf.size) { await saveAuth({ last_sync_at: new Date().toISOString(), last_error: null }); return { added: 0, posted: 0, note: 'No bank accounts chosen yet' } }
  const a = qb.auth
  // look back 14 days from the last run (QuickBooks items get added late from For review), never before sync_from
  let from = a.sync_from ? new Date(a.sync_from + 'T12:00:00') : new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1, 12)
  if (a.last_sync_at) { const back = new Date(a.last_sync_at); back.setDate(back.getDate() - 14); if (back > from) from = back }
  const rows = []
  for (const ent of ['Deposit', 'SalesReceipt', 'Payment']) {
    for (let start = 1; start < 5000; start += 500) {
      const j = await qb.query(`select * from ${ent} where TxnDate >= '${iso(from)}' startposition ${start} maxresults 500`)
      const list = j.QueryResponse?.[ent] || []
      for (const t of list) {
        const acc = String(t.DepositToAccountRef?.value || '')
        const venue = venueOf.get(acc)
        const amount = Math.round(Number(t.TotalAmt || 0) * 100) / 100
        if (!venue || !(amount > 0) || !t.TxnDate) continue
        let payer = '', ref = ''
        if (ent === 'Deposit') {
          const lines = t.Line || []
          payer = [...new Set(lines.map(l => l.DepositLineDetail?.Entity?.name).filter(Boolean))].join(', ')
          ref = [t.PrivateNote, ...lines.map(l => l.Description)].filter(Boolean).join(' ')
        } else {
          payer = t.CustomerRef?.name || ''
          ref = [t.PrivateNote, t.PaymentRefNum, t.DocNumber, ...(t.Line || []).map(l => l.Description)].filter(Boolean).join(' ')
        }
        rows.push({ account_id: acc, venue, tx_key: `${ent}:${t.Id}`, txn_date: t.TxnDate, amount, payer: clean(payer).slice(0, 140), reference: clean(ref).slice(0, 200) })
      }
      if (list.length < 500) break
    }
  }
  let added = 0
  if (rows.length) {
    const ins = await db('qb_transactions?on_conflict=tx_key', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(rows) })
    added = ins?.length || 0
  }
  const posted = await postToStatements()
  await saveAuth({ last_sync_at: new Date().toISOString(), last_error: null })
  return { added, posted }
}

// new payments -> "📒 QuickBooks · Mon YYYY" list for that venue in Standing orders (same matching as an upload).
// Each payment is only ever added once, so one removed from the list by hand stays removed.
async function postToStatements() {
  const fresh = (await db('qb_transactions?select=*&posted_upload_id=is.null&order=txn_date')) || []
  const groups = new Map()
  for (const t of fresh) { const k = `${t.venue}|${String(t.txn_date).slice(0, 7)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t) }
  let count = 0
  for (const [k, txs] of groups) {
    const [venue, month] = k.split('|')
    const [y, m] = month.split('-').map(Number)
    const lines = txs.map(t => ({
      name: [t.payer, t.reference].filter(Boolean).join(' ') || 'Payment',
      amount: Number(t.amount),
      raw: { Date: t.txn_date, Description: t.payer || '', Reference: t.reference || '', Amount: Number(t.amount), 'QuickBooks ref': t.tx_key },
    }))
    // kr-centre lists are saved with no venue (as uploads are), the rest with their venue
    const vq = venue === 'kr-centre' ? 'or=(venue.is.null,venue.eq.kr-centre)' : `venue=eq.${venue}`
    const up = (await db(`standing_order_uploads?select=id,payments&source=eq.quickbooks&statement_month=eq.${month}&${vq}&limit=1`))?.[0]
    let id
    if (!up) {
      const ins = await db('standing_order_uploads', { method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ filename: `📒 QuickBooks · ${MONTHS[m - 1]} ${y}`, ...(venue !== 'kr-centre' ? { venue } : {}), statement_month: month, source: 'quickbooks', payments: lines, uploaded_at: new Date().toISOString() }) })
      id = ins?.[0]?.id
    } else {
      await db(`standing_order_uploads?id=eq.${up.id}`, { method: 'PATCH', body: JSON.stringify({ payments: [...(up.payments || []), ...lines], uploaded_at: new Date().toISOString() }) })
      id = up.id
    }
    if (id == null) continue
    await db(`qb_transactions?id=in.(${txs.map(t => t.id).join(',')})`, { method: 'PATCH', body: JSON.stringify({ posted_upload_id: String(id) }) })
    count += txs.length
  }
  return count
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
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' })
  const e = env()
  try {
    if (!(await isAdmin(event))) return json(403, { error: 'Admins only' })
    const body = JSON.parse(event.body || '{}')
    if (body.action === 'status') {
      const a = e.id && e.secret ? await getAuth().catch(() => null) : null
      const accounts = e.id && e.secret ? ((await db('qb_accounts?select=id,name,acct_num,venue&order=name').catch(() => [])) || []) : []
      return json(200, { configured: !!(e.id && e.secret), connected: !!a?.refresh_token, company: a?.company_name || null, accounts,
        last_sync_at: a?.last_sync_at || null, last_error: a?.last_error || null, sync_from: a?.sync_from || null })
    }
    if (!e.id || !e.secret) return json(500, { error: 'QB_CLIENT_ID / QB_CLIENT_SECRET are not set in Netlify yet' })
    switch (body.action) {
      case 'connect': {
        const state = crypto.randomBytes(16).toString('hex')
        await saveAuth({ pending_state: state })
        const q = new URLSearchParams({ client_id: e.id, response_type: 'code', scope: 'com.intuit.quickbooks.accounting', redirect_uri: redirectUri(), state })
        return json(200, { url: `https://appcenter.intuit.com/connect/oauth2?${q}` })
      }
      case 'disconnect': {
        const a = await getAuth()
        if (a?.refresh_token) {
          await fetch('https://developer.api.intuit.com/v2/oauth2/tokens/revoke', { method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Basic ' + Buffer.from(`${e.id}:${e.secret}`).toString('base64') },
            body: JSON.stringify({ token: a.refresh_token }) }).catch(() => {})
        }
        await saveAuth({ refresh_token: null, realm_id: null, company_name: null, connected_at: null, last_error: null })
        return json(200, { ok: true })
      }
      case 'accounts': return json(200, { count: await refreshAccounts(await client()) })
      case 'set_venue': {
        const venue = VENUES.includes(body.venue) ? body.venue : null
        await db(`qb_accounts?id=eq.${encodeURIComponent(String(body.id || ''))}`, { method: 'PATCH', body: JSON.stringify({ venue, updated_at: new Date().toISOString() }) })
        return json(200, { ok: true })
      }
      case 'set_from': {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.date || ''))) return json(400, { error: 'Pick a date' })
        await saveAuth({ sync_from: body.date, last_sync_at: null })   // next run looks back to this date
        return json(200, { ok: true })
      }
      case 'sync': return json(200, await syncAll())
      default: return json(400, { error: 'Unknown action' })
    }
  } catch (err) {
    console.error('quickbooks:', err.message)
    if (body_is_sync(event)) await saveAuth({ last_error: String(err.message).slice(0, 300) }).catch(() => {})
    return json(err.code || 500, { error: err.message })
  }
}
function body_is_sync(event) { try { return JSON.parse(event.body || '{}').action === 'sync' } catch { return false } }

module.exports = Object.assign(module.exports, { env, redirectUri, getAuth, saveAuth, tokens, client, refreshAccounts, syncAll, apiBase })
