// 🌐 Every hour: new Cimac stock list in the shop mailbox? -> load it, and update krsportz.co.uk if it's switched to live.
// Does nothing until the shop mailbox is connected on the card. The work itself is in shop-stock.js.
const { syncJob, database, getAuth } = require('./shop-stock.js')

exports.handler = async () => {
  try {
    if (!(await getAuth(database())).email_password) return { statusCode: 200, body: 'Shop mailbox not connected yet' }
    const report = await syncJob()
    console.log('shop-stock-sync', JSON.stringify(report))
    return { statusCode: 200, body: JSON.stringify(report) }
  } catch (e) {
    const msg = e.responseText || e.message
    console.error('shop-stock-sync:', msg)
    // tell admins once per problem, not every hour
    try {
      const d = database()
      const s = await d.getState()
      if (s.last_error !== msg) { await d.setState({ last_error: msg }); await d.notify('Cimac stock check failed', msg.slice(0, 140)) }
    } catch { /* ignore */ }
    return { statusCode: 500, body: msg }
  }
}
