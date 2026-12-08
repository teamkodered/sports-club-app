import { supabase } from './supabase.js'

// Turns on phone notifications for this device and saves it against a member (athlete or parent),
// so the server (send-push) can reach it. Same VAPID key as the athlete app's original button.
const VAPID_PUBLIC_KEY = 'BFx43dN_KrP2jDPB0X8YL3hhRoFiocwTaEKFYGwaUmFcRUnF6kFNTyFs3r61t0o6r3prkVOQQ2WMmDpE4yaqgRI'
const toKey = b64 => { const pad = '='.repeat((4 - (b64.length % 4)) % 4); const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map(c => c.charCodeAt(0))) }

export const pushSupported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
export const pushPermission = () => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')

export async function subscribePush(memberId) {
  if (!pushSupported()) return { error: 'Notifications aren’t supported here. On iPhone, add the app to your Home Screen first (Share → Add to Home Screen) and open it from there.' }
  if (!memberId) return { error: 'No member record' }
  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return { error: 'Notifications are blocked -- allow them in your phone settings for this app.' }
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(VAPID_PUBLIC_KEY) })
    const json = sub.toJSON()
    const { error } = await supabase.from('push_subscriptions').upsert({ member_id: memberId, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth }, { onConflict: 'endpoint' })
    return error ? { error: error.message } : { ok: true }
  } catch (e) { return { error: e.message } }
}
