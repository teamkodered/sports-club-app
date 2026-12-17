import { supabase } from './supabase.js'

// Play link for a 🥊 Fights / Study video row.
// Uploaded videos come from the app's own storage (fight-footage-url);
// videos linked from the Library come straight from Dropbox (nothing copied) via
// dropbox-api footage_link. Both check the same security rules: only people who
// may see that row get a link. Returns { url } or { error }.
export async function footageUrl(item) {
  const { data: sd } = await supabase.auth.getSession()
  const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${sd?.session?.access_token}` }
  try {
    if (item?.source === 'dropbox' || item?.source === 'gdrive') {
      const fn = item.source === 'gdrive' ? 'google-drive' : 'dropbox-api'   // Drive streams through /drive-stream
      const r = await fetch(`/.netlify/functions/${fn}`, { method: 'POST', headers: auth, body: JSON.stringify({ action: 'footage_link', footage_id: item.id }) })
      const j = await r.json().catch(() => ({}))
      return r.ok && j.url ? { url: j.url } : { error: j.error || r.statusText }
    }
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fight-footage-url`, { method: 'POST', headers: auth, body: JSON.stringify({ mode: 'read', footage_id: item.id }) })
    return await r.json()
  } catch (e) { return { error: e.message } }
}
