// Plays a Google Drive video in the app's own player without copying it (Dec 2026).
// Drive has no temporary public links (Dropbox does), so this streams the file through the
// site: /drive-stream?f=<file id>&e=<expiry>&s=<signature>. The signed link is only handed out
// by netlify/functions/google-drive.js after its permission check, and runs out after a few
// hours. Range requests are passed through, so seeking and slow-mo work like any video.
import type { Context } from 'https://edge.netlify.com'

const enc = new TextEncoder()
const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const b64urlStr = (s: string) => b64url(enc.encode(s).buffer as ArrayBuffer)

let token: { value: string; exp: number } | null = null

function sa() {
  const raw = Netlify.env.get('GOOGLE_SERVICE_ACCOUNT_JSON')
  if (!raw) throw new Error('not set up')
  return JSON.parse(raw)
}

async function googleToken(acct: any) {
  if (token && token.exp > Date.now() + 60000) return token.value
  const pem = String(acct.private_key).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const now = Math.floor(Date.now() / 1000)
  const unsigned = `${b64urlStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64urlStr(JSON.stringify({
    iss: acct.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }))}`
  const sig = b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned)))
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error('google sign-in failed')
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return token.value
}

async function validSignature(acct: any, f: string, e: string, s: string) {
  const secret = await crypto.subtle.digest('SHA-256', enc.encode('drive-stream:' + acct.private_key_id))
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const want = b64url(await crypto.subtle.sign('HMAC', key, enc.encode(`${f}.${e}`)))
  return want === s
}

export default async (request: Request, _context: Context) => {
  const url = new URL(request.url)
  const f = url.searchParams.get('f') || '', e = url.searchParams.get('e') || '', s = url.searchParams.get('s') || ''
  if (!/^[\w-]{10,}$/.test(f) || !/^\d+$/.test(e) || !s) return new Response('Bad link', { status: 400 })
  if (Number(e) < Date.now() / 1000) return new Response('This link has run out -- open the video again', { status: 410 })
  let acct
  try { acct = sa() } catch { return new Response('Google Drive is not set up', { status: 503 }) }
  if (!(await validSignature(acct, f, e, s))) return new Response('Bad link', { status: 403 })

  const headers: Record<string, string> = { Authorization: `Bearer ${await googleToken(acct)}` }
  const range = request.headers.get('range')
  if (range) headers.Range = range
  const g = await fetch(`https://www.googleapis.com/drive/v3/files/${f}?alt=media&supportsAllDrives=true`, { headers })
  if (!g.ok && g.status !== 206) return new Response('Could not open this video from Drive', { status: g.status === 404 ? 404 : 502 })
  const out = new Headers()
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
    const v = g.headers.get(h); if (v) out.set(h, v)
  }
  if (!out.has('accept-ranges')) out.set('accept-ranges', 'bytes')
  out.set('cache-control', 'private, max-age=3600')
  return new Response(g.body, { status: g.status, headers: out })
}

export const config = { path: '/drive-stream' }
