import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase.js'

// Live heart rate from a Bluetooth strap in the web app (Whoop with Heart Rate
// Broadcast on, Polar H10, any standard HR strap) -- one connection for the whole
// athlete app so it can be started from check-in and keeps going across tabs.
// While recording, the bpm is shared to live_hr every few seconds (live table for
// coaches / the League board); stopping saves an hr_sessions summary.

export const HR_ZONES = [
  { n: 1, label: 'Very light', from: 0.5, colour: '#9A9A9A' },
  { n: 2, label: 'Light', from: 0.6, colour: '#378ADD' },
  { n: 3, label: 'Moderate', from: 0.7, colour: '#1D9E75' },
  { n: 4, label: 'Hard', from: 0.8, colour: '#EF9F27' },
  { n: 5, label: 'Maximum', from: 0.9, colour: '#E24B4A' },
]
export const zoneOf = (bpm, max) => { const r = bpm / max; let z = null; for (const zz of HR_ZONES) if (r >= zz.from) z = zz; return z }
export const bluetoothSupported = () => typeof navigator !== 'undefined' && !!navigator.bluetooth
// iPhone / iPad running the app in Bluefy: it only broadcasts the heart rate while its screen is on and in front
export const isIosBluefy = () => typeof navigator !== 'undefined' && !!navigator.bluetooth && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || /Bluefy/i.test(navigator.userAgent))
export const BLUEFY_KEEP_OPEN = 'iPhone (Bluefy): keep this screen open -- don\u2019t lock the phone or switch apps, or your heart rate stops broadcasting.'

export function useLiveHeartRate({ studentId, maxHr = 190 }) {
  const [device, setDevice] = useState(null)
  const [bpm, setBpm] = useState(null)
  const [status, setStatus] = useState('')
  const [recording, setRecording] = useState(false)
  const [startedAt, setStartedAt] = useState(null)
  const samples = useRef([])
  const recRef = useRef(false)
  const meta = useRef({ classId: null, attendanceId: null })
  const lastPush = useRef(0)
  const [dropped, setDropped] = useState(false)     // connection lost -- trying to get it back
  const [shareError, setShareError] = useState('')
  // Screen wake lock while recording (Safari / Bluefy / Chrome): a locked screen pauses the page, so the live bpm stops
  // reaching coaches and the League board. Re-taken when the page comes back to the front.
  const wake = useRef(null)
  async function keepAwake(on) {
    try {
      if (!on) { await wake.current?.release?.(); wake.current = null; return }
      if ('wakeLock' in navigator && !wake.current) { wake.current = await navigator.wakeLock.request('screen'); wake.current.addEventListener?.('release', () => { wake.current = null }) }
    } catch { /* not supported -- the athlete keeps the screen on */ }
  }
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && recRef.current) keepAwake(true) }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])   // live sharing to coaches / League board failed (shown on the card)
  const manualOff = useRef(false)

  function onValue(e) {
    const v = e.target.value
    const flags = v.getUint8(0)
    const hr = (flags & 0x01) ? v.getUint16(1, true) : v.getUint8(1)
    if (!hr) return
    setBpm(hr)
    if (recRef.current) {
      samples.current.push({ t: Date.now(), bpm: hr })
      if (studentId && Date.now() - lastPush.current > 4000) {
        lastPush.current = Date.now()
        supabase.from('live_hr').upsert({ student_id: studentId, bpm: hr, max_hr: maxHr, class_id: meta.current.classId, device: device?.name || null, session_started_at: new Date(samples.current[0]?.t || Date.now()).toISOString(), updated_at: new Date().toISOString() }, { onConflict: 'student_id' }).then(({ error }) => { setShareError(error ? (error.message || 'could not share') : '') }, e => setShareError(String(e?.message || e)))   // shown on the card, so a failed share isn't silent
      }
    }
  }
  // connect to the strap's heart rate readings (used for the first connect and every reconnect)
  async function link(dev) {
    const server = await dev.gatt.connect()
    const ch = await (await server.getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement')
    await ch.startNotifications()
    ch.removeEventListener('characteristicvaluechanged', onValue)
    ch.addEventListener('characteristicvaluechanged', onValue)
  }
  // connection dropped (out of range, strap asleep...): keep trying for ~2 minutes, recording carries on
  async function autoReconnect(dev) {
    for (let i = 0; i < 24; i++) {
      if (manualOff.current) return
      setStatus(`Signal lost -- reconnecting to ${dev.name || 'your strap'}… (${i + 1})`)
      await new Promise(r => setTimeout(r, 5000))
      if (manualOff.current) return
      try { await link(dev); setDropped(false); setStatus(`Reconnected to ${dev.name || 'heart rate strap'}`); return } catch { /* try again */ }
    }
    setStatus('Disconnected -- tap Connect to reconnect')
  }
  async function attach(dev, quiet = false) {
    try {
      manualOff.current = false
      setStatus(quiet ? `Reconnecting to ${dev.name || 'your strap'}…` : 'Connecting…')
      if (!dev.__kcWatch) {
        dev.__kcWatch = true
        dev.addEventListener('gattserverdisconnected', () => { setBpm(null); if (manualOff.current) return; setDropped(true); autoReconnect(dev) })
      }
      await link(dev)
      setDropped(false)
      setDevice(dev); setStatus(`Connected to ${dev.name || 'heart rate strap'}`)
      try { localStorage.setItem('kc_hr_strap', dev.id) } catch { /* ignore */ }
      return true
    } catch (e) {
      setStatus(quiet ? `Tap Connect to use ${dev.name || 'your strap'}` : 'Could not connect: ' + (e?.message || e))
      return false
    }
  }
  async function remembered() {
    try {
      if (!navigator.bluetooth?.getDevices) return null
      const list = await navigator.bluetooth.getDevices()
      const id = localStorage.getItem('kc_hr_strap')
      return list.find(d => d.id === id) || list[0] || null
    } catch { return null }
  }
  // Connect: known strap straight away, otherwise the phone's picker (needs a tap)
  async function connect(showAll = false) {
    if (!bluetoothSupported()) { setStatus('Live heart rate needs Chrome on Android (or a computer)'); return false }
    if (/SamsungBrowser/i.test(navigator.userAgent)) { setStatus('Samsung Internet can\u2019t connect to straps -- open klasschamp.netlify.app in Chrome instead.'); return false }
    if (device?.gatt?.connected && !dropped) return true
    if (device && dropped) { try { await link(device); setDropped(false); setStatus(`Reconnected to ${device.name || 'heart rate strap'}`); return true } catch { /* fall through to the picker */ } }
    // open the phone's strap list straight away (it must come straight from the tap, so nothing is awaited first)
    let picked = false
    const stuck = setTimeout(() => { if (!picked) setStatus('The strap list didn\u2019t open -- check Bluetooth (and Location) are on, use Chrome, and tap Connect again.') }, 15000)
    try {
      setStatus('Choose your strap from the list…')
      // normally only heart rate straps are listed; 'show all' lists every nearby Bluetooth device
      // (some straps -- e.g. Whoop broadcast -- don't announce the heart rate service until connected)
      const dev = await navigator.bluetooth.requestDevice(showAll ? { acceptAllDevices: true, optionalServices: ['heart_rate'] } : { filters: [{ services: ['heart_rate'] }] })
      picked = true; clearTimeout(stuck)
      return await attach(dev)
    } catch (e) {
      picked = true; clearTimeout(stuck)
      setStatus(e?.name === 'NotFoundError' ? 'No strap picked -- make sure it\u2019s on (Whoop: broadcast on) and close by, then try again.' : 'Could not connect: ' + (e?.message || e))
      return false
    }
  }
  // quietly reconnect to the strap used last time
  useEffect(() => {
    if (!bluetoothSupported()) return
    let stop = false
    ;(async () => { const k = await remembered(); if (k && !stop) await attach(k, true) })()
    return () => { stop = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function start({ classId = null, attendanceId = null } = {}) {
    keepAwake(true)   // iPhones stop sending when the screen locks -- keep it on while recording
    meta.current = { classId, attendanceId }
    samples.current = []; recRef.current = true; setRecording(true); setStartedAt(Date.now())
  }
  // Stop: summary (minutes, avg, max, zones) + hr_sessions row; live row removed
  async function stop() {
    keepAwake(false)
    recRef.current = false; setRecording(false)
    if (studentId) supabase.from('live_hr').delete().eq('student_id', studentId).then(() => {}, () => {})
    const list = samples.current
    if (list.length < 5) return null
    const minutes = Math.max(1, Math.round((list[list.length - 1].t - list[0].t) / 60000))
    const avg = Math.round(list.reduce((n, s) => n + s.bpm, 0) / list.length)
    const max = Math.max(...list.map(s => s.bpm))
    const zones = {}
    for (let i = 1; i < list.length; i++) { const z = zoneOf(list[i - 1].bpm, maxHr); if (z) zones[`z${z.n}`] = (zones[`z${z.n}`] || 0) + (list[i].t - list[i - 1].t) / 1000 }
    const zoneMins = Object.fromEntries(Object.entries(zones).map(([k, sec]) => [k, Math.round(sec / 60)]))
    const summary = { minutes, avg, max, zones: zoneMins, maxHr, device: device?.name || 'Heart rate strap', classId: meta.current.classId, attendanceId: meta.current.attendanceId }
    // heart rate curve: averaged into ~5 s steps (max 600 points) so it can be drawn later
    const span = list[list.length - 1].t - list[0].t, step = Math.max(5000, Math.ceil(span / 600))
    const samples = []
    for (let t0 = list[0].t, k = 0; t0 <= list[list.length - 1].t; t0 += step) {
      let sum = 0, n = 0
      while (k < list.length && list[k].t < t0 + step) { sum += list[k].bpm; n++; k++ }
      if (n) samples.push(Math.round(sum / n))
    }
    if (studentId) await supabase.from('hr_sessions').insert({
      student_id: studentId, session_date: new Date(list[0].t).toISOString().split('T')[0], class_id: meta.current.classId, attendance_id: meta.current.attendanceId,
      minutes, avg_hr: avg, max_hr: max, avg_pct: Math.round(avg * 100 / maxHr), max_pct: Math.round(max * 100 / maxHr), zones: zoneMins, device: summary.device, samples,
    }).then(({ error }) => { if (error && /samples/.test(error.message)) supabase.from('hr_sessions').insert({ student_id: studentId, session_date: new Date(list[0].t).toISOString().split('T')[0], class_id: meta.current.classId, attendance_id: meta.current.attendanceId, minutes, avg_hr: avg, max_hr: max, avg_pct: Math.round(avg * 100 / maxHr), max_pct: Math.round(max * 100 / maxHr), zones: zoneMins, device: summary.device }) }, () => {})
    return summary
  }
  function disconnect() { manualOff.current = true; try { device?.gatt?.disconnect() } catch { /* */ } setDevice(null); setBpm(null); setDropped(false) }
  return { supported: bluetoothSupported(), device, connected: !!device && !dropped, dropped, bpm, status, recording, startedAt, maxHr, connect, start, stop, disconnect, shareError }
}
