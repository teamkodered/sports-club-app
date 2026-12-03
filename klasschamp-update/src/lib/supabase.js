import { createClient } from '@supabase/supabase-js'
import { isWriteAllowed, currentViewOnlyPage } from './access.js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase env vars not set. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.')
}

const client = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder',
  // Requests could sit waiting forever after the phone / tab had been asleep (the browser lock
  // supabase-js uses around the login session never got released). Run without that lock.
  { auth: { lock: async (_name, _timeout, fn) => await fn() },
    // a brief signal drop ("TypeError: Failed to fetch") on a phone. Reads are retried (up to twice). Saves are only
    // retried when the phone says it was offline (so the save never left the phone -- no risk of saving twice): it
    // waits up to 10 s for the signal to come back, then tries once more. Otherwise a clear "no connection" message.
    global: { fetch: async (input, init) => {
      const method = String(init?.method || 'GET').toUpperCase(), isRead = method === 'GET' || method === 'HEAD'
      for (let i = 0; ; i++) {
        try { return await fetch(input, init) }
        catch (e) {
          if (init?.signal?.aborted || !(e instanceof TypeError)) throw e
          const offline = typeof navigator !== 'undefined' && navigator.onLine === false
          if (i < 2 && (isRead || (offline && i === 0))) {
            if (offline) { for (let t = 0; t < 20 && navigator.onLine === false; t++) await new Promise(r => setTimeout(r, 500)) }
            else await new Promise(r => setTimeout(r, 800 * (i + 1)))
            continue
          }
          const err = new Error("it wasn't saved -- check your signal / Wi-Fi and try again.")
          err.name = 'No connection'
          throw err
        }
      }
    } } }
)

// View-only access: on a page the user may only view, table writes are refused
// here (with a clear message) instead of being sent. Reads and RPCs are untouched.
const WRITE_METHODS = ['insert', 'update', 'upsert', 'delete']
const origFrom = client.from.bind(client)
client.from = (table) => {
  const qb = origFrom(table)
  for (const m of WRITE_METHODS) {
    const orig = qb[m]?.bind(qb)
    if (!orig) continue
    qb[m] = (payload, ...rest) => {
      if (!isWriteAllowed(table, m === 'delete' ? null : payload)) {
        const err = { message: `View-only access: you can't make changes on this page (${currentViewOnlyPage()}).`, code: 'VIEW_ONLY' }
        const blocked = Promise.resolve({ data: null, error: err })
        // keep the chainable API (.eq, .select, .single ...) so callers don't crash
        const chain = new Proxy(blocked, {
          get(target, prop) {
            if (prop === 'then' || prop === 'catch' || prop === 'finally') return target[prop].bind(target)
            return () => chain
          },
        })
        return chain
      }
      return orig(payload, ...rest)
    }
  }
  return qb
}

export const supabase = client
