import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from './useAuth.jsx'

// A useState-shaped hook for a UI preference (tab order, column
// visibility, zoom level, a toggled-off chart series, a saved date
// range...) that follows the logged-in staff member across their own
// devices, rather than being stuck on whichever single browser first
// set it.
//
// Reads localStorage immediately for an instant value before the
// user's profile has loaded (avoids a flash of default settings on
// every page load), then applies the database's value once the
// profile arrives -- the database is the actual source of truth for
// cross-device sync, localStorage is just there for that instant
// first paint and as a fallback if there's no logged-in profile at
// all (e.g. the public/kiosk-style views).
//
// All synced preferences for one person live together in one JSONB
// column (members.synced_settings), each hook call reading/writing
// its own `key` within that shared object, rather than needing a new
// database column added every time another setting is made to sync --
// this is exactly why a single generic hook exists instead of writing
// the same load/merge/save logic out by hand at every call site.
// Values changed during this visit, per key. A page that's left and opened again (e.g. CRM -> Home -> CRM)
// starts from these instead of the profile copy loaded at sign-in, which would be out of date -- that's
// what made a moved CRM tab jump back.
const sessionLatest = new Map()

export function useSyncedPreference(key, defaultValue) {
  const { profile } = useAuth()
  const [value, setValueState] = useState(() => {
    if (sessionLatest.has(key)) return sessionLatest.get(key)
    try {
      const saved = localStorage.getItem(key)
      return saved != null ? JSON.parse(saved) : defaultValue
    } catch { return defaultValue }
  })
  const valueRef = useRef(value)
  valueRef.current = value
  // already up to date if it was changed earlier this visit
  const appliedFromProfileRef = useRef(sessionLatest.has(key))
  const changedHereRef = useRef(false)     // changed on this screen before the profile arrived -> keep that
  const skipSaveRef = useRef(true)         // the starting value / the profile's own value isn't re-saved
  const pendingRef = useRef(null)          // a save waiting to go (debounced)
  const timerRef = useRef(null)

  // Applies the profile's saved value once it actually finishes loading (the profile starts out null).
  useEffect(() => {
    if (appliedFromProfileRef.current) return
    if (!profile) return
    appliedFromProfileRef.current = true
    if (changedHereRef.current) return
    if (profile.synced_settings && key in profile.synced_settings) {
      const pv = profile.synced_settings[key]
      if (JSON.stringify(pv) !== JSON.stringify(valueRef.current)) { skipSaveRef.current = true; setValueState(pv) }
    }
  }, [profile, key])

  const setValue = useCallback(v => { changedHereRef.current = true; setValueState(v) }, [])

  function flush() {
    clearTimeout(timerRef.current)
    const p = pendingRef.current
    pendingRef.current = null
    if (!p) return
    // Merges atomically in the database (synced_settings || jsonb_build_object(key, value)), so several
    // preferences on one page can't overwrite each other.
    supabase.rpc('merge_member_synced_setting', { p_member_id: p.id, p_key: key, p_value: p.value }).then(() => {})
  }

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full/unavailable -- local fallback only */ }
    if (skipSaveRef.current) { skipSaveRef.current = false; return }
    sessionLatest.set(key, value)
    if (!profile?.id) return
    // Only the LAST value of a burst is saved (e.g. dragging a tab across several others), so an
    // in-between order can never land in the database after the final one.
    pendingRef.current = { id: profile.id, value }
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flush, 600)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  // leaving the page straight after a change still saves it
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => { document.removeEventListener('visibilitychange', onHide); flush() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return [value, setValue]
}
