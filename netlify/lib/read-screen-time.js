// Netlify function: read the total screen time off a screenshot of Android Digital Wellbeing
// or iPhone Screen Time (AI image reader).
// POST { image: <base64 jpeg> }  ->  { mins: 252, period: 'day' | 'avg' | null } or { mins: null }
// Needs ANTHROPIC_API_KEY in Netlify's environment variables (optional ANTHROPIC_MODEL).
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' }
  const json = (code, body) => ({ statusCode: code, body: JSON.stringify(body) })
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) return json(500, { error: 'Screenshot reading isn\'t set up yet -- type the hours in for now.' })
  let image
  try { image = JSON.parse(event.body || '{}').image } catch { return json(400, { error: 'Bad request' }) }
  if (!image || image.length > 6_000_000) return json(400, { error: 'No screenshot, or it is too big.' })
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
        max_tokens: 30,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
          { type: 'text', text: 'This should be a phone screenshot of screen time (Android Digital Wellbeing or iPhone Screen Time). Find the main TOTAL screen time for one day. If only a daily average is shown (weekly view), use that. Reply with ONLY: MINUTES=<whole number> PERIOD=<DAY or AVG>. Example: 4h 12m today -> MINUTES=252 PERIOD=DAY. If this is not a screen time screenshot or you cannot read a total, reply NONE.' },
        ] }],
      }),
    })
    const out = await r.json()
    if (!r.ok) return json(502, { error: out?.error?.message || 'The reader had a problem -- try again or type it in.' })
    const text = (out.content || []).map(c => c.text || '').join(' ').trim()
    const m = text.match(/MINUTES\s*=\s*(\d+)/i)
    const mins = m ? parseInt(m[1], 10) : null
    const period = /PERIOD\s*=\s*AVG/i.test(text) ? 'avg' : m ? 'day' : null
    return json(200, { mins: mins != null && mins >= 0 && mins <= 1440 ? mins : null, period })
  } catch (e) {
    return json(500, { error: 'Could not read the screenshot: ' + (e.message || e) })
  }
}
