// 📒 Every morning (schedule in netlify.toml): pull new money-in from QuickBooks into Standing orders.
// Does nothing if QuickBooks isn't connected. Read-only in QuickBooks.
const { syncAll, getAuth, saveAuth, env } = require('./quickbooks.js')

exports.handler = async () => {
  const e = env()
  if (!e.id || !e.secret) return { statusCode: 200, body: 'not set up' }
  try {
    const a = await getAuth()
    if (!a?.refresh_token) return { statusCode: 200, body: 'not connected' }
    const r = await syncAll()
    console.log('quickbooks-sync', r)
    return { statusCode: 200, body: JSON.stringify(r) }
  } catch (err) {
    console.error('quickbooks-sync:', err.message)
    await saveAuth({ last_error: String(err.message).slice(0, 300) }).catch(() => {})
    return { statusCode: 200, body: 'error' }
  }
}
