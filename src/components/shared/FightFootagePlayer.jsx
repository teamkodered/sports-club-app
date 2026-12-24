import { useState, useRef, useEffect } from 'react'
import FootageTagPanel from './FootageTagPanel.jsx'
import { rotationLayout, drawRotatedFrame, normaliseRotation } from '../../lib/videoRotation.js'
import { supabase } from '../../lib/supabase.js'
import VideoMeasureTool from './VideoMeasureTool.jsx'
import { createPortal } from 'react-dom'
import PunchCountTool from './PunchCountTool.jsx'

const SPEEDS = [0.25, 0.5, 1, 1.5, 2]
// Standard video frame rate assumption for "one frame" stepping --
// there's no reliable way to read the real frame rate from a plain
// HTML5 <video> element, so this is a close-enough approximation for
// scrubbing to the right moment rather than a frame-perfect step.
const FRAME_SECONDS = 1 / 30
const HOLD_THRESHOLD_MS = 220 // how long a press must last before it counts as "hold" rather than a tap
const VIDEO_HOLD_THRESHOLD_MS = 450 // same idea, specifically for tapping/holding the video itself -- longer, since a normal tap-to-toggle-controls tap was easily exceeding the shorter shared threshold
const MOVE_CANCEL_THRESHOLD = 12 // px of movement that cancels a pending hold -- this is a swipe, not a hold
const SLOW_MO_SPEED = 0.5
const HIGHLIGHT_COLOURS = ['#E24B4A', '#EF9F27', '#1D9E75', '#378ADD', '#8B5CF6']
const ZOOM_LEVELS = [1, 2, 4, 8]
// Shared "glass" look for popups/buttons in this player -- light grey,
// translucent, with a soft blur so it reads clearly over any part of
// the video without needing a solid, attention-grabbing colour block.
const GLASS_BG = 'rgba(210,210,210,0.28)'
const GLASS_BORDER = '1px solid rgba(255,255,255,0.35)'
const GLASS_STYLE = { background: GLASS_BG, border: GLASS_BORDER, backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }

function hexToRgba(hex, alpha) {
  const n = parseInt(hex.replace('#', ''), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

// Plain white SVG icons for the transport buttons. The emoji versions
// (⏪ ⏮ ▶️ ⏸ ⏭ ⏩) render as orange/yellow boxes on Samsung and some other
// Android phones, so these are drawn instead and look the same everywhere.
function TransportIcon({ name, size = 14 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true, style: { display: 'block' } }
  switch (name) {
    case 'play': return <svg {...common}><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" /></svg>
    case 'pause': return <svg {...common}><rect x="5.5" y="4" width="4.5" height="16" rx="1.2" /><rect x="14" y="4" width="4.5" height="16" rx="1.2" /></svg>
    case 'rewind': return <svg {...common}><path d="M11 6v12L2.5 12 11 6zm10 0v12l-8.5-6L21 6z" /></svg>
    case 'forward': return <svg {...common}><path d="M13 6v12l8.5-6L13 6zM3 6v12l8.5-6L3 6z" /></svg>
    case 'frameBack': return <svg {...common}><rect x="4" y="6" width="2.5" height="12" rx="0.8" /><path d="M20 6v12l-11-6 11-6z" /></svg>
    case 'frameFwd': return <svg {...common}><rect x="17.5" y="6" width="2.5" height="12" rx="0.8" /><path d="M4 6v12l11-6L4 6z" /></svg>
    default: return null
  }
}

// Marker time as m:ss.ss (the popup needs frame-level precision, unlike
// the m:ss used on the scrub bar), and parsing it back. Accepts "1:23.4",
// "1:23" or plain seconds like "83.4". Returns NaN if unreadable.
function fmtPrecise(t) {
  if (!isFinite(t)) return '0:00.00'
  const m = Math.floor(t / 60)
  const sec = (t - m * 60).toFixed(2).padStart(5, '0')
  return `${m}:${sec}`
}
function parseTimeText(str) {
  const txt = (str || '').trim()
  if (!txt) return NaN
  if (txt.includes(':')) {
    const [mm, ss] = txt.split(':')
    const m = parseInt(mm, 10), sec = parseFloat(ss)
    if (!isFinite(m) || !isFinite(sec) || sec < 0 || sec >= 60) return NaN
    return m * 60 + sec
  }
  const n = parseFloat(txt)
  return isFinite(n) ? n : NaN
}

// Marker time shown IN the edit-marker header, doing everything the old
// time boxes did: tap to type (Enter / leave commits, unreadable snaps
// back), the small ‹ › nudge one frame, and press-and-hold sets it to
// the playhead ("Now").
function InlineTime({ label, value, onChange, onNow, frame }) {
  const [text, setText] = useState(fmtPrecise(value))
  const holdRef = useRef(null)
  const heldRef = useRef(false)
  useEffect(() => { setText(fmtPrecise(value)) }, [value])
  function commit() {
    const t = parseTimeText(text)
    if (isNaN(t)) setText(fmtPrecise(value)); else onChange(t)
  }
  function down(e) {
    heldRef.current = false
    clearTimeout(holdRef.current)
    const el = e.currentTarget
    holdRef.current = setTimeout(() => { heldRef.current = true; el.blur(); onNow(); navigator.vibrate?.(15) }, 550)
  }
  function up() { clearTimeout(holdRef.current) }
  const nudge = { background: 'none', border: 'none', color: 'rgba(255,255,255,0.75)', fontSize: 18, lineHeight: 1, padding: '6px 6px', cursor: 'pointer', minWidth: 28, minHeight: 32 }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
      <button type="button" style={nudge} title={`${label}: back 1 frame`} aria-label={`${label} back 1 frame`} onClick={() => onChange(value - frame)}>‹</button>
      <input value={text} onChange={e => setText(e.target.value)} onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); e.currentTarget.blur() } }}
        onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
        onFocus={e => { if (heldRef.current) e.currentTarget.blur() }}
        inputMode="decimal" aria-label={`${label} time (tap to type, hold for current position)`} title="Tap to type · hold to use the current position"
        style={{ width: `${Math.max(5, text.length + 1)}ch`, padding: '2px 2px', border: 'none', borderBottom: '1px dashed rgba(255,255,255,0.45)', borderRadius: 0, background: 'transparent', color: '#fff', fontSize: 15, fontWeight: 600, textAlign: 'center', fontVariantNumeric: 'tabular-nums', fontFamily: 'inherit' }} />
      <button type="button" style={nudge} title={`${label}: forward 1 frame`} aria-label={`${label} forward 1 frame`} onClick={() => onChange(value + frame)}>›</button>
    </span>
  )
}

// Compact round buttons for the transport row under the scrub bar.
const ROUND_SM = { width: 34, height: 34, padding: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, lineHeight: 1, position: 'relative' }
// The ×2/×3/×4 frame-boost level, tucked on the button's corner.
const BOOST_BADGE = { position: 'absolute', top: -6, right: -6, fontSize: 9, fontWeight: 700, padding: '1px 4px', borderRadius: 8, background: 'rgba(0,0,0,0.75)', color: '#fff', pointerEvents: 'none' }

// Speed picker used in both the new-note and edit-note popups, so the two
// always offer the same options and look the same. Selected = lighter
// see-through grey + white outline, matching the main speed row.
function SectionSpeedPicker({ value, onChange }) {
  return (
    <div>
      <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', marginBottom: 6, textAlign: 'center' }}>Playback speed for this section</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {SPEEDS.map(s => (
          <button key={s} type="button" onClick={() => onChange(s)} className={value === s ? 'view-it-btn view-it-btn-selected' : 'view-it-btn'}
            style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-sans)',
              border: value === s ? '1px solid #fff' : '1px solid rgba(255,255,255,0.3)',
              color: value === s ? '#fff' : 'rgba(255,255,255,0.7)', fontWeight: value === s ? 600 : 400 }}>
            {s === 1 ? '1x' : `${s}x`}
          </button>
        ))}
      </div>
    </div>
  )
}

// 📺 Cast to TV (Nov 2026): Chrome (Android + computer) sends the video to a Chromecast /
// Google TV through the Remote Playback API; Safari (iPhone / iPad / Mac) uses AirPlay.
// The TV fetches the video's own (signed) link, so the app's controls keep driving it.
const CAN_AIRPLAY = typeof window !== 'undefined' && !!window.WebKitPlaybackTargetAvailabilityEvent
const CAN_REMOTE = typeof HTMLMediaElement !== 'undefined' && 'remote' in HTMLMediaElement.prototype
const CAN_CAST = CAN_AIRPLAY || CAN_REMOTE
// the standard Cast icon (screen + signal waves); the screen fills in while casting
function CastIcon({ connected, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ display: 'block' }}>
      {connected && <path d="M19 7H5v1.63c3.96 1.28 7.09 4.41 8.37 8.37H19V7z" />}
      <path d="M21 3H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11z" />
    </svg>
  )
}

// shared between player instances -- see the history handover in the component
const playerHandoff = { open: 0, timer: null }

export default function FightFootagePlayer({ videoUrl, title, footageId, cctvClipId, storagePath, isCoach = false, rotation: initialRotation = 0, onRotationSaved, onTagsSaved, onClose, onNext, onPrev, autoPlay = false, sidewaysCamera = false, viewerName = null, startAt = 0, onClipSwipe, swipeHint, sessionNotes = [], athleteNotes = false, noteMemberId = null, noteStudentId = null }) {
  // athleteNotes (Dec 2026): athletes can add / edit their OWN notes + colour highlights on their session
  // clips (📍); they only ever see their own marks (and coaches see everyone's). noteMemberId = whose note.
  const canNote = isCoach || athleteNotes
  const ownsMarker = m => isCoach || (athleteNotes && !!noteMemberId && m?.created_by === noteMemberId)
  const [showSessNotes, setShowSessNotes] = useState(false)   // 📎 notes the athlete attached to this session
  // 📝 Notes panel (Dec 2026): general notes for this video (not tied to a moment), the notes attached to
  // this session, and every timed note -- in one place. General notes live in video_notes.
  const [notesPanel, setNotesPanel] = useState(false)
  const [videoNotes, setVideoNotes] = useState([])
  const [newVideoNote, setNewVideoNote] = useState('')
  const [editingMarkerVisible, setEditingMarkerVisible] = useState(false)   // 👁 athlete can view this highlight
  const [sendIdx, setSendIdx] = useState(0)                                // 📤 which target the Send pill shows
  // ── CCTV protection: watermark with the viewer's name + time, pause when the app goes to the
  // background, and a view log (who watched which clip, when) ──
  const [wmName, setWmName] = useState('')
  const [wmNow, setWmNow] = useState(() => new Date())
  const [wmPos, setWmPos] = useState([50, 50])
  const viewLogged = useRef(false)
  // The watermark names WHO IS WATCHING (so a screen recording can be traced), not the athlete.
  // viewerName: given by screens that know exactly who's watching (the athlete app passes the
  // selected athlete -- one login can cover a parent and several children). Otherwise the signed-in
  // account's member record, preferring the coach / admin one when the login has several.
  useEffect(() => {
    if (!cctvClipId) return
    let gone = false
    supabase.auth.getUser().then(async ({ data }) => {
      const u = data?.user; if (!u || gone) return
      let nm = (viewerName || '').trim()
      if (!nm) {
        const { data: ms } = await supabase.from('members').select('first_name, last_name, role').eq('auth_id', u.id)
        const staff = (ms || []).find(m => m.role && !['student', 'athlete', 'parent'].includes(String(m.role).toLowerCase()))
        const m = staff || (ms || [])[0]
        nm = m ? `${m.first_name || ''} ${m.last_name || ''}`.trim() : ''
      }
      nm = nm || u.email || 'Viewer'
      if (gone) return
      setWmName(nm)
      // view log (who watched which clip, when) -- written once the name is known (it used to be
      // written before the name loaded, so it often stored the email instead)
      if (!viewLogged.current) {
        viewLogged.current = true
        supabase.from('footage_views').insert({ clip_id: String(cctvClipId), storage_path: storagePath || null, viewer_auth_id: u.id, viewer_name: nm }).then(() => {}, () => {})
      }
    })
    const t = setInterval(() => { setWmNow(new Date()); setWmPos([15 + Math.random() * 70, 15 + Math.random() * 70]) }, 15000)
    const onHide = () => { if (document.hidden) videoRef.current?.pause?.() }
    document.addEventListener('visibilitychange', onHide)
    return () => { gone = true; clearInterval(t); document.removeEventListener('visibilitychange', onHide) }
  }, [cctvClipId, viewerName]) // eslint-disable-line react-hooks/exhaustive-deps
  // Athletes (not coaches): a "don't record" notice before the clip plays -- once per app visit
  const [recNotice, setRecNotice] = useState(() => { if (!cctvClipId || isCoach) return false; try { return sessionStorage.getItem('kc_cctv_rec_notice') !== '1' } catch { return true } })
  const recNoticeRef = useRef(recNotice); recNoticeRef.current = recNotice
  function ackRecNotice() {
    try { sessionStorage.setItem('kc_cctv_rec_notice', '1') } catch { /* private mode */ }
    setRecNotice(false)
    if (autoPlay) videoRef.current?.play?.().catch(() => {})
  }
  const wmText = wmName ? `${wmName} · ${wmNow.toLocaleDateString('en-GB')} ${wmNow.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''
  // onClipSwipe(dir, currentTime): with the controls hidden, swipe left/right = 'next'/'prev' file, up/down = 'camUp'/'camDown'
  // startAt: seconds into the video to start from (e.g. the class start inside a long CCTV recording)
  // Markers can belong to either a View IT fight_footage row or a CCTV
  // clip -- whichever id was actually passed in is "the" source for
  // this whole component. fight_footage_clips (saved/extracted
  // highlight clips, a separate feature from markers) still only
  // supports footageId, since extracting "a clip from a clip" doesn't
  // really apply to CCTV footage the same way.
  const sourceId = footageId || cctvClipId
  const videoRef = useRef(null)
  const wrapperRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const speedRef = useRef(1) // mirrors speed, read inside the rAF loop below to avoid a stale closure
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [videoAspect, setVideoAspect] = useState(16 / 9) // updated once real metadata loads; used to keep overlays aligned to the actual visible video, not the full (possibly letterboxed) screen
  const [isFullscreen, setIsFullscreen] = useState(false)
  // 📐 Measure: jump / sprint / punch speed / punch count on this video. Results are shown
  // to read off (View iT footage isn't tied to one athlete's test results).
  const [castState, setCastState] = useState('disconnected') // disconnected | connecting | connected
  useEffect(() => {
    const r = videoRef.current?.remote
    if (!r) return
    const on = () => setCastState(r.state)
    r.addEventListener('connecting', on); r.addEventListener('connect', on); r.addEventListener('disconnect', on)
    return () => { r.removeEventListener('connecting', on); r.removeEventListener('connect', on); r.removeEventListener('disconnect', on) }
  }, [videoUrl])
  function castToTv() {
    const v = videoRef.current
    if (!v) return
    if (CAN_AIRPLAY && v.webkitShowPlaybackTargetPicker) { v.webkitShowPlaybackTargetPicker(); return }
    v.remote?.prompt().catch(err => {
      if (err?.name === 'AbortError') return // picker closed
      alert(err?.name === 'NotFoundError'
        ? 'No Chromecast or TV found. Check the TV is on and on the same Wi-Fi as this phone.'
        : "This video can't be cast from this browser -- try Chrome, or use Chrome's ⋮ menu → Cast… to show the whole screen.")
    })
  }
  const [tagOpen, setTagOpen] = useState(false) // 🏷 tag athletes + event (coaches, View iT clips)
  const [measureMode, setMeasureMode] = useState(null) // null | 'jump' | 'sprint' | 'punch' | 'timer' | 'count' | 'reps'
  function openMeasure() {
    try { videoRef.current?.pause() } catch { /* */ }
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    setMeasureMode('jump')
  }

  // Rotation: anyone can turn the view; for a coach on a View IT clip it's
  // also saved to fight_footage.rotation so everyone sees it that way up.
  // Saves are debounced so tapping ⟳ three times is one write, not three.
  // Videos without a saved rotation (CCTV clips, athletes' own view) remember it on this device.
  const rotKey = `kc_rot_${footageId || cctvClipId || storagePath || ''}`
  const [rotation, setRotation] = useState(() => {
    if (initialRotation) return normaliseRotation(initialRotation)
    try { return normaliseRotation(Number(localStorage.getItem(rotKey)) || 0) } catch { return 0 }
  })
  const rotationSaveTimerRef = useRef(null)
  const canSaveRotation = isCoach && !!footageId
  function rotateView() {
    const next = normaliseRotation(rotation + 90)
    setRotation(next)
    try { if (next) localStorage.setItem(rotKey, String(next)); else localStorage.removeItem(rotKey) } catch { /* private mode */ }
    if (!canSaveRotation) return
    clearTimeout(rotationSaveTimerRef.current)
    rotationSaveTimerRef.current = setTimeout(async () => {
      const { error } = await supabase.from('fight_footage').update({ rotation: next }).eq('id', footageId)
      if (error) alert('Could not save rotation: ' + error.message)
      else onRotationSaved?.(footageId, next)
    }, 700)
  }
  const { boxAspect, videoStyle } = rotationLayout(rotation, videoAspect)

  // Pushes a history entry when the player opens, so the device/browser
  // back button closes the player first (returning to Media/CCTV/View
  // IT) instead of skipping straight past it to wherever the browser's
  // history was before the player opened -- without this, back could
  // jump all the way out to the app's home screen in one press, since
  // opening the player here doesn't otherwise change the URL at all.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    // Handover: when one player is straight away replaced by another (Study ⏭ / ⏮,
    // auto-play next), the new one takes over the existing history entry. Before, the
    // old one's history.back() arrived as a popstate AFTER the new one was listening,
    // so the new player closed itself and dropped back to the list.
    if (playerHandoff.timer) { clearTimeout(playerHandoff.timer); playerHandoff.timer = null }
    else window.history.pushState({ fightFootagePlayerOpen: true }, '')
    playerHandoff.open += 1
    function handlePopState() {
      onCloseRef.current?.()
    }
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
      playerHandoff.open -= 1
      // If the player is closing for a reason other than the user
      // pressing back (e.g. its own ✕ button), the history entry
      // pushed above is still sitting there unused -- clean it up so
      // a later, unrelated back press doesn't land on a stale entry
      // that does nothing. Deferred a tick so a replacement player can claim it.
      playerHandoff.timer = setTimeout(() => {
        playerHandoff.timer = null
        if (playerHandoff.open === 0 && window.history.state?.fightFootagePlayerOpen) window.history.back()
      }, 0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Controls visibility -- tap the video to show, auto-hides after a
  // few seconds of no interaction. Never hides while actively
  // scrubbing, so dragging the timeline always stays responsive.
  const [controlsVisible, setControlsVisible] = useState(true)
  const controlsVisibleRef = useRef(true) // mirrors the state above so the delayed single-tap check below always reads the live value, not a stale one captured when the timer was set up
  const autoHideTimerRef = useRef(null)
  const scrubbingRef = useRef(false)
  const markerRowRef = useRef(null)

  // Timeline zoom -- lets scrubbing be more precise on longer videos.
  // The visible window re-centres on the current playback position as
  // it plays, but freezes while actively dragging the scrubber so the
  // timeline doesn't shift under your finger mid-drag.
  const [zoomLevel, setZoomLevel] = useState(1)
  const [zoomWindowStart, setZoomWindowStart] = useState(0)

  // Hold-to-slow-mo + save-clip
  const holdTimerRef = useRef(null)
  const isHoldingRef = useRef(false)
  const [isHolding, setIsHolding] = useState(false) // mirrors isHoldingRef, purely so the on-screen banner can actually re-render
  const holdStartRef = useRef(0)
  const holdStartPosRef = useRef({ x: 0, y: 0 })
  const preHoldSpeedRef = useRef(1)
  const isSlowMoClipPendingRef = useRef(false) // true when the currently-open note/highlight popup originated from a slow-mo hold, so saving it should also trim a clip
  const [clips, setClips] = useState([])

  // Markers (highlight/note)
  const [markers, setMarkers] = useState([])
  const [showMarkerChoice, setShowMarkerChoice] = useState(false)
  const [addingNoteText, setAddingNoteText] = useState('') // optional note text, combined with a colour in the same form now
  const [addingSpeed, setAddingSpeed] = useState(1) // playback speed for the new section, same options as the edit popup
  const [selectedColour, setSelectedColour] = useState(HIGHLIGHT_COLOURS[0])
  const colourHoldTimerRef = useRef(null)
  const colourHoldFiredRef = useRef(false)
  const [markerRangeStart, setMarkerRangeStart] = useState(null) // set once "Add marker" is first tapped, awaiting the end point
  const [viewingMarkerNote, setViewingMarkerNote] = useState(null)
  // Crossed-circle toggle by the colour swatches: play at the normal selected
  // speed, ignoring any per-note speed changes (notes/highlights still show).
  const [ignoreNoteSpeeds, setIgnoreNoteSpeeds] = useState(false)
  const ignoreNoteSpeedsRef = useRef(false)
  useEffect(() => { ignoreNoteSpeedsRef.current = ignoreNoteSpeeds }, [ignoreNoteSpeeds])
  // --- Swipe notes on/off + screen recording -----------------------------
  // Swipe up on the video = notes slide up into view; swipe down = they
  // slide away (highlights on the timeline are unaffected). A screen
  // recording captures whatever is showing: the video, plus the note
  // overlay only while notes are on.
  const [notesShown, setNotesShown] = useState(true)
  const notesShownRef = useRef(true)
  useEffect(() => { notesShownRef.current = notesShown }, [notesShown])
  const [notesToast, setNotesToast] = useState(null)
  const notesToastTimerRef = useRef(null)
  const viewingMarkerNoteRef = useRef(null)
  const rotationRef = useRef(0)
  const [recording, setRecording] = useState(false)
  const [recElapsed, setRecElapsed] = useState(0)
  const [recResult, setRecResult] = useState(null) // { blob, url, mime, ext, start, end, seconds }
  const [recNoteText, setRecNoteText] = useState('')
  const [recSaving, setRecSaving] = useState(false)
  const recorderRef = useRef(null)
  const recChunksRef = useRef([])
  const recRafRef = useRef(null)
  const recCanvasRef = useRef(null)
  const recStartTRef = useRef(0)
  const recStartedAtRef = useRef(0)
  const recTickRef = useRef(null)
  const cameraHoldTimerRef = useRef(null)
  const cameraHeldRef = useRef(false)
  // How far up from the video's bottom edge the note bubble sits. In
  // landscape the video fills the screen height, so the bottom control
  // bar covers its lower edge -- this lifts the bubble to just above the
  // bar whenever they overlap (and back down when controls hide).
  const videoBoxRef = useRef(null)
  const bottomBarRef = useRef(null)
  const [noteBottom, setNoteBottom] = useState(16)
  const [colourFilter, setColourFilter] = useState(null) // when set, playback auto-skips to only play sections marked in this colour
  const colourFilterRef = useRef(null) // mirrors colourFilter for the rAF loop

  // Long-press a marker to edit/delete it
  const markerHoldTimerRef = useRef(null)
  const markerHeldRef = useRef(false)
  const [editingMarker, setEditingMarker] = useState(null)
  const [editingMarkerNoteText, setEditingMarkerNoteText] = useState('')
  const [editingMarkerColour, setEditingMarkerColour] = useState(HIGHLIGHT_COLOURS[0])
  // Edited start/end, applied live to the marker (so its block moves on
  // the timeline and its note shows over the new range) and restored from
  // editOriginalRef if the edit is cancelled.
  const [editStart, setEditStart] = useState(0)
  const [editEnd, setEditEnd] = useState(0)
  const editOriginalRef = useRef(null) // { id, start, end }
  const [editingMarkerSpeed, setEditingMarkerSpeed] = useState(1)
  const [editingMarkerClip, setEditingMarkerClip] = useState(null)

  // Photo/freeze-frame markers
  const [frozenPhoto, setFrozenPhoto] = useState(null)
  const frozenPhotoRef = useRef(null)
  const lastTriggeredPhotoIdRef = useRef(null)
  const lastActiveMarkerIdRef = useRef(null)
  const consumedReplayIdsRef = useRef(new Set()) // markers already "played" once this pass -- lets a duplicated section replay once per duplicate, then move on
  const prevTimeForReplayRef = useRef(0)
  const markersRef = useRef([])
  const canvasRef = useRef(null)

  // Filmstrip preview (simple version) -- a row of thumbnail frames
  // generated once via a hidden, separate video element (so generating
  // them never disrupts the actual visible player), used as the scrub
  // track's background. Holding the scrub bar zooms in for more detail,
  // Samsung Gallery style.
  const [filmstrip, setFilmstrip] = useState([]) // [{ t, url }]
  const filmstripVideoRef = useRef(null)
  const filmstripCanvasRef = useRef(null)

  // Double-tap left/right half to skip back/forward


  useEffect(() => { markersRef.current = markers }, [markers])
  useEffect(() => { controlsVisibleRef.current = controlsVisible }, [controlsVisible])
  useEffect(() => { speedRef.current = speed }, [speed])
  useEffect(() => { colourFilterRef.current = colourFilter }, [colourFilter])
  useEffect(() => { frozenPhotoRef.current = frozenPhoto }, [frozenPhoto])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const onMeta = () => { setDuration(v.duration || 0); if (v.videoWidth && v.videoHeight) setVideoAspect(v.videoWidth / v.videoHeight) }
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    v.addEventListener('loadedmetadata', onMeta)
    v.addEventListener('play', onPlay)
    v.addEventListener('pause', onPause)
    return () => {
      v.removeEventListener('loadedmetadata', onMeta)
      v.removeEventListener('play', onPlay)
      v.removeEventListener('pause', onPause)
    }
  }, [])

  // Drives currentTime for the scrubber every frame (~60fps) rather
  // than relying on timeupdate's much coarser (only a few times a
  // second) firing rate -- also runs the photo-marker freeze check
  // here for the same reason: timeupdate's gaps let playback skip
  // right past a marker's timestamp without ever landing inside the
  // narrow detection window, so it often just never triggered at all.
  useEffect(() => {
    let rafId
    function tick() {
      const v = videoRef.current
      if (v) {
        setCurrentTime(v.currentTime)

        // Auto-show whichever highlight/note the current playback
        // position is inside, for as long as it's inside it -- no tap
        // needed, it just tracks along with playback like a subtitle.
        const active = markersRef.current.find(m =>
          m.marker_type !== 'photo' && v.currentTime >= m.start_seconds - 0.05 && v.currentTime <= m.end_seconds
        )
        if ((active?.id || null) !== lastActiveMarkerIdRef.current) {
          lastActiveMarkerIdRef.current = active?.id || null
          setViewingMarkerNote(active || null)
        }

        // A marker can carry its own playback speed (set via the
        // speed-up/slow-down buttons in its edit popup) -- applies for
        // as long as playback is inside that marker's range, then
        // reverts to whatever speed the person had manually selected.
        // Skipped while hold-to-slow-mo is actively engaged, since that
        // gesture already owns the playback rate for its duration.
        if (!isHoldingRef.current) {
          const targetSpeed = (!ignoreNoteSpeedsRef.current && active?.playback_speed && active.playback_speed !== 1) ? active.playback_speed : speedRef.current
          if (Math.abs(v.playbackRate - targetSpeed) > 0.001) v.playbackRate = targetSpeed
        }

        if (!frozenPhotoRef.current && !v.paused) {
          const hit = markersRef.current.find(m =>
            m.marker_type === 'photo' &&
            Math.abs(v.currentTime - m.start_seconds) < 0.15 &&
            lastTriggeredPhotoIdRef.current !== m.id
          )
          if (hit) {
            lastTriggeredPhotoIdRef.current = hit.id
            v.pause()
            setFrozenPhoto(hit)
            setTimeout(() => {
              setFrozenPhoto(null)
              lastTriggeredPhotoIdRef.current = null // allow re-triggering if this point is reached again later (e.g. after seeking back)
              v.play()
            }, (hit.freeze_seconds || 5) * 1000)
          }
        }

        // Colour filter mode: only sections marked in the chosen
        // colour play -- everything else gets skipped forward to the
        // next matching section automatically, like a highlight reel.
        if (colourFilterRef.current && !v.paused && !scrubbingRef.current) {
          const insideFiltered = markersRef.current.some(m =>
            m.marker_type === 'highlight' && m.highlight_color === colourFilterRef.current &&
            v.currentTime >= m.start_seconds && v.currentTime <= m.end_seconds
          )
          if (!insideFiltered) {
            const next = markersRef.current
              .filter(m => m.marker_type === 'highlight' && m.highlight_color === colourFilterRef.current && m.start_seconds > v.currentTime)
              .sort((a, b) => a.start_seconds - b.start_seconds)[0]
            if (next) v.currentTime = next.start_seconds
            else v.pause() // no more matching sections ahead -- reached the end of the reel
          }
        }

        // A duplicated marker (created via the Duplicate button, or two
        // markers that just happen to share the same range) makes that
        // section play twice during normal playback -- once per
        // duplicate. Detected by noticing playback just crossed a
        // marker's end while another, not-yet-played marker covers the
        // exact same range.
        if (!v.paused && !scrubbingRef.current) {
          const prevT = prevTimeForReplayRef.current
          const currT = v.currentTime
          if (currT > prevT) {
            const justEnded = markersRef.current.find(m =>
              m.marker_type !== 'photo' && m.end_seconds > prevT && m.end_seconds <= currT && !consumedReplayIdsRef.current.has(m.id)
            )
            if (justEnded) {
              const duplicate = markersRef.current.find(m2 =>
                m2.id !== justEnded.id && m2.marker_type !== 'photo' &&
                Math.abs(m2.start_seconds - justEnded.start_seconds) < 0.05 && Math.abs(m2.end_seconds - justEnded.end_seconds) < 0.05 &&
                !consumedReplayIdsRef.current.has(m2.id)
              )
              consumedReplayIdsRef.current.add(justEnded.id)
              if (duplicate) v.currentTime = justEnded.start_seconds
            }
          }
          prevTimeForReplayRef.current = currT
        }
      }
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [])

  // If the video element itself ends up in native browser fullscreen
  // (some mobile browsers do this automatically, e.g. on rotation),
  // our custom controls -- which live outside the <video> element --
  // would be left behind and invisible. This redirects that to make
  // the whole wrapper (video + controls together) fullscreen instead,
  // so controls are never lost.
  useEffect(() => {
    function onFullscreenChange() {
      const fsEl = document.fullscreenElement
      setIsFullscreen(!!fsEl)
      if (fsEl && fsEl === videoRef.current && wrapperRef.current) {
        document.exitFullscreen?.().then(() => wrapperRef.current?.requestFullscreen?.().catch(() => {}))
      }
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.()
    } else {
      wrapperRef.current?.requestFullscreen?.().catch(() => {})
    }
  }

  // Holding a colour swatch (instead of a quick tap, which toggles the
  // highlight-reel filter) jumps straight to the next marker of that
  // colour ahead of the current playhead -- wraps back around to the
  // first one of that colour if there isn't a later one, rather than
  // doing nothing once you're past the last one. The note/highlight
  // overlay then shows itself automatically, same as it already does
  // during normal playback, since that's driven purely by the current
  // time matching a marker's range, not by anything this needs to set.
  function jumpToNextMarkerOfColour(colour) {
    const v = videoRef.current
    if (!v) return
    const matches = markersRef.current
      .filter(m => m.marker_type === 'highlight' && m.highlight_color === colour)
      .sort((a, b) => a.start_seconds - b.start_seconds)
    if (matches.length === 0) return
    const next = matches.find(m => m.start_seconds > v.currentTime) || matches[0]
    v.currentTime = next.start_seconds
  }

  function handleColourSwatchPointerDown(colour) {
    colourHoldFiredRef.current = false
    colourHoldTimerRef.current = setTimeout(() => {
      colourHoldFiredRef.current = true
      jumpToNextMarkerOfColour(colour)
    }, VIDEO_HOLD_THRESHOLD_MS)
  }
  function handleColourSwatchPointerUp() {
    clearTimeout(colourHoldTimerRef.current)
  }
  function handleColourSwatchClick(colour) {
    if (colourHoldFiredRef.current) return // hold already jumped to the next marker -- don't also toggle the filter
    setColourFilter(prev => prev === colour ? null : colour)
  }

  useEffect(() => {
    if (!sourceId) return
    loadClipsAndMarkers()
  }, [sourceId])

  useEffect(() => {
    scheduleAutoHide() // controls start visible, but should still fade out on their own if left alone
    return () => clearTimeout(autoHideTimerRef.current)
  }, [])

  // who a new marker belongs to: the athlete being viewed (athlete app), else the signed-in coach
  async function noteAuthor() {
    if (noteMemberId) return { id: noteMemberId }
    const { data: { user } } = await supabase.auth.getUser()
    const { data: member } = await supabase.from('members').select('id').eq('auth_id', user.id).single()
    return member
  }

  async function loadClipsAndMarkers() {
    const [{ data: c }, { data: m }] = await Promise.all([
      footageId ? supabase.from('fight_footage_clips').select('*').eq('source_footage_id', footageId).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
      footageId
        ? supabase.from('fight_footage_markers').select('*').eq('footage_id', footageId).order('start_seconds')
        : supabase.from('fight_footage_markers').select('*').eq('cctv_clip_id', cctvClipId).order('start_seconds'),
    ])
    setClips(c || [])
    // athletes see their own marks + coach marks set to 👁 athlete can view (older marks without the setting stay visible)
    setMarkers((m || []).filter(x => isCoach || x.created_by === noteMemberId || x.visible_to_athlete === true || (!athleteNotes && x.visible_to_athlete == null)))
  }

  function togglePlay() {
    const v = videoRef.current
    if (!v) return
    if (v.paused) v.play(); else v.pause()
  }

  function setPlaybackSpeed(s) {
    setSpeed(s)
    if (videoRef.current) videoRef.current.playbackRate = s
  }

  function step(deltaSeconds) {
    const v = videoRef.current
    if (!v) return
    v.pause()
    v.currentTime = Math.min(Math.max(0, v.currentTime + deltaSeconds), v.duration || 0)
  }

  // Timers for the frame buttons' hold-to-repeat (see startFrameStep).
  const stepRepeatTimerRef = useRef(null)
  const stepRepeatIntervalRef = useRef(null)
  function stopStepRepeat() {
    clearTimeout(stepRepeatTimerRef.current)
    clearInterval(stepRepeatIntervalRef.current)
  }

  // Note-edge skip: jumps to the next/previous start or end of any note
  // block (a photo marker counts as one point). Anything within
  // EDGE_EPSILON of where you are is skipped, so pressing again from an
  // edge moves on to the next one instead of staying put. Holding
  // repeats, edge to edge. Buttons only show when the video has notes.
  const EDGE_EPSILON = 0.08
  function jumpToNoteEdge(dir) {
    const v = videoRef.current
    if (!v) return
    const t = v.currentTime
    const edges = [...new Set(markersRef.current.flatMap(m => m.marker_type === 'photo' ? [m.start_seconds] : [m.start_seconds, m.end_seconds]))]
    const target = dir > 0
      ? edges.filter(e => e > t + EDGE_EPSILON).sort((a, b) => a - b)[0]
      : edges.filter(e => e < t - EDGE_EPSILON).sort((a, b) => b - a)[0]
    if (target === undefined) return // already past the last / before the first edge
    v.pause()
    seekTo(target)
  }
  function startEdgeRepeat(dir) {
    jumpToNoteEdge(dir)
    clearTimeout(stepRepeatTimerRef.current)
    clearInterval(stepRepeatIntervalRef.current)
    stepRepeatTimerRef.current = setTimeout(() => {
      stepRepeatIntervalRef.current = setInterval(() => jumpToNoteEdge(dir), 450)
    }, HOLD_THRESHOLD_MS)
  }

  // Frame buttons: press again quickly (within FRAME_MULTI_PRESS_MS of
  // letting go, same direction) to go up a level; hold on the last press
  // to keep stepping at that level. Each press still steps one frame
  // straight away, so single taps stay precise. Level 1 is the original
  // behaviour (hold = 5 frames/s); level 4 is 3x real time.
  const FRAME_LEVELS = [
    { ms: 200, frames: 1 }, //  5 frames/s
    { ms: 67, frames: 1 },  // 15 frames/s
    { ms: 33, frames: 1 },  // 30 frames/s (real time)
    { ms: 33, frames: 3 },  // 90 frames/s (3x real time)
  ]
  const FRAME_MULTI_PRESS_MS = 350
  const frameTapRef = useRef({ dir: 0, level: 0, lastUp: 0 })
  const frameBoostResetRef = useRef(null)
  const framePressingRef = useRef(false)
  const [frameBoost, setFrameBoost] = useState(null) // { dir, level } while boosted, for the ×N badge

  function startFrameStep(dir) {
    const now = performance.now()
    const prev = frameTapRef.current
    const level = (prev.dir === dir && now - prev.lastUp < FRAME_MULTI_PRESS_MS) ? Math.min(prev.level + 1, FRAME_LEVELS.length) : 1
    frameTapRef.current = { dir, level, lastUp: prev.lastUp }
    framePressingRef.current = true
    clearTimeout(frameBoostResetRef.current)
    setFrameBoost(level > 1 ? { dir, level } : null)

    const { ms, frames } = FRAME_LEVELS[level - 1]
    step(dir * FRAME_SECONDS)
    clearTimeout(stepRepeatTimerRef.current)
    clearInterval(stepRepeatIntervalRef.current)
    // A boosted press is clearly meant to run, so it starts sooner.
    stepRepeatTimerRef.current = setTimeout(() => {
      stepRepeatIntervalRef.current = setInterval(() => step(dir * FRAME_SECONDS * frames), ms)
    }, level === 1 ? HOLD_THRESHOLD_MS : 120)
  }

  function stopFrameStep() {
    if (!framePressingRef.current) return // e.g. mouse just moving off the button, or the leave that follows a touch release
    framePressingRef.current = false
    stopStepRepeat()
    frameTapRef.current.lastUp = performance.now()
    clearTimeout(frameBoostResetRef.current)
    frameBoostResetRef.current = setTimeout(() => setFrameBoost(null), FRAME_MULTI_PRESS_MS + 150)
  }

  function seekTo(t) {
    const v = videoRef.current
    if (!v) return
    v.currentTime = t
    consumedReplayIdsRef.current.clear() // a fresh manual seek means duplicated sections ahead should be free to replay again
  }

  function fmt(t) {
    if (!isFinite(t)) return '0:00'
    const m = Math.floor(t / 60)
    const s = Math.floor(t % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  // --- Controls visibility (tap to show, auto-hide) -------------------
  // Auto-hide removed entirely -- controls now only toggle on an
  // explicit tap, never disappear on their own after a delay. Kept as
  // a no-op function (rather than removing every one of its many call
  // sites throughout this file) so nothing else needs touching.
  function scheduleAutoHide() {
    clearTimeout(autoHideTimerRef.current)
  }

  function showControls() {
    setControlsVisible(true)
  }

  // Tap-to-toggle, handled once for the whole player. Any quick tap that
  // doesn't start on something interactive (button, slider, marker, note
  // being edited, popup, bottom control bar) toggles the controls -- on
  // the video, the black bars around it, or the empty space around the
  // floating buttons alike. Not a tap: moving more than
  // MOVE_CANCEL_THRESHOLD (a swipe), a second finger joining in, or a
  // hold that engaged slow-mo.
  const tapRef = useRef(null) // { id, x, y, multi }
  const gestureWasHoldRef = useRef(false)
  const NO_TOGGLE_SELECTOR = 'button, input, select, textarea, a, label, [data-no-toggle]'

  function handleWrapperPointerDown(e) {
    // The first finger (or the mouse) is always "primary" and starts a
    // fresh gesture -- so a release swallowed by some child can never
    // leave this stuck. Extra fingers just mark the gesture multi-touch.
    if (!e.isPrimary) { if (tapRef.current) tapRef.current.multi = true; return }
    tapRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, multi: false, onControl: !!e.target?.closest?.(NO_TOGGLE_SELECTOR) }
    gestureWasHoldRef.current = false
  }

  function handleWrapperPointerUp(e) {
    const t = tapRef.current
    if (!t || t.id !== e.pointerId) return
    tapRef.current = null
    if (t.multi || gestureWasHoldRef.current) return
    const sdx = e.clientX - t.x, sdy = e.clientY - t.y
    // CCTV (sidewaysCamera): swipe left / right = the other cameras at the same moment -- playing or
    // paused, controls showing or not (not when the swipe starts on a button / the timeline);
    // up / down with the controls hidden = next / previous file on this camera.
    if (onClipSwipe && sidewaysCamera && !t.onControl && !scrubbingRef.current && Math.abs(sdx) > 50 && Math.abs(sdx) > Math.abs(sdy) * 1.3) {
      onClipSwipe(sdx < 0 ? 'camUp' : 'camDown', videoRef.current?.currentTime || 0); return
    }
    if (onClipSwipe && sidewaysCamera && !controlsVisibleRef.current && !scrubbingRef.current && Math.abs(sdy) > 50 && Math.abs(sdy) > Math.abs(sdx) * 1.3) {
      onClipSwipe(sdy < 0 ? 'next' : 'prev', videoRef.current?.currentTime || 0); return
    }
    // Others (e.g. Study), controls hidden: swipe left/right = next/previous file, up/down = other camera
    if (onClipSwipe && !sidewaysCamera && !controlsVisibleRef.current && !scrubbingRef.current && Math.hypot(sdx, sdy) > 50) {
      const ct = videoRef.current?.currentTime || 0
      if (Math.abs(sdx) > Math.abs(sdy) * 1.3) { onClipSwipe(sdx < 0 ? 'next' : 'prev', ct); return }
      if (Math.abs(sdy) > Math.abs(sdx) * 1.3) { onClipSwipe(sdy < 0 ? 'camUp' : 'camDown', ct); return }
    }
    // Vertical swipe (not on a control / the timeline): up = show notes, down = hide notes
    if (Math.abs(sdy) > 50 && Math.abs(sdy) > Math.abs(sdx) * 1.5 && !e.target?.closest?.(NO_TOGGLE_SELECTOR) && !scrubbingRef.current) {
      const show = sdy < 0
      setNotesShown(show)
      flashNotesToast(show ? 'Notes on' : 'Notes off')
      return
    }
    if (Math.hypot(sdx, sdy) > MOVE_CANCEL_THRESHOLD) return
    if (e.target?.closest?.(NO_TOGGLE_SELECTOR)) return
    if (controlsVisibleRef.current) { clearTimeout(autoHideTimerRef.current); setControlsVisible(false) }
    else showControls()
  }

  function handleWrapperPointerCancel(e) {
    if (tapRef.current?.id === e.pointerId) tapRef.current = null
  }

  function handleScrubStart() {
    scrubbingRef.current = true
    clearTimeout(autoHideTimerRef.current) // never hide mid-drag
  }

  function handleScrubEnd() {
    scrubbingRef.current = false
    lastSnapEdgeRef.current = null
    scheduleAutoHide()
  }

  // Soft snap while scrubbing: if the target time lands within SNAP_PX
  // (on screen) of a note block's start or end edge, it jumps to exactly
  // that edge. Dragging further than that pulls it off again, so it
  // guides rather than traps. A tiny buzz on phones each time it catches
  // a new edge. Works at any zoom level, since the threshold is converted
  // from pixels to seconds using the row's current width.
  const SNAP_PX = 12
  const lastSnapEdgeRef = useRef(null)
  function snapToMarkerEdge(t) {
    const width = markerRowRef.current?.getBoundingClientRect().width
    if (!width || !duration || markers.length === 0) return t
    const windowDuration = zoomLevel === 1 ? duration : duration / zoomLevel
    const threshold = (SNAP_PX / width) * windowDuration
    let best = null
    for (const m of markers) {
      const edges = m.marker_type === 'photo' ? [m.start_seconds] : [m.start_seconds, m.end_seconds]
      for (const edge of edges) {
        const d = Math.abs(edge - t)
        if (d <= threshold && (best === null || d < Math.abs(best - t))) best = edge
      }
    }
    if (best === null) { lastSnapEdgeRef.current = null; return t }
    if (lastSnapEdgeRef.current !== best) {
      lastSnapEdgeRef.current = best
      navigator.vibrate?.(8)
    }
    return best
  }

  // Swiping the marker row directly seeks too, exactly like dragging
  // the scrub bar -- both just set currentTime, so they can never
  // drift out of sync with each other.
  // Zoom-aware scrubbing, shared by the marker row and the scrub bar.
  // Dragging is *relative*: time moves by (finger distance / bar width) x
  // the visible window, measured from where you first touched. So at 2x
  // zoom a full-width drag covers half the video, at 8x an eighth -- the
  // more you zoom, the finer the search. (Mapping finger position to time
  // directly doesn't work when zoomed, because the window re-centres on
  // the playhead as it moves, which made the scrub run away.) A tap
  // without dragging still jumps straight to the spot tapped.
  const SCRUB_TAP_PX = 4
  const scrubDragRef = useRef(null) // { id, x0, t0, left, width, winStart, winDuration, moved, fine, wasPlaying }

  // Live drag (Dec 2026, like the phone's own player): the picture follows the finger. Only ONE seek
  // is in flight at a time -- each new finger position waits for the last frame to land ('seeked')
  // and then jumps straight to the latest spot, so seeks never pile up (that pile-up is what made
  // the picture skip about). Playback pauses while dragging and carries on after.
  const scrubSeekRef = useRef({ busy: false, want: null })
  // Phones (Android especially) briefly flash an older frame (the nearest key frame) while a seek is
  // being worked out -- that's the "jumping back" while dragging. So during a drag we show a still
  // copy of each frame only once its seek has fully landed, drawn on a canvas over the video.
  const scrubCanvasRef = useRef(null)
  const [scrubCanvasOn, setScrubCanvasOn] = useState(false)
  function drawScrubFrame() {
    const v = videoRef.current, c = scrubCanvasRef.current
    if (!v || !c || !v.videoWidth) return false
    try {
      if (c.width !== v.videoWidth) c.width = v.videoWidth
      if (c.height !== v.videoHeight) c.height = v.videoHeight
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
      return true
    } catch { return false }
  }
  // The video's frame length, learnt from the frames shown while it plays (falls back to 25 fps,
  // broadcast). Drag targets are snapped to the MIDDLE of a frame: asking for a time right on the
  // edge between two frames lets the phone pick either one, so a slow drag could show frame 10,
  // then 9, then 10 again -- the little jumps back.
  const frameDurRef = useRef(1 / 25)
  useEffect(() => {
    const v = videoRef.current
    if (!v || typeof v.requestVideoFrameCallback !== 'function') return
    let last = null, gaps = [], id, gone = false
    const onFrame = (_now, meta) => {
      if (gone) return
      const mt = meta?.mediaTime
      if (mt != null && last != null && !v.paused && !v.seeking) {
        const d = (mt - last) / (v.playbackRate || 1)
        const raw = mt - last
        if (raw > 0.004 && raw < 0.2 && d > 0) {
          gaps.push(raw); if (gaps.length > 40) gaps.shift()
          if (gaps.length >= 8) {
            const sorted = [...gaps].sort((a, b) => a - b)
            frameDurRef.current = sorted[Math.floor(sorted.length / 2)]
          }
        }
      }
      last = mt
      id = v.requestVideoFrameCallback(onFrame)
    }
    id = v.requestVideoFrameCallback(onFrame)
    return () => { gone = true; try { v.cancelVideoFrameCallback(id) } catch { /* ignore */ } }
  }, [videoUrl])

  function scrubSeek(t) {
    const v = videoRef.current
    if (!v) return
    const q = scrubSeekRef.current
    const fd = frameDurRef.current || 1 / 25
    const idx = Math.floor(t / fd)
    if (idx === q.lastIdx) return               // same frame as last time -- nothing to do
    q.lastIdx = idx
    q.want = Math.min((idx + 0.5) * fd, Math.max(0, (v.duration || Infinity) - 0.001))
    if (q.busy) return
    const go = () => {
      if (q.want == null) { q.busy = false; return }
      const next = q.want; q.want = null; q.busy = true
      v.addEventListener('seeked', () => {
        if (scrubDragRef.current && drawScrubFrame()) setScrubCanvasOn(true)
        go()
      }, { once: true })
      v.currentTime = next
    }
    go()
    // a lost 'seeked' never jams it -- but a slow seek (CCTV: long gaps between key frames) is left to
    // finish; cutting it off with a new one is what made CCTV scrubbing glitch
    clearTimeout(q.safety)
    const guard = () => { if (v.seeking) { q.safety = setTimeout(guard, 400); return } q.busy = false; if (q.want != null) { const w = q.want; q.want = null; q.lastIdx = null; scrubSeek(w) } }
    q.safety = setTimeout(guard, 2500)
  }
  // Dragging is frame-by-frame (Dec 2026). The bar NEVER changes scale (that switching is what made it
  // jump about): instead your finger moves a 'tape' that appears above the bar -- one finger-width of
  // the bar = FINE_WINDOW seconds, ticks every 0.1 s -- so the picture steps frame by frame and the tape
  // slides under your finger. The bar's own dot keeps showing where you are in the whole video.
  // A quick tap still jumps to that spot on the bar.
  const FINE_WINDOW = 4
  const [fineScrub, setFineScrub] = useState(null)   // { t } while dragging
  function handleScrubPointerDown(e) {
    const v = videoRef.current
    const rect = e.currentTarget.getBoundingClientRect()
    if (!v || !rect.width || !duration) return
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    scrubDragRef.current = {
      id: e.pointerId, x0: e.clientX, t0: v.currentTime, left: rect.left, width: rect.width,
      winStart: zoomWindowStart, winDuration: zoomLevel === 1 ? duration : duration / zoomLevel, moved: false,
      fine: true, wasPlaying: !v.paused,
    }
    if (!v.paused) v.pause()
    scrubSeekRef.current.lastIdx = Math.floor(v.currentTime / (frameDurRef.current || 1 / 25))
    if (!v.seeking && drawScrubFrame()) setScrubCanvasOn(true)   // hold the still from the first touch
    handleScrubStart()
  }

  function handleScrubPointerMove(e) {
    const d = scrubDragRef.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x0
    if (!d.moved && Math.abs(dx) < SCRUB_TAP_PX) return
    d.moved = true
    const t = Math.max(0, Math.min(duration, d.t0 + (dx / d.width) * FINE_WINDOW))   // relative: fine steps
    scrubSeek(t)
    setFineScrub({ t })
    consumedReplayIdsRef.current.clear()
  }

  function handleScrubPointerUp(e) {
    const d = scrubDragRef.current
    if (!d || d.id !== e.pointerId) return
    scrubDragRef.current = null
    const pct = Math.max(0, Math.min(1, (e.clientX - d.left) / d.width))
    if (!d.moved) seekTo(snapToMarkerEdge(d.winStart + pct * d.winDuration))   // tap: jump there on the bar
    setFineScrub(null)
    releaseScrubCanvas()
    if (d.wasPlaying) videoRef.current?.play().catch(() => {})
    handleScrubEnd()
  }

  function handleScrubPointerCancel(e) {
    const d = scrubDragRef.current
    if (d?.id !== e.pointerId) return
    scrubDragRef.current = null
    setFineScrub(null)
    releaseScrubCanvas()
    if (d.wasPlaying) videoRef.current?.play().catch(() => {})
    handleScrubEnd()
  }
  // keep the still up until the last seek has landed, then show the live video again
  function releaseScrubCanvas() {
    const v = videoRef.current
    const off = () => setTimeout(() => setScrubCanvasOn(false), 60)
    if (v && (v.seeking || scrubSeekRef.current.busy)) {
      let done = false
      const fin = () => { if (!done && !v.seeking && !scrubSeekRef.current.busy) { done = true; off() } else if (!done) setTimeout(fin, 50) }
      setTimeout(fin, 50); setTimeout(() => { if (!done) { done = true; off() } }, 1500)
    } else off()
  }

  // Generates a simple filmstrip once duration is known -- seeks a
  // separate hidden video element through evenly-spaced points and
  // captures each as a small JPEG. Uses a hidden element rather than
  // the visible one so generating thumbnails never disrupts what's
  // actually playing. Deliberately rough/simple: a handful of frames,
  // not frame-accurate, good enough for "roughly where am I".
  useEffect(() => {
    if (!duration || filmstrip.length > 0) return
    const v = filmstripVideoRef.current
    const canvas = filmstripCanvasRef.current
    if (!v || !canvas) return
    const COUNT = 12
    const points = Array.from({ length: COUNT }, (_, i) => (duration / COUNT) * i)
    let cancelled = false

    async function generate() {
      const results = []
      for (const t of points) {
        if (cancelled) return
        await new Promise(resolve => {
          function onSeeked() {
            v.removeEventListener('seeked', onSeeked)
            try {
              canvas.width = 80
              canvas.height = 45
              canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height)
              results.push({ t, url: canvas.toDataURL('image/jpeg', 0.5) })
            } catch { /* ignore a single failed frame, keep going */ }
            resolve()
          }
          v.addEventListener('seeked', onSeeked)
          v.currentTime = t
        })
      }
      if (!cancelled) setFilmstrip(results)
    }
    generate()
    return () => { cancelled = true }
  }, [duration])

  // Keeps the zoomed timeline window centred on the current playback
  // position -- including while actively scrubbing, so the marker row
  // and playhead visibly move together with the scrub bar in real
  // time rather than staying frozen until you release.
  useEffect(() => {
    if (zoomLevel === 1 || duration === 0) { setZoomWindowStart(0); return }
    const windowDuration = duration / zoomLevel
    setZoomWindowStart(Math.max(0, Math.min(currentTime - windowDuration / 2, duration - windowDuration)))
  }, [currentTime, zoomLevel, duration])


  // --- Hold-to-slow-mo -------------------------------------------------
  // Shared by both the video itself and the play/pause buttons -- a
  // press held past HOLD_THRESHOLD_MS switches into slow motion for as
  // long as it's held, and releasing offers to save that stretch as
  // its own clip, similar to how Samsung's camera/gallery app works.
  function engageHoldSlowMo() {
    const v = videoRef.current
    if (!v) return
    isHoldingRef.current = true
    gestureWasHoldRef.current = true // this gesture is a hold, so releasing it mustn't also toggle controls
    setIsHolding(true)
    clearTimeout(autoHideTimerRef.current) // don't let a stale timer pop controls back up mid-hold
    setControlsVisible(false) // hide the middle overlay so it doesn't block the view during slow-mo
    preHoldSpeedRef.current = speed
    holdStartRef.current = v.currentTime
    v.playbackRate = SLOW_MO_SPEED
    if (v.paused) v.play()
  }

  function releaseHoldSlowMo(skipSavePrompt = false) {
    const v = videoRef.current
    isHoldingRef.current = false
    setIsHolding(false)
    if (v) v.playbackRate = preHoldSpeedRef.current
    setSpeed(preHoldSpeedRef.current)
    const end = v?.currentTime || 0
    const start = holdStartRef.current
    if (!skipSavePrompt && isCoach && end - start >= 0.4) {
      // Instead of a separate save/discard prompt, this now opens the
      // same note/highlight popup used for regular markers -- saving
      // from there both creates the marker AND trims the actual clip
      // (see saveMarker below), so there's only one save flow.
      if (v) v.pause()
      isSlowMoClipPendingRef.current = true
      setMarkerRangeStart(Math.min(start, end))
      setShowMarkerChoice(true)
      showControls()
    } else {
      scheduleAutoHide() // resume the normal countdown now that the hold has ended
    }
  }

  // A fast flick can outrun individual pointermove events (browsers
  // may only deliver a couple during a very quick gesture), so the
  // live movement-cancel check doesn't always get the chance to fire
  // in time. This is a backup: comparing the final release point to
  // where the finger first went down catches it retroactively even if
  // the timer already engaged slow-mo.
  function wasActuallyASwipe(e) {
    const dx = e.clientX - holdStartPosRef.current.x
    const dy = e.clientY - holdStartPosRef.current.y
    return Math.sqrt(dx * dx + dy * dy) > MOVE_CANCEL_THRESHOLD
  }

  // Video gestures: tap toggles controls / double-tap skips / hold
  // slows down (see engage/releaseHoldSlowMo above).
  function handlePointerDown(e) {
    if (!sourceId) return
    // Pointer capture keeps move/up events targeting this element for
    // the whole gesture, regardless of where the finger physically
    // travels -- without it, a swipe that drifts outside the video's
    // own (possibly letterboxed, smaller-than-screen) bounds stops
    // generating move events here entirely, so the movement-cancel
    // check below never gets the chance to actually cancel the hold.
    e.target.setPointerCapture?.(e.pointerId)
    holdStartPosRef.current = { x: e.clientX, y: e.clientY }
    clearTimeout(holdTimerRef.current)
    // Uses its own longer threshold (not the shared HOLD_THRESHOLD_MS
    // used elsewhere) -- a normal tap-to-show/hide-controls tap,
    // especially on a touchscreen, was easily lasting longer than the
    // shorter shared threshold, engaging slow-mo instead of registering
    // as a simple tap, which meant the tap-toggle logic in
    // handlePointerUp never ran and controls never hid.
    holdTimerRef.current = setTimeout(engageHoldSlowMo, VIDEO_HOLD_THRESHOLD_MS)
  }

  // A swipe (finger genuinely moving, not just resting) shouldn't
  // trigger slow-mo just because it happened to last longer than the
  // hold threshold -- cancels the pending hold the moment the pointer
  // moves more than a few pixels from where it first went down. Also
  // covers the case where the finger held still long enough for
  // slow-mo to already engage, and *then* started moving/dragging --
  // that's dragging, not holding, so it exits slow-mo immediately too
  // rather than staying stuck in it for the rest of the gesture.
  function handleVideoPointerMove(e) {
    const dx = e.clientX - holdStartPosRef.current.x
    const dy = e.clientY - holdStartPosRef.current.y
    if (Math.sqrt(dx * dx + dy * dy) <= MOVE_CANCEL_THRESHOLD) return
    clearTimeout(holdTimerRef.current)
    if (isHoldingRef.current) releaseHoldSlowMo()
  }

  function handlePointerUp(e) {
    clearTimeout(holdTimerRef.current)
    // A plain tap is handled by handleWrapperPointerUp (it toggles the
    // controls); this only needs to finish a slow-mo hold.
    if (!isHoldingRef.current) return
    releaseHoldSlowMo(wasActuallyASwipe(e))
  }

  // Play/pause button gestures: a quick press toggles play/pause as
  // normal; holding it does the same slow-mo effect as holding the
  // video itself.
  function handlePlayButtonPointerDown(e) {
    if (!sourceId) return
    e.target.setPointerCapture?.(e.pointerId)
    holdStartPosRef.current = { x: e.clientX, y: e.clientY }
    clearTimeout(holdTimerRef.current)
    // Uses the same longer VIDEO_HOLD_THRESHOLD_MS as tapping the video
    // itself, not the shorter shared HOLD_THRESHOLD_MS -- a normal tap
    // on the play/pause button was intermittently taking long enough
    // to cross that shorter threshold, misfiring as a hold-for-slow-mo
    // gesture instead of a genuine tap, which is exactly why pause
    // wasn't reacting every single time.
    holdTimerRef.current = setTimeout(engageHoldSlowMo, VIDEO_HOLD_THRESHOLD_MS)
  }

  function handlePlayButtonPointerMove(e) {
    const dx = e.clientX - holdStartPosRef.current.x
    const dy = e.clientY - holdStartPosRef.current.y
    if (Math.sqrt(dx * dx + dy * dy) <= MOVE_CANCEL_THRESHOLD) return
    clearTimeout(holdTimerRef.current)
    if (isHoldingRef.current) releaseHoldSlowMo()
  }

  function handlePlayButtonPointerUp(e) {
    clearTimeout(holdTimerRef.current)
    if (!isHoldingRef.current) {
      togglePlay()
      return
    }
    releaseHoldSlowMo(wasActuallyASwipe(e))
  }

  // If a save-clip prompt just sits there ignored (coach moved on to
  // do something else instead of pressing Save or Discard), it
  // auto-discards on its own after a while rather than lingering
  // indefinitely -- nothing gets saved unless Save was actually pressed.
  // Called from saveMarker below when the popup being saved originated
  // from a slow-mo hold -- creates the clip row linked to the new
  // marker's id, then kicks off the actual ffmpeg trim.
  async function saveClipForMarker(marker, start, end) {
    try {
      const { data: newClip, error: insertErr } = await supabase.from('fight_footage_clips').insert({
        source_footage_id: footageId,
        marker_id: marker.id,
        start_seconds: start,
        end_seconds: end,
        playback_speed: SLOW_MO_SPEED,
        status: 'processing',
      }).select().single()
      if (insertErr) throw insertErr
      setClips(prev => [newClip, ...prev])

      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      const res = await fetch('/.netlify/functions/trim-footage-clip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ clip_id: newClip.id, source_storage_path: storagePath, start_seconds: start, end_seconds: end }),
      })
      const result = await res.json()
      if (result.error) throw new Error(result.error)
      loadClipsAndMarkers() // refresh to pick up 'ready' status
    } catch (err) {
      alert('Could not save clip: ' + err.message)
      loadClipsAndMarkers()
    }
  }

  async function openClip(clip) {
    if (clip.status !== 'ready') { alert(`This clip is still ${clip.status}.`); return }
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData?.session?.access_token
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fight-footage-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ mode: 'read_clip', clip_id: clip.id }),
    })
    const data = await res.json()
    if (data.error) { alert("Couldn't open this clip: " + data.error); return }
    window.open(data.url, '_blank')
  }

  // --- Markers -----------------------------------------------------
  // Two-tap flow: first tap on "Add marker" sets the start point and
  // waits; the button then reads "End marker here" -- tapping again
  // captures the end point and opens the Highlight/Note choice for
  // that whole span.
  // Guards against a genuine race: setting markerRangeStart below also
  // swaps the visible button from Add marker to End marker, which can
  // happen while a finger is still technically mid-release -- the
  // browser's separate, slightly-delayed native "click" event (fired
  // after pointerUp, once React has already re-rendered) then lands on
  // that NEW button instead of the one actually pressed, firing this
  // same function again immediately and jumping straight to the popup
  // on what was really only ever one single tap. A genuine second tap
  // takes noticeably longer than this to actually happen, so anything
  // arriving within this window is treated as that same phantom click.
  const MARKER_BUTTON_SWAP_GUARD_MS = 400
  const markerButtonSwappedAtRef = useRef(0)

  function handleMarkerButtonPress() {
    videoRef.current?.pause()
    if (markerRangeStart === null) {
      setMarkerRangeStart(currentTime)
      markerButtonSwappedAtRef.current = Date.now()
    } else {
      if (Date.now() - markerButtonSwappedAtRef.current < MARKER_BUTTON_SWAP_GUARD_MS) return
      setShowMarkerChoice(true)
    }
  }

  // Alternative to the two-tap flow above: hold the button instead --
  // the video plays at normal speed for as long as it's held, and
  // releasing pauses it and opens the same Highlight/Note choice,
  // using the whole held stretch as the marker's range. Uses its own,
  // longer threshold (not the shared HOLD_THRESHOLD_MS used elsewhere)
  // because a normal tap -- especially on a touchscreen, where a
  // finger naturally lingers a bit -- was easily exceeding the shorter
  // shared threshold and accidentally triggering this hold path,
  // skipping straight to the popup instead of the intended two-tap flow.
  const ADD_MARKER_HOLD_THRESHOLD_MS = 450
  const addMarkerHoldTimerRef = useRef(null)
  const addMarkerHoldEngagedRef = useRef(false)

  function handleAddMarkerButtonPointerDown() {
    clearTimeout(addMarkerHoldTimerRef.current)
    addMarkerHoldTimerRef.current = setTimeout(() => {
      const v = videoRef.current
      if (!v) return
      addMarkerHoldEngagedRef.current = true
      setMarkerRangeStart(v.currentTime)
      if (v.paused) v.play()
    }, ADD_MARKER_HOLD_THRESHOLD_MS)
  }

  function handleAddMarkerButtonPointerUp() {
    clearTimeout(addMarkerHoldTimerRef.current)
    if (addMarkerHoldEngagedRef.current) {
      addMarkerHoldEngagedRef.current = false
      videoRef.current?.pause()
      setShowMarkerChoice(true)
    } else {
      handleMarkerButtonPress() // was just a normal press -- falls back to the existing two-tap flow
    }
  }

  function cancelMarkerRange() {
    setMarkerRangeStart(null)
    setShowMarkerChoice(false)
    setAddingNoteText('')
    setAddingSpeed(1)
    setSelectedColour(HIGHLIGHT_COLOURS[0])
    isSlowMoClipPendingRef.current = false // discarding a slow-mo-triggered popup shouldn't leave the flag armed for some future, unrelated marker save
  }

  // Captures the exact current video frame as a still image (via a
  // hidden canvas) and saves it as a "photo" marker -- during normal
  // playback later, reaching this point pauses on that frame for
  // freeze_seconds (defaulting to 5) before continuing automatically.
  useEffect(() => { viewingMarkerNoteRef.current = viewingMarkerNote }, [viewingMarkerNote])
  useEffect(() => { rotationRef.current = rotation }, [rotation])
  useEffect(() => () => { cancelAnimationFrame(recRafRef.current); clearInterval(recTickRef.current); try { recorderRef.current?.stop() } catch { /* already stopped */ } }, [])

  function flashNotesToast(text) {
    setNotesToast(text)
    clearTimeout(notesToastTimerRef.current)
    notesToastTimerRef.current = setTimeout(() => setNotesToast(null), 1200)
  }

  function pickRecordingMime() {
    if (typeof MediaRecorder === 'undefined') return null
    const options = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    return options.find(m => { try { return MediaRecorder.isTypeSupported(m) } catch { return false } }) || ''
  }

  // Draws the note box the viewer is seeing into the recording frame.
  function drawNoteOnCanvas(ctx, m, w, h) {
    const text = m.note_text ? `📝 ${m.note_text}` : '⭐ Highlight'
    const fs = Math.max(16, Math.round(h * 0.034))
    ctx.font = `600 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`
    const pad = Math.round(fs * 0.7), margin = Math.round(fs * 1.1), maxW = w - margin * 2 - pad * 2
    const words = text.split(/\s+/), lines = []
    let line = ''
    for (const word of words) {
      const test = line ? `${line} ${word}` : word
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word } else line = test
    }
    if (line) lines.push(line)
    const lh = Math.round(fs * 1.3), boxH = lines.length * lh + pad * 2
    const x = margin, y = h - margin - boxH
    ctx.fillStyle = hexToRgba(m.highlight_color || '#000000', 0.62)
    const r = Math.round(fs * 0.5)
    ctx.beginPath()
    ctx.moveTo(x + r, y); ctx.arcTo(x + w - margin * 2, y, x + w - margin * 2, y + boxH, r); ctx.arcTo(x + w - margin * 2, y + boxH, x, y + boxH, r)
    ctx.arcTo(x, y + boxH, x, y, r); ctx.arcTo(x, y, x + w - margin * 2, y, r); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, x + pad, y + pad + i * lh))
  }

  function startScreenRecording() {
    const v = videoRef.current
    if (!v || recording) return
    const mime = pickRecordingMime()
    const canvas = recCanvasRef.current || (recCanvasRef.current = document.createElement('canvas'))
    if (mime === null || !canvas.captureStream) { alert('Screen recording is not supported on this browser.'); return }
    try {
      drawRotatedFrame(v, canvas, rotationRef.current)
      const stream = canvas.captureStream(30)
      try {
        const vs = v.captureStream?.() || v.mozCaptureStream?.()
        vs?.getAudioTracks().forEach(t => stream.addTrack(t))
      } catch { /* no audio track available -- video only */ }
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 }) : new MediaRecorder(stream)
      recChunksRef.current = []
      rec.ondataavailable = e => { if (e.data?.size) recChunksRef.current.push(e.data) }
      rec.onstop = () => {
        cancelAnimationFrame(recRafRef.current)
        clearInterval(recTickRef.current)
        stream.getTracks().forEach(t => t.stop())
        const type = rec.mimeType || mime || 'video/webm'
        const blob = new Blob(recChunksRef.current, { type })
        const endT = videoRef.current?.currentTime ?? recStartTRef.current
        const start = Math.min(recStartTRef.current, endT), end = Math.max(recStartTRef.current, endT)
        setRecording(false)
        if (!blob.size) { alert('Nothing was recorded.'); return }
        setRecNoteText('')
        setRecResult({ blob, url: URL.createObjectURL(blob), mime: type, ext: type.includes('mp4') ? 'mp4' : 'webm',
          start, end: Math.max(end, start + 0.1), seconds: Math.round((Date.now() - recStartedAtRef.current) / 1000) })
      }
      const loop = () => {
        const vid = videoRef.current
        if (vid && vid.videoWidth) {
          drawRotatedFrame(vid, canvas, rotationRef.current)
          const m = viewingMarkerNoteRef.current
          if (notesShownRef.current && m) drawNoteOnCanvas(canvas.getContext('2d'), m, canvas.width, canvas.height)
        }
        recRafRef.current = requestAnimationFrame(loop)
      }
      loop()
      recStartTRef.current = v.currentTime
      recStartedAtRef.current = Date.now()
      setRecElapsed(0)
      recTickRef.current = setInterval(() => setRecElapsed(Math.round((Date.now() - recStartedAtRef.current) / 1000)), 500)
      rec.start(1000)
      recorderRef.current = rec
      setRecording(true)
      navigator.vibrate?.(30)
      if (v.paused) v.play().catch(() => {})
    } catch (err) {
      alert('Could not start recording: ' + err.message)
    }
  }

  function stopScreenRecording() {
    const rec = recorderRef.current
    if (rec && rec.state !== 'inactive') rec.stop()
    recorderRef.current = null
  }

  function discardRecording() {
    if (recResult?.url) URL.revokeObjectURL(recResult.url)
    setRecResult(null)
  }

  async function exportRecording() {
    if (!recResult) return
    const name = `${(title || 'fight-footage').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-rec-${Date.now()}.${recResult.ext}`
    const file = new File([recResult.blob], name, { type: recResult.mime })
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: title || 'Screen recording' }); return }
    } catch (err) { if (err?.name === 'AbortError') return }
    const a = document.createElement('a')
    a.href = recResult.url; a.download = name
    document.body.appendChild(a); a.click(); a.remove()
  }

  // Saves the recording as a note: a highlight marker over the part of the
  // footage that was recorded, with the recording attached as its clip.
  async function saveRecordingAsNote() {
    if (!recResult || !footageId) return
    setRecSaving(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fight-footage-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ mode: 'upload', file_name: `screen-rec-${Date.now()}.${recResult.ext}` }),
      })
      const up = await res.json()
      if (up.error || !up.upload_url) throw new Error(up.error || 'no upload URL')
      const put = await fetch(up.upload_url, { method: 'PUT', headers: { 'Content-Type': recResult.mime }, body: recResult.blob })
      if (!put.ok) throw new Error(`upload failed (${put.status})`)

      const member = await noteAuthor()
      const { data: newMarker, error: mErr } = await supabase.from('fight_footage_markers').insert({
        footage_id: footageId,
        start_seconds: recResult.start,
        end_seconds: recResult.end,
        marker_type: 'highlight',
        note_text: recNoteText.trim() || '🎥 Screen recording',
        highlight_color: selectedColour,
        playback_speed: 1,
        created_by: member?.id || null,
      }).select().single()
      if (mErr) throw mErr
      setMarkers(prev => [...prev, newMarker].sort((a, b) => a.start_seconds - b.start_seconds))
      const { data: newClip, error: cErr } = await supabase.from('fight_footage_clips').insert({
        source_footage_id: footageId,
        marker_id: newMarker.id,
        start_seconds: recResult.start,
        end_seconds: recResult.end,
        playback_speed: 1,
        status: 'ready',
        storage_path: up.storage_path,
      }).select().single()
      if (cErr) throw cErr
      setClips(prev => [newClip, ...prev])
      discardRecording()
    } catch (err) {
      alert('Could not save the recording as a note: ' + err.message)
    } finally {
      setRecSaving(false)
    }
  }

  function handleCameraPointerDown(e) {
    e.stopPropagation()
    cameraHeldRef.current = false
    clearTimeout(cameraHoldTimerRef.current)
    if (recording) return
    cameraHoldTimerRef.current = setTimeout(() => { cameraHeldRef.current = true; startScreenRecording() }, 600)
  }
  function handleCameraPointerEnd() { clearTimeout(cameraHoldTimerRef.current) }
  function handleCameraClick(e) {
    e.stopPropagation()
    if (cameraHeldRef.current) { cameraHeldRef.current = false; return } // that press started a recording
    if (recording) { stopScreenRecording(); return }
    capturePhotoMarker()
  }

  async function capturePhotoMarker() {
    const v = videoRef.current
    if (!v) return
    v.pause()
    try {
      const canvas = canvasRef.current
      drawRotatedFrame(v, canvas, rotation)
      const photoDataUrl = canvas.toDataURL('image/jpeg', 0.7)

      const member = await noteAuthor()
      const { data: newMarker, error } = await supabase.from('fight_footage_markers').insert({
        ...(footageId ? { footage_id: footageId } : { cctv_clip_id: cctvClipId }),
        start_seconds: currentTime,
        end_seconds: currentTime,
        marker_type: 'photo',
        photo_data_url: photoDataUrl,
        freeze_seconds: 5,
        created_by: member?.id || null,
      }).select().single()
      if (error) throw error
      if (newMarker) setMarkers(prev => [...prev, newMarker].sort((a, b) => a.start_seconds - b.start_seconds))
    } catch (err) {
      alert('Could not capture photo: ' + err.message)
    }
  }

  async function saveMarker() {
    const start = Math.min(markerRangeStart, currentTime)
    const end = Math.max(markerRangeStart, currentTime)
    const member = await noteAuthor()
    const { data: newMarker } = await supabase.from('fight_footage_markers').insert({
      ...(footageId ? { footage_id: footageId } : { cctv_clip_id: cctvClipId }),
      start_seconds: start,
      end_seconds: end,
      marker_type: 'highlight',
      note_text: addingNoteText?.trim() || null,
      highlight_color: selectedColour,
      playback_speed: addingSpeed,
      created_by: member?.id || null,
    }).select().single()
    if (newMarker) setMarkers(prev => [...prev, newMarker].sort((a, b) => a.start_seconds - b.start_seconds))

    // Saving an extracted highlight clip is a footage-only feature --
    // fight_footage_clips has no CCTV equivalent, so this step is
    // simply skipped for a CCTV marker rather than erroring; the
    // marker/note itself is still saved fine either way.
    if (isSlowMoClipPendingRef.current && newMarker && footageId) {
      isSlowMoClipPendingRef.current = false
      saveClipForMarker(newMarker, start, end)
    }

    setShowMarkerChoice(false)
    setAddingNoteText('')
    setAddingSpeed(1)
    setSelectedColour(HIGHLIGHT_COLOURS[0])
    setMarkerRangeStart(null)
  }

  // Long-press a marker bar to edit/delete it; a quick tap keeps the
  // existing behaviour (seek there, show its note if it has one).
  // (Swipe-up used to also open the editor here, but removed -- it was
  // triggering slow-mo unintentionally. Long-press alone covers this.)

  function openMarkerEditor(m) {
    markerHeldRef.current = true
    clearTimeout(markerHoldTimerRef.current)
    setEditingMarker(m)
    setEditingMarkerNoteText(m.note_text || '')
    setEditingMarkerColour(m.highlight_color || HIGHLIGHT_COLOURS[0])
    setEditingMarkerSpeed(m.playback_speed || 1)
    setEditingMarkerVisible(!!m.visible_to_athlete)
    setEditingMarkerClip(clips.find(c => c.marker_id === m.id) || null)
    setEditStart(m.start_seconds)
    setEditEnd(m.end_seconds)
    editOriginalRef.current = { id: m.id, start: m.start_seconds, end: m.end_seconds }
  }

  const MIN_SECTION_SECONDS = 0.1
  function setMarkerTimesLocally(id, start, end) {
    setMarkers(prev => prev.map(x => x.id === id ? { ...x, start_seconds: start, end_seconds: end } : x).sort((a, b) => a.start_seconds - b.start_seconds))
    // keep the on-video note/highlight overlay in step with the edited times
    setViewingMarkerNote(v => v?.id === id ? { ...v, start_seconds: start, end_seconds: end } : v)
  }

  // which: 'start' | 'end'. Keeps times inside the video, keeps end at
  // least MIN_SECTION_SECONDS after start (a photo marker is one instant,
  // so start and end move together), and seeks to the edge being edited
  // so the frame is visible behind the popup.
  function applyEditTime(which, t) {
    const m = editingMarker
    if (!m) return
    const max = duration || videoRef.current?.duration || 0
    let start = editStart, end = editEnd
    if (m.marker_type === 'photo') {
      start = end = Math.max(0, Math.min(max, t))
    } else if (which === 'start') {
      start = Math.max(0, Math.min(t, end - MIN_SECTION_SECONDS))
    } else {
      end = Math.min(max, Math.max(t, start + MIN_SECTION_SECONDS))
    }
    setEditStart(start)
    setEditEnd(end)
    setMarkerTimesLocally(m.id, start, end)
    const v = videoRef.current
    if (v) { v.pause(); seekTo(which === 'end' ? end : start) }
  }

  // Closing without saving puts the block back where it was.
  function closeMarkerEditor() {
    const o = editOriginalRef.current
    if (o) setMarkerTimesLocally(o.id, o.start, o.end)
    editOriginalRef.current = null
    setEditingMarker(null)
  }

  function handleMarkerPointerDown(m) {
    markerHeldRef.current = false
    clearTimeout(markerHoldTimerRef.current)
    if (!ownsMarker(m)) return   // athletes can only edit their own notes
    markerHoldTimerRef.current = setTimeout(() => openMarkerEditor(m), HOLD_THRESHOLD_MS)
  }

  function handleMarkerPointerUp(m) {
    clearTimeout(markerHoldTimerRef.current)
    if (markerHeldRef.current) return // long-press already handled it
    seekTo(m.start_seconds)
    // Show the note immediately rather than waiting for the playback loop
    // to notice -- a paused seek can land a hair before start_seconds, in
    // which case the loop wouldn't count it as "inside" the section.
    if (m.marker_type !== 'photo') {
      lastActiveMarkerIdRef.current = m.id
      setViewingMarkerNote(m)
    }
  }

  async function deleteMarker(m) {
    await supabase.from('fight_footage_markers').delete().eq('id', m.id)
    setMarkers(prev => prev.filter(x => x.id !== m.id))
    setEditingMarker(null)
  }

  async function duplicateMarker(m) {
    closeMarkerEditor() // any unsaved time edits are dropped; the copy is of the saved marker
    const member = await noteAuthor()
    const { data: copy } = await supabase.from('fight_footage_markers').insert({
      ...(footageId ? { footage_id: footageId } : { cctv_clip_id: cctvClipId }),
      start_seconds: m.start_seconds,
      end_seconds: m.end_seconds,
      marker_type: m.marker_type,
      note_text: m.note_text,
      highlight_color: m.highlight_color,
      playback_speed: m.playback_speed,
      created_by: member?.id || null,
    }).select().single()
    if (copy) setMarkers(prev => [...prev, copy].sort((a, b) => a.start_seconds - b.start_seconds))
    setEditingMarker(null)
  }

  // Note text, highlight colour, and this section's own playback
  // speed all save together now, rather than as separate edit paths.
  // ── 📝 general notes for this video ──
  useEffect(() => {
    if (!sourceId) return
    let gone = false
    const col = footageId ? 'footage_id' : 'cctv_clip_id'
    supabase.from('video_notes').select('*').eq(col, sourceId).order('created_at', { ascending: true })
      .then(({ data }) => { if (!gone) setVideoNotes((data || []).filter(n => isCoach || n.visible_to_athlete || n.created_by === noteMemberId)) }, () => {})
    return () => { gone = true }
  }, [sourceId])
  async function addVideoNote() {
    const text = newVideoNote.trim()
    if (!text) return
    const member = await noteAuthor()
    const row = { note_text: text, created_by: member?.id || null, visible_to_athlete: false, ...(footageId ? { footage_id: footageId } : { cctv_clip_id: cctvClipId }) }
    const { data, error } = await supabase.from('video_notes').insert(row).select().single()
    if (error) { alert(/video_notes/.test(error.message) ? 'General notes need supabase_video_notes.sql run first.' : 'Could not save: ' + error.message); return }
    setVideoNotes(v => [...v, data]); setNewVideoNote('')
  }
  async function toggleVideoNoteView(n) {
    const { error } = await supabase.from('video_notes').update({ visible_to_athlete: !n.visible_to_athlete }).eq('id', n.id)
    if (error) { alert(error.message); return }
    setVideoNotes(v => v.map(x => x.id === n.id ? { ...x, visible_to_athlete: !n.visible_to_athlete } : x))
  }
  async function deleteVideoNote(n) {
    if (!confirm('Delete this note?')) return
    const { error } = await supabase.from('video_notes').delete().eq('id', n.id)
    if (error) { alert(error.message); return }
    setVideoNotes(v => v.filter(x => x.id !== n.id))
  }

  // ── 📤 Send a note to the athlete's Notes / a PDP box / Opponents (coaches, when the player knows the athlete) ──
  const SEND_TARGETS = [
    { label: 'Notes', kind: 'notes' },
    { label: 'Opponents', kind: 'opponent' },
    { label: 'PDP · Winning ways', kind: 'pdp', key: 'winning_ways' },
    { label: 'PDP · Techniques', kind: 'pdp', key: 'winning_techniques' },
    { label: 'PDP · Losing ways', kind: 'pdp', key: 'losing_ways' },
    { label: 'PDP · Mentality', kind: 'pdp', key: 'psychology_notes' },
    { label: 'PDP · Technical', kind: 'pdp', key: 'tech_notes' },
    { label: 'PDP · Tactical', kind: 'pdp', key: 'tact_notes' },
    { label: 'PDP · Physical', kind: 'pdp', key: 'physical_notes' },
  ]
  const canSend = isCoach && !!noteStudentId
  async function sendNoteTo(target, text, at = null) {
    const body = String(text || '').trim()
    if (!body) { alert('Write the note first.'); return }
    const where = `📹 ${title || 'Video'}${at != null ? ` @ ${fmt(at)}` : ''}`
    if (target.kind === 'notes') {
      const { error } = await supabase.from('athlete_notes_log').insert({ student_id: noteStudentId, note_text: `${body}\n${where}`, author_role: 'coach', visible_to_athlete: false })
      if (error) { alert('Could not send: ' + error.message); return }
    } else if (target.kind === 'opponent') {
      const guess = (String(title || '').match(/^(?:.*? – )?(.+?)\s+(?:v|vs|V)\s+/) || [])[1] || ''
      const name = prompt('Which opponent is this note about?', guess.replace(/\s*\([A-Za-z]{2,3}\).*$/, '').trim())
      if (!name || !name.trim()) return
      const member = await noteAuthor()
      const { error } = await supabase.from('opponent_notes').insert({ student_id: noteStudentId, opponent_name: name.trim(), note_text: `${body}\n${where}`, author_role: 'coach', author_member_id: member?.id || null, is_shared: false })
      if (error) { alert('Could not send: ' + error.message); return }
    } else {
      const { data: ap, error: e1 } = await supabase.from('athlete_profiles').select('pdp_notes').eq('student_id', noteStudentId).maybeSingle()
      if (e1) { alert('Could not send: ' + e1.message); return }
      const pdp = ap?.pdp_notes || {}
      const cur = pdp[target.key] || []
      if (cur.includes(body)) { alert('Already in ' + target.label); return }
      const { error } = await supabase.from('athlete_profiles').upsert({ student_id: noteStudentId, pdp_notes: { ...pdp, [target.key]: [...cur, body] } }, { onConflict: 'student_id' })
      if (error) { alert('Could not send: ' + error.message); return }
    }
    setNotesToast(`📤 Sent to ${target.label}`); setTimeout(() => setNotesToast(null), 1800)
  }

  async function saveMarkerEdits(m, colour, playbackSpeed) {
    const updates = { note_text: editingMarkerNoteText.trim() || null, highlight_color: colour, playback_speed: playbackSpeed, start_seconds: editStart, end_seconds: editEnd,
      ...(isCoach ? { visible_to_athlete: editingMarkerVisible } : {}) }
    let { error } = await supabase.from('fight_footage_markers').update(updates).eq('id', m.id)
    if (error && /visible_to_athlete/.test(error.message)) {   // the 👁 setting needs supabase_video_notes.sql -- save the rest
      delete updates.visible_to_athlete
      ;({ error } = await supabase.from('fight_footage_markers').update(updates).eq('id', m.id))
    }
    if (error) { alert('Could not save marker: ' + error.message); return }
    setMarkers(prev => prev.map(x => x.id === m.id ? { ...x, ...updates } : x).sort((a, b) => a.start_seconds - b.start_seconds))
    // The note overlay may be showing the pre-edit copy of this marker.
    setViewingMarkerNote(v => v?.id === m.id ? { ...v, ...updates } : v)
    editOriginalRef.current = null
    setEditingMarker(null)
  }

  useEffect(() => {
    function measure() {
      const box = videoBoxRef.current?.getBoundingClientRect()
      if (!box) return
      let b = 16
      const bar = controlsVisible ? bottomBarRef.current?.getBoundingClientRect() : null
      if (bar) {
        const overlap = box.bottom - bar.top
        if (overlap > 0) b = overlap + 10
      }
      setNoteBottom(Math.max(16, Math.min(b, box.height - 56))) // never pushed out of the top of the video
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro) { if (videoBoxRef.current) ro.observe(videoBoxRef.current); if (bottomBarRef.current) ro.observe(bottomBarRef.current) }
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('orientationchange', measure) }
  }, [controlsVisible, viewingMarkerNote, rotation, videoAspect, isFullscreen])

  return (
    <div ref={wrapperRef} style={{
      position: 'fixed', inset: 0, background: '#000', zIndex: 200,
      userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none', overscrollBehavior: 'none',
    }}
      onContextMenu={e => e.preventDefault()}
      onPointerDown={handleWrapperPointerDown}
      onPointerUp={handleWrapperPointerUp}
      onPointerCancel={handleWrapperPointerCancel}>
      {/* Video always fills the entire player, full stop -- every
          control (top bar, middle overlay, bottom bar) floats on top
          of it as an absolute overlay instead of taking its own layout
          space, so nothing about the video's own size ever changes
          depending on whether controls happen to be showing. */}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
>
        {/* This inner box exactly matches the video's own rendered
            bounds (same aspect ratio, fit within the available space)
            -- in portrait, a landscape video is letterboxed with black
            bars above/below, and without this, overlays like the note
            below would end up positioned against the full screen and
            appear to float in that black bar rather than sitting
            against the actual visible video image. */}
        {/* When rotated, the box gets an explicit size (the video inside
            is absolutely positioned, so it can't size the box itself). */}
        <div ref={videoBoxRef} style={rotation === 0
          ? { position: 'relative', maxWidth: '100%', maxHeight: '100%', aspectRatio: videoAspect }
          : { position: 'relative', width: `min(100%, calc(100dvh * ${boxAspect}))`, aspectRatio: boxAspect, overflow: 'hidden' }}>
          <video
            ref={videoRef}
            src={videoUrl}
            x-webkit-airplay="allow"
            crossOrigin="anonymous"
            onLoadedMetadata={e => {
              if (startAt > 0 && startAt < (e.currentTarget.duration || Infinity)) e.currentTarget.currentTime = startAt
              if (autoPlay && !recNoticeRef.current) e.currentTarget.play().catch(() => { /* browser blocked autoplay -- tap ▶ */ })
            }}
            // onNext (e.g. Study playlist): when a video finishes, the next one starts by itself
            onEnded={() => { if (onNext) onNext() }}
            // not until the athlete has seen the "don't record" notice
            onPlay={e => {
              if (recNoticeRef.current) { e.currentTarget.pause(); return }
            }}
            style={videoStyle}
            playsInline
            webkit-playsinline="true"
            disablePictureInPicture
            controlsList="nofullscreen noremoteplayback nodownload"
            onContextMenu={e => { if (cctvClipId) e.preventDefault() }}
            onPointerDown={handlePointerDown}
            onPointerMove={handleVideoPointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => { if (isHoldingRef.current) handlePointerUp({ clientX: 0 }) }}
          />
          <canvas ref={scrubCanvasRef} aria-hidden="true"
            style={{ position: 'absolute', top: 0, left: 0, ...videoStyle, objectFit: 'contain', pointerEvents: 'none', visibility: scrubCanvasOn ? 'visible' : 'hidden' }} />
          {cctvClipId && wmText && (
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 3 }}>
              <div style={{ position: 'absolute', left: `${wmPos[0]}%`, top: `${wmPos[1]}%`, transform: 'translate(-50%, -50%) rotate(-18deg)', whiteSpace: 'nowrap',
                fontSize: 'clamp(11px, 2.6vw, 18px)', fontWeight: 700, color: 'rgba(255,255,255,0.22)', textShadow: '0 0 2px rgba(0,0,0,0.5)', transition: 'left 2s linear, top 2s linear', fontFamily: 'sans-serif' }}>
                {wmText}
              </div>
              <div style={{ position: 'absolute', right: 8, bottom: 8, fontSize: 10, color: 'rgba(255,255,255,0.35)', fontFamily: 'sans-serif' }}>{wmText}</div>
              {/* athletes: extra diagonal rows across the whole picture (shift a little every 15 s) so no part is clear */}
              {!isCoach && [0, 1, 2, 3, 4, 5].map(i => (
                <div key={i} style={{ position: 'absolute', left: '-25%', width: '150%', top: `${4 + i * 17 + (wmPos[1] % 8)}%`, transform: 'rotate(-18deg)', whiteSpace: 'nowrap', overflow: 'hidden',
                  fontSize: 'clamp(10px, 2vw, 14px)', fontWeight: 700, color: 'rgba(255,255,255,0.13)', textShadow: '0 0 2px rgba(0,0,0,0.35)', fontFamily: 'sans-serif', textIndent: `${(i * 23 + wmPos[0]) % 40}%`, transition: 'top 2s linear' }}>
                  {Array.from({ length: 6 }, () => wmText).join('      ')}
                </div>
              ))}
            </div>
          )}
          {frozenPhoto && (
            <div style={{ position: 'absolute', inset: 0, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <img src={frozenPhoto.photo_data_url} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
              <div style={{ position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', background: '#378ADD', color: '#fff', fontSize: 12, fontWeight: 700, padding: '4px 12px', borderRadius: 20 }}>
                📷 Photo — resuming shortly
              </div>
            </div>
          )}
          {isHolding && (
            <div style={{ position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', background: '#EF9F27', color: '#111', fontSize: 12, fontWeight: 700, padding: '4px 12px', borderRadius: 20 }}>
              🐢 Slow motion — hold to keep going
            </div>
          )}
          {viewingMarkerNote && (
            <div
              data-no-toggle={ownsMarker(viewingMarkerNote) && notesShown ? '' : undefined}
              aria-hidden={!notesShown}
              onClick={() => { if (ownsMarker(viewingMarkerNote) && notesShown) openMarkerEditor(viewingMarkerNote) }}
              style={{
                transform: notesShown ? 'translateY(0)' : 'translateY(160%)', opacity: notesShown ? 1 : 0,
                transition: 'transform 0.3s ease, opacity 0.25s ease', pointerEvents: notesShown ? 'auto' : 'none',
                position: 'absolute', bottom: noteBottom, left: 16, right: 16, zIndex: 3, color: '#fff', fontSize: 16, lineHeight: 1.35, padding: '10px 14px', borderRadius: 8,
                userSelect: 'text', WebkitUserSelect: 'text', whiteSpace: 'pre-wrap',
                background: hexToRgba(viewingMarkerNote.highlight_color || '#000000', 0.55), backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
                cursor: ownsMarker(viewingMarkerNote) ? 'pointer' : 'default', // coaches edit any, athletes their own
              }}>
              {viewingMarkerNote.note_text ? `📝 ${viewingMarkerNote.note_text}` : '⭐ Highlight'}
            </div>
          )}
          {/* 📎 the athlete's notes attached to this session (Notes > Attach to session) */}
          {sessionNotes.length > 0 && notesShown && (
            <div data-no-toggle="" onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}
              style={{ position: 'absolute', top: 10, left: 10, right: showSessNotes ? 10 : 'auto', zIndex: 4, maxHeight: '55%', overflowY: 'auto' }}>
              <button type="button" onClick={() => setShowSessNotes(v => !v)}
                style={{ padding: '6px 12px', borderRadius: 16, border: '1px solid #E6B800', background: 'rgba(0,0,0,0.65)', color: '#E6B800', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>
                📎 {sessionNotes.length} note{sessionNotes.length === 1 ? '' : 's'} {showSessNotes ? '▲' : '▼'}
              </button>
              {showSessNotes && sessionNotes.map(n => (
                <div key={n.id} style={{ marginTop: 6, padding: '8px 12px', borderRadius: 8, background: 'rgba(0,0,0,0.7)', border: '1px solid #E6B80088', color: '#fff', fontSize: 13, whiteSpace: 'pre-wrap' }}>
                  {n.who ? <b style={{ color: '#E6B800' }}>{n.who}: </b> : null}{n.note_text}
                </div>
              ))}
            </div>
          )}
          {notesToast && (
            <div style={{ position: 'absolute', top: '42%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 4, pointerEvents: 'none', background: 'rgba(0,0,0,0.7)', color: '#fff', fontSize: 13, fontWeight: 700, padding: '6px 14px', borderRadius: 20 }}>
              {notesToast}
            </div>
          )}


        </div>

        <canvas ref={canvasRef} style={{ display: 'none' }} />
        <video ref={filmstripVideoRef} src={videoUrl} crossOrigin="anonymous" muted playsInline style={{ display: 'none' }} />
        <canvas ref={filmstripCanvasRef} style={{ display: 'none' }} />

      </div>

      {/* Top bar -- floats over the video too now, doesn't take its
          own layout space. Same tap-to-show/hide as everything else. */}
      {controlsVisible && (
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, padding: 12, zIndex: 2 }}>
        {/* ⛶ and 📍/🏁 pinned to the screen's top-left (not the video's),
            mirroring the 📷 ⟳ Close row on the right. */}
        <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="view-it-btn" title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
            onClick={e => { e.stopPropagation(); toggleFullscreen() }}>
            {isFullscreen ? '⤢' : '⛶'}
          </button>
          {canNote && sourceId && !showMarkerChoice && (
            (markerRangeStart === null || addMarkerHoldEngagedRef.current) ? (
              <button className="view-it-btn" title="Add marker here"
                style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
                onPointerDown={e => { e.stopPropagation(); handleAddMarkerButtonPointerDown() }}
                onPointerUp={e => { e.stopPropagation(); handleAddMarkerButtonPointerUp() }}
                onPointerLeave={() => { if (addMarkerHoldEngagedRef.current) handleAddMarkerButtonPointerUp() }}>📍</button>
            ) : (
              <button className="view-it-btn" title="End marker here"
                style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
                onClick={e => { e.stopPropagation(); handleMarkerButtonPress() }}>🏁</button>
            )
          )}
          <button className="view-it-btn ffp-measure-land" title="Measure (jump / sprint / punch)"
            style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', padding: 0 }}
            onClick={e => { e.stopPropagation(); openMeasure() }}>📐</button>
          {isCoach && footageId && (
            <button className="view-it-btn ffp-measure-land" title="Tag video (athletes, event)"
              style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', padding: 0 }}
              onClick={e => { e.stopPropagation(); setTagOpen(true) }}>🏷</button>
          )}
          {sourceId && (
            <button className="view-it-btn ffp-measure-land" title="Notes for this video"
              style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', padding: 0, position: 'relative' }}
              onClick={e => { e.stopPropagation(); setNotesPanel(true) }}>📝{(videoNotes.length + sessionNotes.length) > 0 && <span style={{ position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, background: '#E6B800', color: '#111', fontSize: 10, fontWeight: 800, lineHeight: '16px' }}>{videoNotes.length + sessionNotes.length}</span>}</button>
          )}
          {/* speed: one button, press to step 0.25x → 0.5x → 1x → 1.5x → 2x */}
          <button className="view-it-btn ffp-measure-land" title="Playback speed · press to change"
            style={{ width: 36, height: 36, padding: 0, borderRadius: '50%', fontSize: 11, fontWeight: 700, letterSpacing: -0.3, whiteSpace: 'nowrap', overflow: 'hidden', cursor: 'pointer', color: speed === 1 ? '#fff' : '#FFD34D', fontFamily: 'var(--font-sans)' }}
            onClick={e => { e.stopPropagation(); setPlaybackSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1) }}>{speed}x</button>
          {/* drag time (landscape): after the speed button */}
          {fineScrub && <span className="ffp-measure-land" style={{ height: 36, alignItems: 'center', background: 'rgba(0,0,0,0.8)', border: '1px solid #378ADD', color: '#fff', borderRadius: 18, padding: '0 12px', fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>🔍 {fmt(fineScrub.t)}.{String(Math.floor((fineScrub.t % 1) * 100)).padStart(2, '0')}</span>}
        </div>
        {/* drag time (portrait): top row, between 📍 and 📷 */}
        {fineScrub && <span className="ffp-measure-port" style={{ position: 'absolute', top: 12, left: 104, height: 36, alignItems: 'center', background: 'rgba(0,0,0,0.8)', border: '1px solid #378ADD', color: '#fff', borderRadius: 18, padding: '0 12px', fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>🔍 {fmt(fineScrub.t)}.{String(Math.floor((fineScrub.t % 1) * 100)).padStart(2, '0')}</span>}
        <button className="view-it-btn ffp-measure-port" title="Measure (jump / sprint / punch)"
          style={{ position: 'absolute', top: 56, left: 12, width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', padding: 0 }}
          onClick={e => { e.stopPropagation(); openMeasure() }}>📐</button>
        {/* portrait: 🏷 under 📍 (📐 is under ⛶); landscape: to the right of 📐 (above) */}
        {isCoach && footageId && (
          <button className="view-it-btn ffp-measure-port" title="Tag video (athletes, event)"
            style={{ position: 'absolute', top: 56, left: 56, width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', padding: 0 }}
            onClick={e => { e.stopPropagation(); setTagOpen(true) }}>🏷</button>
        )}
        {/* 📝 Notes: portrait under 📐 */}
        {sourceId && (
          <button className="view-it-btn ffp-measure-port" title="Notes for this video"
            style={{ position: 'absolute', top: 100, left: 12, width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', padding: 0 }}
            onClick={e => { e.stopPropagation(); setNotesPanel(true) }}>📝{(videoNotes.length + sessionNotes.length) > 0 && <span style={{ position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, background: '#E6B800', color: '#111', fontSize: 10, fontWeight: 800, lineHeight: '16px' }}>{videoNotes.length + sessionNotes.length}</span>}</button>
        )}
        {/* speed (portrait): next to 📝 */}
        <button className="view-it-btn ffp-measure-port" title="Playback speed · press to change"
            style={{ position: 'absolute', top: 100, left: 56, width: 36, height: 36, padding: 0, borderRadius: '50%', fontSize: 11, fontWeight: 700, letterSpacing: -0.3, whiteSpace: 'nowrap', overflow: 'hidden', cursor: 'pointer', color: speed === 1 ? '#fff' : '#FFD34D', fontFamily: 'var(--font-sans)' }}
            onClick={e => { e.stopPropagation(); setPlaybackSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1) }}>{speed}x</button>
        {/* Title sits between the fullscreen button's corner and the
            right-hand cluster, so it can't run underneath either. */}
        {/* title removed from the top bar (Dec 2026) -- only TV status shows there */}
        {castState !== 'disconnected' && <span className="ffp-title" style={{ position: 'absolute', top: 18, right: 240, color: '#fff', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>{castState === 'connected' ? 'Playing on TV' : castState === 'connecting' ? 'Connecting to TV…' : ''}</span>}
        {/* 📷 and ⟳ live in one row with Close (to its left), pinned to the
            screen's top-right corner rather than the video, so they sit in
            the same place in portrait and landscape and never overlap it. */}
        <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          {isCoach && sourceId && !showMarkerChoice && markerRangeStart === null && (
            <button className="view-it-btn" title={recording ? 'Stop recording' : 'Tap: add photo · hold: record the screen'}
              aria-label={recording ? 'Stop recording' : 'Add photo (hold to record the screen)'}
              style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, ...(recording ? { background: '#E24B4A', color: '#fff' } : {}) }}
              onPointerDown={handleCameraPointerDown} onPointerUp={handleCameraPointerEnd} onPointerLeave={handleCameraPointerEnd} onPointerCancel={handleCameraPointerEnd}
              onContextMenu={e => e.preventDefault()}
              onClick={handleCameraClick}>{recording ? '■' : '📷'}</button>
          )}
          <button className="view-it-btn" title={canSaveRotation ? 'Rotate 90° (saved for everyone)' : 'Rotate 90°'}
            style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
            onClick={e => { e.stopPropagation(); rotateView() }}>⟳</button>
          {CAN_CAST && (
            <button className="view-it-btn" title={castState === 'connected' ? 'Playing on TV -- tap to change' : 'Cast to TV (Chromecast / AirPlay)'}
              style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, color: '#fff',
                ...(castState === 'connected' ? { borderColor: '#378ADD', boxShadow: '0 0 0 2px #378ADD' } : {}) }}
              onClick={e => { e.stopPropagation(); castToTv() }}><CastIcon connected={castState === 'connected'} /></button>
          )}
          {onPrev && (
            <button className="view-it-btn" title="Previous video"
              style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
              onClick={e => { e.stopPropagation(); onPrev() }}>⏮</button>
          )}
          {onNext && (
            <button className="view-it-btn" title="Next video"
              style={{ width: 36, height: 36, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
              onClick={e => { e.stopPropagation(); onNext() }}>⏭</button>
          )}
          <button className="view-it-btn btn btn-sm" onClick={onClose}>✕ Close</button>
        </div>

        {/* One swatch per colour actually in use on the timeline --
            tapping one plays only that colour's sections (a highlight
            reel), skipping everything else automatically; tapping the
            same colour again turns it back off. */}
        {(() => {
          const distinctColours = [...new Set(markers.filter(m => m.marker_type === 'highlight' && m.highlight_color).map(m => m.highlight_color))]
          const hasNoteSpeeds = markers.some(m => m.playback_speed && m.playback_speed !== 1)
          if (distinctColours.length === 0 && !hasNoteSpeeds) return null
          return (
            <div className="ff-swatch-row" style={{ position: 'absolute', top: 40, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 6 }}>
              <button type="button" aria-pressed={ignoreNoteSpeeds}
                title={ignoreNoteSpeeds ? 'Note speeds OFF — playing at normal speed (tap to use note speeds again)' : 'Ignore note speed changes (highlights still show)'}
                aria-label={ignoreNoteSpeeds ? 'Use note speeds again' : 'Ignore note speed changes'}
                onClick={() => setIgnoreNoteSpeeds(v => !v)}
                style={{
                  width: 22, height: 22, borderRadius: '50%', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: ignoreNoteSpeeds ? '#fff' : 'rgba(0,0,0,0.35)',
                  border: ignoreNoteSpeeds ? '3px solid #fff' : '1px solid rgba(255,255,255,0.5)',
                }}>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke={ignoreNoteSpeeds ? '#111' : '#fff'} strokeWidth="1.8" strokeLinecap="round" /></svg>
              </button>
              {distinctColours.map(c => (
                <button key={c} title={colourFilter === c ? 'Show full video again (hold: jump to next marker of this colour)' : 'Play only this colour (hold: jump to next marker of this colour)'}
                  onClick={() => handleColourSwatchClick(c)}
                  onPointerDown={() => handleColourSwatchPointerDown(c)} onPointerUp={handleColourSwatchPointerUp} onPointerLeave={handleColourSwatchPointerUp}
                  style={{
                    width: 22, height: 22, borderRadius: '50%', background: c, cursor: 'pointer', padding: 0,
                    border: colourFilter === c ? '3px solid #fff' : '1px solid rgba(255,255,255,0.5)',
                  }} />
              ))}
            </div>
          )
        })()}
      </div>
      )}

      {/* ‹ › big side buttons for the previous / next video (Study, Google Drive lists …) */}
      {controlsVisible && (onPrev || onNext) && [['prev', onPrev, '‹', { left: 10 }], ['next', onNext, '›', { right: 10 }]].map(([k, fn, ch, pos]) => fn && (
        <button key={k} type="button" data-no-toggle="" className="view-it-btn" title={k === 'prev' ? 'Previous video' : 'Next video'} aria-label={k === 'prev' ? 'Previous video' : 'Next video'}
          onClick={e => { e.stopPropagation(); fn() }} onPointerDown={e => e.stopPropagation()}
          style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', ...pos, zIndex: 3, width: 52, height: 52, borderRadius: '50%', fontSize: 34, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 0 4px' }}>{ch}</button>
      ))}

      {/* Bottom bar -- also floats over the video (absolute, not a
          flex sibling), so it never resizes the video when it shows
          or hides -- same tap-to-show/hide as the middle overlay. */}
      {controlsVisible && (
      <div ref={bottomBarRef} data-no-toggle style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '10px 12px 16px' }}
        onClick={e => e.stopPropagation()}
        onPointerDown={() => clearTimeout(autoHideTimerRef.current)}
        onPointerUp={scheduleAutoHide}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
          <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11, minWidth: 36 }}>{fmt(currentTime)}</span>
          <div style={{ flex: 1 }}>
            {/* Marker row -- its own space above the scrubber, thicker
                bars, with a visible gap between this and the track.
                The playhead line lives here too now, so it's clearly
                associated with where you are among the markers. Also
                swipeable directly (drives the same currentTime as the
                scrub bar below, so the two always stay in sync). */}
            <div ref={markerRowRef} data-no-toggle style={{ position: 'relative', height: 36, marginBottom: 6, touchAction: 'none' }}
              onPointerDown={handleScrubPointerDown}
              onPointerMove={handleScrubPointerMove}
              onPointerUp={handleScrubPointerUp}
              onPointerCancel={handleScrubPointerCancel}>
              {(() => {
                const windowDuration = zoomLevel === 1 ? duration : duration / zoomLevel
                const windowEnd = zoomWindowStart + windowDuration
                return duration > 0 && markers.map(m => {
                  if (m.end_seconds < zoomWindowStart || m.start_seconds > windowEnd) return null // outside the zoomed-in view
                  const leftPct = ((m.start_seconds - zoomWindowStart) / windowDuration) * 100
                  return m.marker_type === 'photo' ? (
                    <div key={m.id} title="Photo marker — hold to edit"
                      onPointerDown={e => { e.stopPropagation(); handleMarkerPointerDown(m) }}
                      onPointerUp={e => { e.stopPropagation(); handleMarkerPointerUp(m) }}
                      onPointerLeave={() => clearTimeout(markerHoldTimerRef.current)}
                      style={{
                        position: 'absolute', top: 0, left: `${leftPct}%`, transform: 'translateX(-50%)',
                        width: 18, height: 18, borderRadius: 3, cursor: 'pointer', border: '1px solid #fff',
                        backgroundImage: `url(${m.photo_data_url})`, backgroundSize: 'cover', backgroundPosition: 'center',
                      }} />
                  ) : (
                    // Outer div is a much bigger touch target than the
                    // visible bar itself -- a finger press on a thin bar
                    // was unreliable and often fell through to the
                    // scrubber underneath, triggering a seek instead of
                    // the intended hold. stopPropagation on top of that
                    // stops the press from also reaching the range input.
                    <div key={m.id}
                      title={m.note_text || 'Highlight — hold to edit'}
                      onPointerDown={e => { e.stopPropagation(); handleMarkerPointerDown(m) }}
                      onPointerUp={e => { e.stopPropagation(); handleMarkerPointerUp(m) }}
                      onPointerLeave={() => clearTimeout(markerHoldTimerRef.current)}
                      style={{
                        position: 'absolute', top: 0, height: 18, cursor: 'pointer',
                        left: `${leftPct}%`,
                        width: `${Math.max(2, ((m.end_seconds - m.start_seconds) / windowDuration) * 100)}%`,
                        display: 'flex', alignItems: 'center',
                      }}>
                      <div style={{ width: '100%', height: 9, borderRadius: 4, background: m.marker_type === 'highlight' ? (m.highlight_color || '#EF9F27') : '#378ADD' }} />
                    </div>
                  )
                })
              })()}
              {duration > 0 && (() => {
                // while dragging, the playhead line follows the finger in the 4-second drag window
                const windowDuration = zoomLevel === 1 ? duration : duration / zoomLevel
                const pct = (((fineScrub ? fineScrub.t : currentTime) - zoomWindowStart) / windowDuration) * 100
                if (pct < 0 || pct > 100) return null
                return <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${pct}%`, width: 2, background: '#fff', pointerEvents: 'none', transform: 'translateX(-1px)' }} />
              })()}
            </div>

            {/* Scrub track -- filmstrip thumbnails as a backdrop. The
                range input is display-only; dragging is handled by this
                wrapper (zoom-aware, see handleScrubPointerDown). */}
            <div style={{ position: 'relative', touchAction: 'none', cursor: 'pointer' }}
              onPointerDown={handleScrubPointerDown}
              onPointerMove={handleScrubPointerMove}
              onPointerUp={handleScrubPointerUp}
              onPointerCancel={handleScrubPointerCancel}>
              {filmstrip.length > 0 && duration > 0 && (() => {
                const windowDuration = zoomLevel === 1 ? duration : duration / zoomLevel
                const visible = filmstrip.filter(f => f.t >= zoomWindowStart - windowDuration * 0.1 && f.t <= zoomWindowStart + windowDuration * 1.1)
                return (
                  <div style={{ position: 'absolute', inset: 0, borderRadius: 4, overflow: 'hidden', pointerEvents: 'none' }}>
                    {visible.map(f => (
                      <img key={f.t} src={f.url} alt=""
                        style={{
                          position: 'absolute', top: 0, height: '100%', width: `${100 / (12 / zoomLevel)}%`,
                          left: `${((f.t - zoomWindowStart) / windowDuration) * 100}%`,
                          objectFit: 'cover', opacity: 0.55,
                        }} />
                    ))}
                  </div>
                )
              })()}
              {fineScrub && (() => {
                // the frame tape: ticks every 0.1 s (longer each second), sliding under a fixed centre line
                const t = fineScrub.t, ticks = []
                for (let k = Math.ceil((t - FINE_WINDOW / 2) * 10); k <= Math.floor((t + FINE_WINDOW / 2) * 10); k++) {
                  if (k < 0 || k / 10 > duration) continue
                  ticks.push(<div key={k} style={{ position: 'absolute', bottom: 0, left: `${50 + ((k / 10 - t) / FINE_WINDOW) * 100}%`, width: 1, height: k % 10 === 0 ? 16 : k % 5 === 0 ? 10 : 6, background: k % 10 === 0 ? '#fff' : 'rgba(255,255,255,0.55)' }}>
                    {k % 10 === 0 && <span style={{ position: 'absolute', bottom: 18, left: -12, fontSize: 9, color: 'rgba(255,255,255,0.8)', width: 24, textAlign: 'center' }}>{fmt(k / 10)}</span>}
                  </div>)
                }
                return (
                  <div style={{ position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: 14, height: 58, zIndex: 4, pointerEvents: 'none' }}>
                    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 30, overflow: 'hidden', background: 'rgba(0,0,0,0.55)', borderRadius: 6 }}>
                      {ticks}
                      <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, marginLeft: -1, background: '#E24B4A' }} />
                    </div>
                  </div>
                )
              })()}
              <input
                type="range"
                min={zoomWindowStart}
                max={zoomLevel === 1 ? (duration || 0) : zoomWindowStart + duration / zoomLevel}
                step={0.01}
                value={fineScrub ? fineScrub.t : currentTime}
                onChange={() => {}}
                tabIndex={-1}
                style={{ width: '100%', position: 'relative', pointerEvents: 'none' }}
              />
            </div>

          </div>
          <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11, minWidth: 36 }}>{fmt(duration)}</span>
        </div>
        {/* Indented by the time labels' width (36px + 8px gap) so the
            zoom − / + sit directly under the ends of the scrub bar. */}
        <div style={{ padding: '0 44px' }}>
          {/* Transport, under the scrub bar, symbols only (space is
              tight): zoom − at the left end, zoom + at the right end, and
              note-skip / frame-step / play in the middle. Same gestures
              as before -- hold play for slow-mo, press a frame button
              again quickly to step faster, hold note-skip to repeat. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, visibility: fineScrub ? 'hidden' : 'visible' }}>
            <button className="view-it-btn btn btn-sm" title="Zoom out" aria-label="Zoom out" style={ROUND_SM}
              disabled={zoomLevel === ZOOM_LEVELS[0]} onClick={() => setZoomLevel(z => ZOOM_LEVELS[Math.max(0, ZOOM_LEVELS.indexOf(z) - 1)])}>−</button>

            <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, minWidth: 0 }}>
              {/* Icons stay where they were; functions swapped (Sep 2026): the outer
                  rewind/forward icons now step frames, the inner frame icons skip notes. */}
              <button className="view-it-btn btn btn-sm" title="Back 1 frame · press again quickly to go faster · hold to keep going" aria-label="Back 1 frame" style={ROUND_SM}
                onPointerDown={() => startFrameStep(-1)} onPointerUp={stopFrameStep} onPointerLeave={stopFrameStep} onPointerCancel={stopFrameStep}>
                <TransportIcon name="rewind" />{frameBoost?.dir === -1 && <span style={BOOST_BADGE}>×{frameBoost.level}</span>}
              </button>
              <button className="view-it-btn btn btn-sm" title={markers.length ? 'Previous note start/end (hold to repeat)' : 'No notes yet'} aria-label="Previous note edge" style={ROUND_SM} disabled={markers.length === 0}
                onPointerDown={() => startEdgeRepeat(-1)} onPointerUp={stopStepRepeat} onPointerLeave={stopStepRepeat} onPointerCancel={stopStepRepeat}><TransportIcon name="frameBack" /></button>
              <button className="view-it-btn" title="Play/pause · hold for slow-mo" aria-label={playing ? 'Pause' : 'Play'}
                style={{ width: 46, height: 46, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#fff', padding: 0 }}
                onPointerDown={handlePlayButtonPointerDown} onPointerMove={handlePlayButtonPointerMove} onPointerUp={handlePlayButtonPointerUp}
                onPointerLeave={() => { if (isHoldingRef.current) handlePlayButtonPointerUp() }}>
                {playing ? <TransportIcon name="pause" size={20} /> : <span style={{ marginLeft: 2 }}><TransportIcon name="play" size={20} /></span>}
              </button>
              <button className="view-it-btn btn btn-sm" title={markers.length ? 'Next note start/end (hold to repeat)' : 'No notes yet'} aria-label="Next note edge" style={ROUND_SM} disabled={markers.length === 0}
                onPointerDown={() => startEdgeRepeat(1)} onPointerUp={stopStepRepeat} onPointerLeave={stopStepRepeat} onPointerCancel={stopStepRepeat}><TransportIcon name="frameFwd" /></button>
              <button className="view-it-btn btn btn-sm" title="Forward 1 frame · press again quickly to go faster · hold to keep going" aria-label="Forward 1 frame" style={ROUND_SM}
                onPointerDown={() => startFrameStep(1)} onPointerUp={stopFrameStep} onPointerLeave={stopFrameStep} onPointerCancel={stopFrameStep}>
                <TransportIcon name="forward" />{frameBoost?.dir === 1 && <span style={BOOST_BADGE}>×{frameBoost.level}</span>}
              </button>
            </div>

            <button className="view-it-btn btn btn-sm" title="Zoom in" aria-label="Zoom in" style={ROUND_SM}
              disabled={zoomLevel === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]} onClick={() => setZoomLevel(z => ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, ZOOM_LEVELS.indexOf(z) + 1)])}>+</button>
          </div>

          {zoomLevel > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}>
              <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)' }}>🔍 {zoomLevel}x</span>
            </div>
          )}
        </div>


        {canNote && sourceId && !showMarkerChoice && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 10 }}>
            {markerRangeStart === null ? null : (
              <button className="view-it-btn btn btn-sm" onClick={cancelMarkerRange}>✕ Cancel</button>
            )}
          </div>
        )}
      </div>
      )}

      {recNotice && (
        <div data-no-toggle role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 240, background: 'rgba(0,0,0,0.82)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
          <div style={{ background: 'var(--bg-primary, #1b1d22)', color: 'var(--text-primary, #fff)', border: '1px solid var(--border, #333)', borderRadius: 14, padding: '18px 18px 14px', maxWidth: 380, textAlign: 'center' }}>
            <div style={{ fontSize: 30, marginBottom: 6 }}>🚫📱</div>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Do not record CCTV footage</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary, #bbb)', lineHeight: 1.45, marginBottom: 14 }}>
              This footage is for analysis in the app only. Screen recording, filming or sharing it can result in your Media footage section being disabled.
            </div>
            <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={ackRecNotice}>I understand</button>
          </div>
        </div>
      )}

      {notesPanel && (
        <div data-no-toggle style={{ position: 'fixed', bottom: 90, left: 12, right: 12, maxHeight: 'calc(var(--kc-vh, 1vh) * 70)', overflowY: 'auto', zIndex: 212, padding: 16, borderRadius: 12, ...GLASS_STYLE }}
          onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
            <b style={{ flex: 1, fontSize: 16 }}>📝 Notes</b>
            <button className="btn btn-sm" style={GLASS_STYLE} onClick={() => setNotesPanel(false)}>Close</button>
          </div>
          {/* general notes */}
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)', marginBottom: 6 }}>General notes for this video</div>
          {videoNotes.map(n => (
            <div key={n.id} style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.45)', marginBottom: 6 }}>
              <div style={{ fontSize: 16, lineHeight: 1.35, whiteSpace: 'pre-wrap', userSelect: 'text', WebkitUserSelect: 'text' }}>{n.note_text}</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {isCoach && <button className="btn btn-sm" style={{ ...GLASS_STYLE, ...(n.visible_to_athlete ? { borderColor: '#1D9E75', color: '#5DD3A8' } : {}) }} onClick={() => toggleVideoNoteView(n)}>{n.visible_to_athlete ? '👁 Athlete can view' : '🔒 Coach only'}</button>}
                <button className="btn btn-sm" style={GLASS_STYLE} onClick={() => navigator.clipboard?.writeText(n.note_text).then(() => { setNotesToast('📋 Copied'); setTimeout(() => setNotesToast(null), 1200) }, () => {})}>📋 Copy</button>
                {canSend && <><button className="btn btn-sm" style={GLASS_STYLE} onClick={() => setSendIdx(i => (i + 1) % SEND_TARGETS.length)}>📤 {SEND_TARGETS[sendIdx].label} ⟳</button>
                  <button className="btn btn-sm btn-primary" onClick={() => sendNoteTo(SEND_TARGETS[sendIdx], n.note_text)}>Send</button></>}
                {(isCoach || n.created_by === noteMemberId) && <button className="btn btn-sm" style={{ ...GLASS_STYLE, color: '#E24B4A' }} onClick={() => deleteVideoNote(n)}>🗑️</button>}
              </div>
            </div>
          ))}
          {canNote && (
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
              <textarea value={newVideoNote} onChange={e => setNewVideoNote(e.target.value)} placeholder="Add a general note…" rows={2} style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }} />
              <button className="btn btn-sm btn-primary" disabled={!newVideoNote.trim()} onClick={addVideoNote}>Add</button>
            </div>
          )}
          {/* notes attached to this session */}
          {sessionNotes.length > 0 && (
            <>
              <div style={{ fontSize: 12, color: '#E6B800', margin: '6px 0' }}>📎 Attached to this session</div>
              {sessionNotes.map(n => (
                <div key={n.id} style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.45)', border: '1px solid #E6B80066', marginBottom: 6, fontSize: 16, lineHeight: 1.35, whiteSpace: 'pre-wrap', userSelect: 'text', WebkitUserSelect: 'text' }}>
                  {n.who ? <b style={{ color: '#E6B800' }}>{n.who}: </b> : null}{n.note_text}
                </div>
              ))}
            </>
          )}
          {/* timed notes on the video */}
          {markers.some(m => m.note_text) && (
            <>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)', margin: '8px 0 6px' }}>📍 Notes on the video (tap to jump)</div>
              {markers.filter(m => m.note_text).map(m => (
                <button key={m.id} type="button" onClick={() => { seekTo(m.start_seconds); setNotesPanel(false) }}
                  style={{ display: 'flex', gap: 8, width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: 8, marginBottom: 6, cursor: 'pointer', color: '#fff', fontSize: 15,
                    background: hexToRgba(m.highlight_color || '#000000', 0.45), border: '1px solid rgba(255,255,255,0.15)' }}>
                  <span style={{ opacity: 0.8, flexShrink: 0 }}>{fmt(m.start_seconds)}</span><span style={{ whiteSpace: 'pre-wrap' }}>{m.note_text}</span>
                  {isCoach && <span style={{ marginLeft: 'auto', flexShrink: 0 }}>{m.visible_to_athlete ? '👁' : '🔒'}</span>}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {showMarkerChoice && (
        <div data-no-toggle style={{ position: 'fixed', bottom: 90, left: 12, right: 12, zIndex: 206, padding: '10px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, borderRadius: 12, ...GLASS_STYLE }}>
          <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>
            {fmt(Math.min(markerRangeStart, currentTime))} → {fmt(Math.max(markerRangeStart, currentTime))} ({Math.abs(currentTime - markerRangeStart).toFixed(1)}s)
          </span>
          <input value={addingNoteText} onChange={e => setAddingNoteText(e.target.value)} placeholder="Add a note (optional)" style={{ width: '100%', maxWidth: 480, fontSize: 17 }} />
          <div style={{ display: 'flex', gap: 6 }}>
            {HIGHLIGHT_COLOURS.map(c => (
              <button key={c} title="Highlight colour" onClick={() => setSelectedColour(c)}
                style={{ width: 26, height: 26, borderRadius: '50%', background: c, cursor: 'pointer', padding: 0,
                  border: selectedColour === c ? '3px solid #fff' : '2px solid rgba(255,255,255,0.4)' }} />
            ))}
          </div>
          <SectionSpeedPicker value={addingSpeed} onChange={setAddingSpeed} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm btn-primary" onClick={saveMarker}>Save</button>
            <button className="btn btn-sm" style={GLASS_STYLE} onClick={cancelMarkerRange}>Cancel</button>
          </div>
        </div>
      )}

      {/* Screen recording: always-visible REC pill (controls may be hidden) */}
      {recording && (
        <button type="button" data-no-toggle onClick={e => { e.stopPropagation(); stopScreenRecording() }}
          aria-label="Stop recording"
          style={{ position: 'fixed', top: 'calc(12px + env(safe-area-inset-top, 0px))', left: '50%', transform: 'translateX(-50%)', zIndex: 220,
            display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 20, border: 'none', cursor: 'pointer',
            background: 'rgba(0,0,0,0.75)', color: '#fff', fontSize: 13, fontWeight: 700 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#E24B4A', boxShadow: '0 0 8px #E24B4A' }} />
          REC {Math.floor(recElapsed / 60)}:{String(recElapsed % 60).padStart(2, '0')}
          <span style={{ fontWeight: 400, opacity: 0.8 }}>· tap to stop · notes {notesShown ? 'on' : 'off'}</span>
        </button>
      )}

      {recResult && (
        <div data-no-toggle style={{ position: 'fixed', bottom: 90, left: 12, right: 12, zIndex: 215, padding: 16, borderRadius: 12, ...GLASS_STYLE }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Screen recording · {Math.floor(recResult.seconds / 60)}:{String(recResult.seconds % 60).padStart(2, '0')}</h3>
          <video src={recResult.url} controls playsInline style={{ width: '100%', maxHeight: 'calc(var(--kc-vh, 1vh) * 32)', borderRadius: 8, background: '#000', marginBottom: 10 }} />
          {footageId && isCoach && (
            <input value={recNoteText} onChange={e => setRecNoteText(e.target.value)} placeholder="Note for this recording (optional)"
              style={{ width: '100%', fontSize: 13, marginBottom: 10 }} />
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {footageId && isCoach && (
              <button type="button" className="btn btn-sm btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={recSaving} onClick={saveRecordingAsNote}>
                {recSaving ? 'Saving…' : 'Save as note'}
              </button>
            )}
            <button type="button" className="btn btn-sm" style={{ flex: 1, justifyContent: 'center', ...GLASS_STYLE }} disabled={recSaving} onClick={exportRecording}>Export</button>
            <button type="button" className="btn btn-sm" style={{ justifyContent: 'center', ...GLASS_STYLE }} disabled={recSaving} onClick={discardRecording}>Discard</button>
          </div>
        </div>
      )}

      {editingMarker && (
        <div data-no-toggle style={{ position: 'fixed', bottom: 90, left: 12, right: 12, zIndex: 210, padding: 16, borderRadius: 12, ...GLASS_STYLE }}>
          {/* Times live in the header: tap to type, ‹ › one frame, hold = playhead ("Now"). */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 2, marginBottom: 4 }}>
            {editingMarker.marker_type === 'photo' && <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)', marginRight: 4 }}>Photo at</span>}
            <InlineTime label={editingMarker.marker_type === 'photo' ? 'Time' : 'Start'} value={editStart} frame={FRAME_SECONDS}
              onChange={t => applyEditTime('start', t)} onNow={() => applyEditTime('start', videoRef.current?.currentTime ?? currentTime)} />
            {editingMarker.marker_type !== 'photo' && (
              <>
                <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14 }}>→</span>
                <InlineTime label="End" value={editEnd} frame={FRAME_SECONDS}
                  onChange={t => applyEditTime('end', t)} onNow={() => applyEditTime('end', videoRef.current?.currentTime ?? currentTime)} />
                <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginLeft: 4 }}>({(editEnd - editStart).toFixed(1)}s)</span>
              </>
            )}
          </div>
          {/* Live preview of this marker's highlight around its edited times -- the
              scrub bar sits behind this popup, so it's mirrored here and moves with
              every ‹ › / typed / hold change (and the colour you pick). */}
          {duration > 0 && (() => {
            const len = Math.max(0, editEnd - editStart)
            const pad = Math.max(1.5, len * 0.5)
            const w0 = Math.max(0, editStart - pad), w1 = Math.min(duration, editEnd + pad)
            const span = Math.max(0.001, w1 - w0)
            const pct = t => ((t - w0) / span) * 100
            const isPhoto = editingMarker.marker_type === 'photo'
            const col = editingMarker.marker_type === 'highlight' ? editingMarkerColour : '#378ADD'
            const others = markers.filter(m => m.id !== editingMarker.id && m.marker_type !== 'photo' && m.end_seconds > w0 && m.start_seconds < w1)
            return (
              <div aria-hidden="true" style={{ position: 'relative', height: 22, margin: '4px 6px 8px', borderRadius: 4, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                {others.map(m => (
                  <div key={m.id} style={{ position: 'absolute', top: 8, height: 6, borderRadius: 3, opacity: 0.35,
                    left: `${Math.max(0, pct(m.start_seconds))}%`, width: `${Math.max(1, pct(Math.min(w1, m.end_seconds)) - Math.max(0, pct(m.start_seconds)))}%`,
                    background: m.marker_type === 'highlight' ? (m.highlight_color || '#EF9F27') : '#378ADD' }} />
                ))}
                {isPhoto ? (
                  <div style={{ position: 'absolute', top: 3, bottom: 3, left: `${pct(editStart)}%`, width: 6, transform: 'translateX(-3px)', borderRadius: 2, background: '#fff' }} />
                ) : (
                  <div style={{ position: 'absolute', top: 5, height: 12, borderRadius: 4, left: `${pct(editStart)}%`, width: `${Math.max(1, pct(editEnd) - pct(editStart))}%`, background: col, boxShadow: `0 0 8px ${col}` }} />
                )}
                <div style={{ position: 'absolute', top: 0, bottom: 0, width: 2, left: `${Math.min(100, Math.max(0, pct(currentTime)))}%`, transform: 'translateX(-1px)', background: '#fff' }} />
              </div>
            )
          })()}
          <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', textAlign: 'center', margin: '0 0 10px' }}>Tap a time to type · ‹ › one frame · hold a time to use the current position</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            {editingMarkerClip && (editStart !== editOriginalRef.current?.start || editEnd !== editOriginalRef.current?.end) && (
              <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', textAlign: 'center' }}>The recorded slow-mo clip keeps its original length.</p>
            )}
          </div>

          {editingMarker.marker_type === 'photo' && (
            <div style={{ marginBottom: 12 }}>
              <img src={editingMarker.photo_data_url} alt="" style={{ width: '100%', borderRadius: 8, marginBottom: 8 }} />
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'center' }}>Freezes for {editingMarker.freeze_seconds || 5}s during playback</p>
            </div>
          )}

          {/* Notes/colour now available for every marker type, photos included. */}
          <textarea value={editingMarkerNoteText} onChange={e => setEditingMarkerNoteText(e.target.value)} placeholder="Note (optional)"
            style={{ width: '100%', fontSize: 17, lineHeight: 1.35, minHeight: 84, marginBottom: 10, userSelect: 'text', WebkitUserSelect: 'text' }} />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 12 }}>
            {HIGHLIGHT_COLOURS.map(c => (
              <button key={c} onClick={() => setEditingMarkerColour(c)}
                style={{ width: 30, height: 30, borderRadius: '50%', background: c, cursor: 'pointer', padding: 0,
                  border: editingMarkerColour === c ? '3px solid #fff' : '2px solid rgba(255,255,255,0.4)' }} />
            ))}
          </div>

          {/* Speed only makes sense for a section with actual duration
              -- a photo marker is a single instant, not a range. */}
          {editingMarker.marker_type !== 'photo' && (
            <div style={{ marginBottom: 12 }}>
              <SectionSpeedPicker value={editingMarkerSpeed} onChange={setEditingMarkerSpeed} />
            </div>
          )}

          {editingMarkerClip && (
            <button className="btn btn-sm" style={{ width: '100%', justifyContent: 'center', marginBottom: 8, ...GLASS_STYLE }}
              disabled={editingMarkerClip.status !== 'ready'} onClick={() => openClip(editingMarkerClip)}>
              {editingMarkerClip.status === 'ready' ? '▶️ Play recorded clip' : editingMarkerClip.status === 'failed' ? '⚠️ Clip failed to save' : '⏳ Clip still processing…'}
            </button>
          )}

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 10 }}>
            {isCoach && (
              <button type="button" className="btn btn-sm" style={{ ...GLASS_STYLE, ...(editingMarkerVisible ? { borderColor: '#1D9E75', color: '#5DD3A8' } : {}) }}
                title="Press to switch" onClick={() => setEditingMarkerVisible(v => !v)}>{editingMarkerVisible ? '👁 Athlete can view' : '🔒 Coach only'}</button>
            )}
            {editingMarkerNoteText.trim() && (
              <button type="button" className="btn btn-sm" style={GLASS_STYLE}
                onClick={() => navigator.clipboard?.writeText(editingMarkerNoteText).then(() => { setNotesToast('📋 Copied'); setTimeout(() => setNotesToast(null), 1200) }, () => {})}>📋 Copy</button>
            )}
            {canSend && (
              <span style={{ display: 'inline-flex', gap: 4 }}>
                <button type="button" className="btn btn-sm" style={GLASS_STYLE} title="Press to change where it goes" onClick={() => setSendIdx(i => (i + 1) % SEND_TARGETS.length)}>📤 {SEND_TARGETS[sendIdx].label} ⟳</button>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => sendNoteTo(SEND_TARGETS[sendIdx], editingMarkerNoteText, editStart)}>Send</button>
              </span>
            )}
          </div>
          <button className="btn btn-sm btn-primary" style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }} onClick={() => saveMarkerEdits(editingMarker, editingMarkerColour, editingMarkerSpeed)}>Save</button>

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm" style={GLASS_STYLE} onClick={() => duplicateMarker(editingMarker)}>📋 Duplicate</button>
            <button className="btn btn-sm" style={{ ...GLASS_STYLE, color: '#E24B4A' }} onClick={() => deleteMarker(editingMarker)}>🗑️ Delete</button>
            <button className="btn btn-sm" style={GLASS_STYLE} onClick={closeMarkerEditor}>Cancel</button>
          </div>
        </div>
      )}
      {tagOpen && footageId && <FootageTagPanel footageId={footageId} onClose={() => setTagOpen(false)} onSaved={() => onTagsSaved?.()} />}
      {measureMode && createPortal(measureMode !== 'count' && measureMode !== 'reps'
        ? <VideoMeasureTool key={measureMode} mode={measureMode} initialUrl={videoUrl} switchable zIndex={600}
            onCount={() => setMeasureMode('count')} onReps={() => setMeasureMode('reps')}
            saveLabel={v => `Done (${v})`} onResult={() => {}} onClose={() => setMeasureMode(null)} />
        : <PunchCountTool key={measureMode} mode={measureMode === 'reps' ? 'reps' : 'punches'} initialUrl={videoUrl} zIndex={600}
            onSwitchMode={k => setMeasureMode(k)} onSave={() => {}} onClose={() => setMeasureMode(null)} />, document.body)}
    </div>
  )
}
