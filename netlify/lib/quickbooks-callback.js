// QuickBooks sends the admin back here after they press "Connect" on Intuit's screen.
// Swaps the one-time code for a refresh token (read-only use), saves it where only the server can
// read it, fetches the company name + bank accounts, then returns to the CRM Standing orders.
const { saveAuth, getAuth, tokens, redirectUri, client, refreshAccounts } = require('./quickbooks.js')

const back = msg => ({ statusCode: 302, headers: { Location: `/crm?qb=${encodeURIComponent(msg)}` }, body: '' })

exports.handler = async (event) => {
  const { code, state, realmId, error } = event.queryStringParameters || {}
  if (error) return back('cancelled')
  try {
    const auth = await getAuth()
    if (!code || !state || !realmId || !auth?.pending_state || state !== auth.pending_state) return back('expired')
    const t = await tokens({ grant_type: 'authorization_code', code, redirect_uri: redirectUri() })
    const first = new Date(); first.setDate(1); first.setMonth(first.getMonth() - 1)   // default: from the start of last month
    await saveAuth({ refresh_token: t.refresh_token, realm_id: realmId, pending_state: null, connected_at: new Date().toISOString(),
      sync_from: auth.sync_from || first.toISOString().slice(0, 10), last_error: null })
    const qb = await client()
    try {
      const info = await qb.get(`companyinfo/${encodeURIComponent(realmId)}`)
      await saveAuth({ company_name: info?.CompanyInfo?.CompanyName || 'QuickBooks' })
    } catch { await saveAuth({ company_name: 'QuickBooks' }) }
    await refreshAccounts(qb)
    return back('connected')
  } catch (err) {
    console.error('quickbooks-callback:', err.message)
    return back('failed')
  }
}
