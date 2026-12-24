import { createPortal, flushSync } from 'react-dom'
import SelfGratitudeCues, { GRATITUDE_FOCUS } from '../components/shared/SelfGratitudeCues.jsx'
import MediaLinks from '../components/shared/MediaLinks.jsx'
import StretchPlayer from '../components/shared/StretchPlayer.jsx'
import RunPlanCard from '../components/shared/RunPlanCard.jsx'
import { toSecs } from '../components/shared/MinSecInput.jsx'
import MinSecInput from '../components/shared/MinSecInput.jsx'
import AthleteReport from '../components/shared/AthleteReport.jsx'
import PdpTickLinker, { PdpTickChips } from '../components/shared/PdpTickLinker.jsx'
import { useEffect, useState, useRef } from 'react'
import AppEmoji from '../components/shared/AppEmoji.jsx'
import BringAFriend from '../components/shared/BringAFriend.jsx'
import AwardsVote from '../components/shared/AwardsVote.jsx'
import MonthlyReport from '../components/shared/MonthlyReport.jsx'
import { readScale, scaleSupported } from '../lib/btScale.js'
import { TestsThisWeek } from '../components/shared/TestsThisWeek.jsx'
import { keepMedia } from '../lib/filePick.js'
import { Link, useNavigate } from 'react-router-dom'
import { TEST_CATEGORIES } from '../lib/testResults.js'
import { setViewOnlyPage } from '../lib/access.js'
import { TestSessionModal, TestBatchModal } from '../components/shared/TestSession.jsx'
import OtherSessions from '../components/shared/OtherSessions.jsx'
import { matchClass, workoutDate, workoutRange, fmtTime } from '../lib/sessionMatch.js'
import { supabase } from '../lib/supabase.js'
import SaveBar from '../components/shared/SaveBar.jsx'
import LabResults from '../components/shared/LabResults.jsx'
import StatHeader, { rememberStat } from '../components/shared/StatHeader.jsx'
import SwipeHint from '../components/shared/SwipeHint.jsx'
import ShowSignupCard from '../components/shared/ShowSignupCard.jsx'
import { DocsList, useDocsAlert } from '../components/shared/Renewals.jsx'
import BodyHome from '../components/shared/BodyHome.jsx'
import ActivityTimer from '../components/shared/ActivityTimer.jsx'
import { SLOTS, SLOT_OF, slotPrefs, currentSlot, toMin, dailyMentalPick } from '../lib/slots.js'
import { subscribePush, pushPermission as devicePushPermission } from '../lib/pushSubscribe.js'
import GI_INDEX from '../lib/giIndex.json'
import HrrEntry from '../components/shared/HrrEntry.jsx'
import { wearableVitals, latestTest, hrrResults, confirmWeight } from '../lib/vitals.js'
import { RadarChart as BoxMtpRadar, CATEGORIES as BOX_MTP_CATS, GROUP_COLOURS as MTP_GROUP_COLOURS } from './forms/BoxingTPT.jsx'
import { RadarChart as KbMtpRadar, CATEGORIES as KB_MTP_CATS } from './forms/KickboxingTPT.jsx'
import { shortLevel, shortDivision, shortInterval } from '../lib/divisions.js'
import { useQuestionConfig, qName, qHidden, qSort, qCustom } from '../lib/questionConfig.js'
import { divisionsForAge } from '../lib/divisions.js'
import { AbsenceRequestAthlete } from '../components/shared/AbsenceRequests.jsx'
import ProfileRoundup from '../components/shared/ProfileRoundup.jsx'
import { FOCUS_ALWAYS_ON_DEFAULT } from '../lib/focus.js'
import { divMatch } from '../lib/divisions.js'
import InstallAppButton from '../components/shared/InstallAppButton.jsx'
import SessionHr from '../components/shared/SessionHr.jsx'
import TallyGate from '../components/shared/TallyGate.jsx'
import SectionQuote from '../components/shared/SectionQuote.jsx'
import AthleteWorkrate from '../components/shared/AthleteWorkrate.jsx'
import { useSectionLeague, LeaguePos } from '../lib/sectionLeague.jsx'
import { NoteText, DoneTick, doneCardStyle, isCompletedPdp } from '../components/shared/NoteBits.jsx'
import { DailyCharts, WorkoutCard, hrSessionAsWorkout } from '../components/shared/WearableCharts.jsx'
import LiveHeartRate from '../components/shared/LiveHeartRate.jsx'
import * as NativeHr from '../lib/nativeHr.js'
import { useLiveHeartRate, isIosBluefy, BLUEFY_KEEP_OPEN } from '../lib/liveHr.js'
import LiveHrTable from '../components/shared/LiveHrTable.jsx'
import WattBikePanel from '../components/shared/WattBikePanel.jsx'
import MediaViewer from '../components/shared/MediaViewer.jsx'
import FightGame from '../components/shared/FightGame.jsx'
import { lazy as lazyLoad, Suspense as SuspenseLoad } from 'react'
// Last Man Standing -- loaded only when opened from the Games menu
const LastManStanding = lazyLoad(() => import('../components/shared/lms/LastManStanding.jsx'))
import ChessGame from '../components/shared/ChessGame.jsx'
import GuidedSession from '../components/shared/GuidedSession.jsx'
import VideoMeasureTool from '../components/shared/VideoMeasureTool.jsx'
import PunchCountTool from '../components/shared/PunchCountTool.jsx'
import { assignmentActiveOn, isPastAssignment, isFutureAssignment, askAssignmentDates, insertAssignment, endAssignment, setAssignmentDates, todayISO, fmtDMY, sortByDayTime } from '../lib/classAssignments.jsx'
import { PDP_GOLD, pdpLinksFor, PdpNotes, PdpAddModal, pdpSectionKey, pdpLinkKey, pdpPillarForSection, pdpLinkForLine, pdpVisibleToAthlete, PDP_AREA_FOR_PILLAR } from '../components/shared/pdpLinks.jsx'
import { newRunId, runKey, isSuicideTest, suicideMetres, SUICIDE_PRESETS, EffortSwitcher, SuicideInput, bigNums, OnOffBoxes } from '../components/shared/RunEfforts.jsx'
import LeagueBoard from './LeagueBoard.jsx'
import SectionRopes from '../components/shared/SectionRopes.jsx'
import NeonTileIcon from '../components/shared/NeonTileIcon.jsx'
import StatOutline from '../components/shared/StatOutline.jsx'
import { enabledProviders, PROVIDERS, providerLabel, loadConnections, loadWorkouts, loadDaily, disconnect as disconnectWearable, fmtSleep, getOrCreateLinkCode, INGEST_URL } from '../lib/wearables.js'
import * as healthConnect from '../lib/healthConnect.js'
import { supabasePublic } from '../lib/supabasePublic.js'
import { useAuth } from '../hooks/useAuth.jsx'
import { useBackableTab } from '../hooks/useBackableTab.js'
import { useSyncedPreference } from '../hooks/useSyncedPreference.js'
import MyPhotos from '../components/shared/MyPhotos.jsx'
import AthleteFightFootage from '../components/shared/AthleteFightFootage.jsx'
import MySessionFootage from '../components/shared/MySessionFootage.jsx'

const HOUSE_COLOURS = {
  'Dragon House': '#E24B4A', 'Super House': '#378ADD',
  'Ice House': '#1D9E75', 'Jet House': '#EF9F27',
}
const HOUSE_LOGOS = {
  'Dragon House': '/logos/house-dragon.png', 'Super House': '/logos/house-super.png',
  'Ice House': '/logos/house-ice.png', 'Jet House': '/logos/house-jet.png',
}
const ordinal = n => { const v = n % 100; return n + (['th', 'st', 'nd', 'rd'][(v - 20) % 10] || ['th', 'st', 'nd', 'rd'][v] || 'th') }
const NEON_HOUSE_COLOURS = { 'Dragon House': '#E24B4A', 'Super House': '#F5821F', 'Ice House': '#378ADD', 'Jet House': '#22B14C' } // match the house wordmarks
const HOUSE_TEXT_LOGOS = {
  'Dragon House': '/logos/text-dragon.png', 'Super House': '/logos/text-super.png',
  'Ice House': '/logos/text-ice.png', 'Jet House': '/logos/text-jet.png',
}
// Matches AthleteProfiles.jsx's MTP_BENCHMARK_FIELDS exactly -- the two
// must stay in sync since they describe the same benchmark records.
const MTP_BENCHMARK_FIELDS = [
  'shapes','punch_quality','footwork','defence','counters','attack','combinations',
  'change_of_tempo','use_of_phases','distance','flow','self_expression',
  'foot_speed','limb_speed','combination_speed','reaction','punching_power',
  'strength_upper','strength_lower','stability_core','agility','stop_n_go',
  'stamina_aerobic','stamina_anaerobic','suppleness_upper','suppleness_lower',
  'recovery','health',
  'read_opponent','tempo_rhythm','tactical_intelligence','ring_awareness',
  'know_strengths_weaknesses','heart_grit','concentration','timing',
]
// Kickboxing MTP fields -- matches KickboxingTPT.jsx and
// AthleteProfiles.jsx's KB_MTP_FIELDS exactly (all 3 must stay in sync).
const KB_MTP_FIELDS = [
  'weight_kg','height_cm','arm_span_cm','leg_reach_cm',
  'straight_punches','round_kicks_floor_left','round_kicks_floor_right','round_kicks_air_left','round_kicks_air_right',
  'resting_hr','session_peak_hr','run_20min_distance','run_20min_peak_hr','bleep_test_level','bleep_test_peak_hr',
  'run_200m_1','run_200m_2','run_200m_3','run_200m_4','sprint_peak_hr','run_1600m','run_4800m','fixed_load_circuit_time',
  'dips','push_ups','pull_ups','full_sit_up','squats',
  'flat_plank','side_plank_right','side_plank_left','kick_hold_front_left','kick_hold_front_right','kick_hold_side_left','kick_hold_side_right',
  'pinch_left','pinch_right','grip_left','grip_right',
  'hamstring_stretch','box_splits','front_splits_left','front_splits_right','shoulder_range_right','shoulder_range_left',
  'vertical_jump','long_jump',
]
// Matches KickboxingTPT.jsx's own "improved" convention -- these fields
// are the only ones where a LOWER number is the better one.
const KB_LOWER_IS_BETTER = ['weight_kg', 'resting_hr', 'run_200m_1', 'run_200m_2', 'run_200m_3', 'run_200m_4', 'run_1600m', 'run_4800m', 'fixed_load_circuit_time']

// dashboard card dates saved as a rolling word (today / week / month) -- turned into dates here
const rollingCardRange = w => {
  const iso = d => d.toISOString().split('T')[0], n = new Date()
  if (w === 'today') return { from: iso(n), to: iso(n) }
  if (w === 'week') { const m = new Date(n); m.setDate(n.getDate() - ((n.getDay() + 6) % 7)); return { from: iso(m), to: iso(n) } }
  if (w === 'month') return { from: iso(new Date(n.getFullYear(), n.getMonth(), 1)), to: iso(n) }
  return null
}
export const WELLBEING_QUESTIONS = [
  { key: 'sleep',        label: 'Sleep',        icon: '😴' },
  { key: 'nutrition',    label: 'Nutrition',    icon: '🍎' },
  { key: 'hydration',    label: 'Hydration',    icon: '💧' },
  { key: 'outdoors',     label: 'Outdoors',     icon: '🌳' },
  { key: 'talk',         label: 'Talk',         icon: '💬' },
  { key: 'screenFree',   label: 'Screen free',  icon: '📵' },
  { key: 'journal',      label: 'Journal',      icon: '📓' },
  { key: 'creative',     label: 'Creative task', icon: '🎨' },
  { key: 'productivity', label: 'Productivity', icon: '✅' },
]
const HYDRATION_ADD_OPTIONS = [0.25, 0.5, 1]
const OUTDOORS_ADD_OPTIONS = [10, 20, 30]
const TALK_ADD_OPTIONS = [1, 2, 3]
const SCREEN_FREE_OPTIONS = ['20 hours', '22 hours', '23 hours', '20 mins', '30 mins', '1 hour']
const NUTRITION_QUALITY_OPTIONS = ['Excellent', 'Good', 'Poor', 'Very Poor']
const NUTRITION_MACRO_PRESETS = [
  { key: 'balanced', label: 'Balanced', carbs: 40, fat: 30, protein: 30 },
  // The Basic Diet (performance nutrition) plans -- press 📄 to see the plate guide and example menus.
  // (pie = rough look of the plates, not exact macros)
  { key: 'high_carb', label: 'High carb', carbs: 60, fat: 15, protein: 25, tag: 'Fuel / carb up' },
  { key: 'high_protein', label: 'High protein', carbs: 30, fat: 30, protein: 40, tag: 'Build & repair' },
  { key: 'hypertrophy', label: 'Hypertrophy', carbs: 50, fat: 20, protein: 30, tag: 'Eat to grow', sheets: ['/nutrition/hypertrophy.jpg', '/nutrition/hypertrophy-menu.jpg'] },
  { key: 'fat_burning', label: 'Fat burning', carbs: 15, fat: 25, protein: 60, tag: 'Protein + veg', sheets: ['/nutrition/fat-burning.jpg', '/nutrition/fat-burning-menu.jpg'] },
  { key: 'hard_training', label: 'Hard training', carbs: 45, fat: 20, protein: 35, tag: 'Carbs around training', sheets: ['/nutrition/hard-training.jpg', '/nutrition/hard-training-menu.jpg'] },
  // older choices -- kept so past days still show their name, no longer offered
  { key: 'low_carb', label: 'Low carb', carbs: 20, fat: 40, protein: 40, old: true },
]

function SetInput({ sets, onChange, placeholder = 'e.g. 12.3', inputType = 'text', label = '', unit = '' }) {
  // Same fix as DualSetInput: local state seeded once from props,
  // never re-synced on every change. Each keystroke triggers an async
  // save -- reading from the `sets` prop again on a fast second edit
  // would use a stale snapshot missing what was just typed, silently
  // losing it. Building on local state means every edit builds on
  // the latest value typed, not on whatever the parent has saved yet.
  // Defaults to one empty box when there's nothing saved yet, rather
  // than requiring "+ Add set" just to get started -- purely a local
  // UI default, nothing is actually saved until something's typed
  // into it (onChange never fires for an untouched box).
  const [localSets, setLocalSets] = useState(() => sets.length ? sets : [''])

  function update(i, val) {
    const next = [...localSets]
    next[i] = val
    setLocalSets(next)
    onChange(next)
  }
  function add() {
    const next = [...localSets, '']
    setLocalSets(next)
    onChange(next)
  }
  function remove(i) {
    const next = localSets.filter((_, idx) => idx !== i)
    setLocalSets(next)
    onChange(next)
  }
  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
        {localSets.map((s, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            <span style={{ fontSize: 10, color: 'var(--text-tertiary)', width: 14 }}>{i + 1}</span>
            {label && <span className="neon-set-label" style={{ fontSize: 12, color: 'var(--text-secondary)', flexShrink: 0 }}>{label} →</span>}
            {inputType === 'time' ? <MinSecInput value={s} onChange={v => update(i, v)} /> : <input type={inputType} inputMode={inputType === 'number' ? 'decimal' : undefined} value={s} onChange={e => update(i, e.target.value)} placeholder={placeholder}
              style={{ width: 72, padding: '4px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 12, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }} />}
            {unit && <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{unit}</span>}
            <button onClick={() => remove(i)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 14, padding: 0 }}>×</button>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-sm" onClick={add} style={{ fontSize: 11 }}>+ Add set</button>
      <SaveBar />
    </div>
  )
}

// Dedicated Timed Sprints input -- distance/time toggle decides which
// value is FIXED (picked once, e.g. "30m") vs RESULT (entered per set,
// e.g. the time it took). Each set can instead be marked as a rest,
// which skips it from the total calculations. Shows each set inline
// as "1 - 30m - 13sec" (or "1 - 30sec - 50m" in time mode) rather than
// a bare list of numbers, so the fixed value doesn't have to be
// remembered separately while reading results back.
function TimedSprintsInput({ sets, mode, fixedValue, onChange }) {
  // Starts with one empty result box ready to type in (like the other
  // results inputs) -- nothing is saved until something is typed.
  const [localSets, setLocalSets] = useState(() => (sets && sets.length) ? sets : [{ value: '', isRest: false }])
  function update(i, patch) {
    const next = [...localSets]
    next[i] = { ...next[i], ...patch }
    setLocalSets(next)
    onChange(next)
  }
  function add() {
    const next = [...localSets, { value: '', isRest: false }]
    setLocalSets(next)
    onChange(next)
  }
  function remove(i) {
    const next = localSets.filter((_, idx) => idx !== i)
    setLocalSets(next)
    onChange(next)
  }
  const resultUnit = mode === 'time' ? 'm' : 'sec'
  const activeSets = localSets.filter(s => !s?.isRest && s?.value !== '' && s?.value != null) // empty boxes don't count as sets
  const numericResults = activeSets.map(s => parseFloat(s?.value)).filter(v => !isNaN(v))
  const fixedNum = parseFloat(fixedValue)
  // Time mode: results ARE distances, each took the fixed time --
  // total distance sums the results, total time is set-count x fixed time.
  // Distance mode: results ARE times, each covered the fixed distance --
  // total time sums the results, total distance is set-count x fixed distance.
  const totalTime = mode === 'time'
    ? (isNaN(fixedNum) ? null : (activeSets.length * fixedNum))
    : (numericResults.length ? numericResults.reduce((a, b) => a + b, 0) : null)
  const totalDistance = mode === 'time'
    ? (numericResults.length ? numericResults.reduce((a, b) => a + b, 0) : null)
    : (isNaN(fixedNum) ? null : (activeSets.length * fixedNum))

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
        {localSets.map((s, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--text-tertiary)', width: 14, flexShrink: 0 }}>{i + 1}</span>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', flexShrink: 0 }}>{fixedValue || '—'}</span>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>–</span>
            {s?.isRest ? (
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)', fontStyle: 'italic', flex: 1 }}>rest</span>
            ) : (
              <input type="number" inputMode="decimal" value={s?.value ?? ''} onChange={e => update(i, { value: e.target.value })}
                placeholder={mode === 'time' ? 'e.g. 50' : 'e.g. 13'}
                style={{ width: 64, padding: '4px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 12, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }} />
            )}
            {!s?.isRest && <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{resultUnit}</span>}
            <button type="button" onClick={() => update(i, { isRest: !s?.isRest })}
              style={{ fontSize: 10, background: s?.isRest ? '#EF9F2720' : 'none', border: '1px solid var(--border-strong)', borderRadius: 6, padding: '3px 6px', cursor: 'pointer', color: s?.isRest ? '#EF9F27' : 'var(--text-tertiary)', fontFamily: 'var(--font-sans)' }}>
              {s?.isRest ? '✓ Rest' : 'Rest?'}
            </button>
            <button onClick={() => remove(i)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 14, padding: 0 }}>×</button>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-sm" onClick={add} style={{ fontSize: 11, marginBottom: 10 }}>+ Add set</button>
      <SaveBar />
      <div style={{ display: 'flex', gap: 14, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Total time: <strong style={{ color: 'var(--text)' }}>{totalTime != null ? `${totalTime}sec` : '—'}</strong></span>
        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Total distance: <strong style={{ color: 'var(--text)' }}>{totalDistance != null ? `${totalDistance}m` : '—'}</strong></span>
      </div>
    </div>
  )
}

// Two fields per set -- e.g. Watt Bike's Wattage + Distance, each with
// its own appropriately-formatted input
function DualSetInput({ sets, onChange, fields }) {
  // Local state, seeded once from the incoming prop. Deliberately NOT
  // re-synced from props on every change -- each keystroke triggers an
  // async save, and if the person types into multiple sets quickly
  // (before the previous save round-trips and updates the parent),
  // reading from the `sets` prop again would use a stale snapshot
  // that's missing what was just typed, silently losing it. Building
  // on local state instead means every edit always builds on the
  // very latest value typed, not on whatever the parent has caught
  // up to saving yet.
  const [localSets, setLocalSets] = useState(() => sets.length ? sets : [Object.fromEntries(fields.map(f => [f.key, '']))])

  function update(i, field, val) {
    const next = [...localSets]
    next[i] = { ...next[i], [field]: val }
    setLocalSets(next)
    onChange(next)
  }
  function add() {
    const next = [...localSets, Object.fromEntries(fields.map(f => [f.key, '']))]
    setLocalSets(next)
    onChange(next)
  }
  function remove(i) {
    const next = localSets.filter((_, idx) => idx !== i)
    setLocalSets(next)
    onChange(next)
  }
  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 6 }}>
        {localSets.map((s, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 10, color: 'var(--text-tertiary)', width: 14 }}>{i + 1}</span>
            {fields.map(f => (
              <input key={f.key} type={f.type || 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined}
                value={s[f.key] || ''} onChange={e => update(i, f.key, e.target.value)} placeholder={f.placeholder}
                style={{ width: 78, padding: '4px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 12, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }} />
            ))}
            <button onClick={() => remove(i)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 14, padding: 0 }}>×</button>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-sm" onClick={add} style={{ fontSize: 11 }}>+ Add set</button>
      <SaveBar />
    </div>
  )
}

// Manual interval builder: separate "seconds on" / "seconds off" number
// boxes, combined into the same "X seconds on Y seconds off" text used
// by the presets, so it stores and displays identically either way.
function OnOffInput({ onAdd }) {
  return <OnOffBoxes onAdd={onAdd} colour="#E24B4A" />
}

// A free-text field with an explicit Save button, for anywhere a
// question/answer just needs "type something, then press Save" rather
// than silently saving on blur (which gave no feedback that anything
// had actually been saved). Uses an uncontrolled input + ref rather
// than passing value/onChange, so the parent doesn't need its own
// piece of draft state for every single field -- there are dozens of
// these across the PDP.
function SavableField({ defaultValue, placeholder, onSave, type = 'text', rows, style, inputStyle, stack }) {
  const ref = useRef(null)
  return (
    <div style={{ display: 'flex', flexDirection: stack ? 'column' : 'row', gap: stack ? 8 : 4, alignItems: stack ? 'stretch' : rows ? 'flex-start' : 'center', ...style }}>
      {rows ? (
        <textarea ref={ref} defaultValue={defaultValue || ''} placeholder={placeholder} rows={rows} data-kc-savable="1"
          onInput={e => { e.currentTarget.dataset.dirty = '1' }} style={{ flex: 1, resize: 'vertical', ...inputStyle }} />
      ) : (
        <input ref={ref} type={type} defaultValue={defaultValue || ''} placeholder={placeholder} data-kc-savable="1"
          onInput={e => { e.currentTarget.dataset.dirty = '1' }} style={{ flex: 1, ...inputStyle }} />
      )}
      <button type="button" className="btn btn-sm" style={stack ? { width: '100%', justifyContent: 'center' } : { fontSize: 11, flexShrink: 0 }}
        data-kc-save="1" onClick={() => { onSave(ref.current?.value ?? ''); if (ref.current) delete ref.current.dataset.dirty; if (stack && ref.current) ref.current.value = '' }}>{stack ? 'Save entry' : 'Save'}</button>
    </div>
  )
}

function MacroPie({ carbs, fat, protein, size = 76 }) {
  const total = carbs + fat + protein || 1
  const r = size / 2 - 7
  const circumference = 2 * Math.PI * r
  const segments = [
    { value: carbs, colour: '#EF9F27' },
    { value: fat, colour: '#E24B4A' },
    { value: protein, colour: '#378ADD' },
  ]
  let offset = 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <g transform={`rotate(-90 ${size/2} ${size/2})`}>
        {segments.map((seg, i) => {
          const len = (seg.value / total) * circumference
          const el = (
            <circle key={i} cx={size/2} cy={size/2} r={r} fill="none" stroke={seg.colour} strokeWidth={12}
              strokeDasharray={`${len} ${circumference - len}`} strokeDashoffset={-offset} />
          )
          offset += len
          return el
        })}
      </g>
    </svg>
  )
}

function isWellbeingQComplete(key, w) {
  if (!w) return false
  switch (key) {
    case 'sleep': return !!(w.sleep?.hours || w.sleep?.efficiency) && !w.sleep?.unconfirmed   // ⌚ auto-filled sleep counts once confirmed
    case 'nutrition': return !!(w.nutrition?.targetPreset || w.nutrition?.quality)
    case 'hydration': return !!(w.hydration?.total > 0)
    case 'outdoors': return !!(w.outdoors?.totalMinutes > 0 || w.outdoors?.stepsGoal)   // minutes, or the steps target confirmed from a wearable
    case 'talk': return !!(w.talk?.count > 0)
    case 'screenFree': return !!(w.screenFree?.hours || w.screenFree?.custom)
    case 'journal': return !!(w.journal?.count > 0 || w.journal?.privateJournal)
    case 'creative': return !!(w.creative?.count > 0)
    case 'productivity': return !!(w.productivity?.count > 0)
    default: return false
  }
}

// Test module category groupings, mirroring the log form's structure.
// Uses the exact same test-name keys already used in stored session
// data (test: { [name]: value }), so nothing already recorded is lost.
// Physical section groupings for Running/Watt bike/Bodyweight/Stretch
// flows -- each writes into the exact same fields the log form and
// results charts already use, so nothing already recorded is affected.
// SnC (Strength and Conditioning) -- generic numbered routine presets,
// since routines vary a lot and are best described by the coach rather
// than picked from a fixed exercise list. A "description" field lets
// the coach write in what the routine actually consists of.
const SNC_ROUTINE_PRESETS = ['Routine 1', 'Routine 2', 'Routine 3', 'Routine 4']

// Maps a class's day_of_week label to actual JS day-of-week numbers,
// and converts a "HH:MM" time into a 0-100% vertical position within
// a 06:00-22:00 day range, for the Sessions calendar/weekly timetable.
// 💡 Training tips shown on the Notes page (add more lines here)
const TRAINING_TIPS = [
  'When preparing for a session, try to recap what you worked on last session.',
]
const DAY_TO_JS_DAYS = {
  Monday: [1], Tuesday: [2], Wednesday: [3], Thursday: [4], Friday: [5], Saturday: [6], Sunday: [0],
  'Mon/Fri': [1, 5], 'Tue/Thu': [2, 4],
}
const DAY_TIMELINE_START_MIN = 6 * 60
const DAY_TIMELINE_END_MIN = 22 * 60
function timeToTimelinePercent(timeStr) {
  if (!timeStr) return null
  const [h, m] = timeStr.split(':').map(Number)
  if (Number.isNaN(h)) return null
  const mins = h * 60 + (m || 0)
  const pct = ((mins - DAY_TIMELINE_START_MIN) / (DAY_TIMELINE_END_MIN - DAY_TIMELINE_START_MIN)) * 100
  return Math.max(0, Math.min(100, pct))
}
// PDP "Check" category keys -- used to read any items sent to the
// timetable from the PDP, for display on the Sessions calendar/weekly
// timetable here. These are the actionable "work on"/"to do" style
// categories (maintain/winning-ways notes aren't scheduled tasks) --
// must match this file's own PDP_SECTIONS keys (the coach's file has a
// separate, richer 4-column-per-category schema with its own matching
// constant, not shared with this one).
// Groups the flat PDP_SECTIONS list into scopes (general + each PDP
// column) so "Maintain"/"To work on" items can reveal their matching
// "To do" section for that same scope, rather than every section
// always being shown as its own separate, always-visible card.
const PDP_SCOPES = [
  // general scope hidden with the General PDP lists (Nov 2026) -- its sections no longer exist here
  { key: 'psychology', notes: 'psychology_notes',  maintain: 'psychology_maintain', work_on: 'psychology_work_on',    to_do: 'psychology_what_to_do' },
  { key: 'tech',       notes: 'tech_notes',        maintain: 'tech_maintain',       work_on: 'tech_work_on',          to_do: 'tech_what_to_do' },
  { key: 'tact',       notes: 'tact_notes',        maintain: 'tact_maintain',       work_on: 'tact_work_on',          to_do: 'tact_what_to_do' },
  { key: 'physical',   notes: 'physical_notes',    maintain: 'physical_maintain',   work_on: 'physical_work_on',      to_do: 'physical_what_to_do' },
  { key: 'skill',      notes: 'skill_notes',       maintain: 'skill_maintain',      work_on: 'skill_work_on',         to_do: 'skill_what_to_do' },
]

// Which sections support scheduling onto the Weekly Timetable via
// "Add to calendar" -- moved to the "to do" sections (previously
// "work_on"), since to-dos are the actionable items that make sense
// to put a date/time against.
const PDP_TIMETABLE_SECTION_KEYS = ['what_to_do', 'psychology_what_to_do', 'tech_what_to_do', 'tact_what_to_do', 'physical_what_to_do', 'skill_what_to_do']
function isToDoSectionKey(key) {
  return PDP_TIMETABLE_SECTION_KEYS.includes(key)
}

// Tactical development presets -- multi-select per category, note
// added once selected (same pattern as Techniques).
export const TACTICAL_CATEGORIES = {
  'Fight Analysis': [
    'Watch one full fight and identify the winning tactics.',
    'Watch the same fight twice—once focusing on each fighter.',
    'Watch fights round by round and score them yourself.',
    'Identify the moment the momentum changed.',
    'Count successful jabs, counters, or kicks.',
    'Identify every tactical adjustment made by each corner.',
    'Compare an amateur and professional version of the same fighter.',
    'Study fighters with different styles (pressure, counter, out-boxer, etc.).',
  ],
  'Pattern Recognition': [
    'Predict the next combination before it happens.',
    'Pause footage and decide what you would do next.',
    'Identify repeated habits in each fighter.',
    'Spot defensive weaknesses.',
    'Identify favourite exits after combinations.',
    'Predict which fighter is controlling the distance.',
    'Identify who is dictating the pace.',
    'Recognise feints that consistently create openings.',
  ],
  'Tactical Journaling': [
    'Write three things you learned from every fight you watch.',
    'Keep a "Lessons from Champions" notebook.',
    'Record mistakes you repeatedly make.',
    'Write one tactical goal for the next session.',
    'Create a strengths and weaknesses list.',
    'Keep an "opponent types" journal.',
    'Record combinations that worked well.',
    'Reflect on how you handled pressure.',
  ],
  'Game Planning': [
    'Build a game plan for different opponent styles.',
    'Design first-round strategies.',
    "Plan what to do if you're ahead on points.",
    "Plan what to do if you're behind.",
    'Prepare opening combinations.',
    'Prepare defensive responses to common attacks.',
    'Develop multiple plans (Plan A, B and C).',
    'Write a between-round adjustment checklist.',
  ],
  'Visualisation': [
    'Mentally rehearse walking into the ring.',
    'Visualise defending against difficult opponents.',
    'Imagine solving tactical problems calmly.',
    'Picture successful counters.',
    'Rehearse winning the final round.',
    'Visualise escaping pressure.',
    'Mentally perform perfect footwork.',
    'Imagine executing your game plan from start to finish.',
  ],
  'Opponent Study': [
    'Research different fighting styles.',
    'Learn common habits of southpaws.',
    'Study pressure fighters.',
    'Study counter fighters.',
    'Study tall versus short fighters.',
    'Learn the strengths and weaknesses of each style.',
    'Analyse previous opponents if available.',
  ],
  'Coaching Mindset': [
    'Explain tactics to someone else.',
    'Draw ring diagrams and movement patterns.',
    'Sketch combinations and likely reactions.',
    'Build tactical flowcharts.',
    '"If this happens, then I\'ll do this" decision trees.',
    'Design sparring scenarios for yourself.',
    'Write coaching notes from fights you watch.',
  ],
  'Mental Performance': [
    'Practise concentration exercises.',
    'Improve observation skills by noticing small details in everyday life.',
    'Train patience through puzzles or strategy games.',
    'Develop emotional control through breathing practice.',
    'Reflect on decision-making after competitions.',
    'Read books on sports psychology and performance.',
    'Study leadership and communication.',
    'Learn how elite athletes prepare mentally.',
  ],
  'Self-Review': [
    'What did I do well?',
    'What tactical mistakes did I make?',
    'What surprised me?',
    'What patterns did I notice?',
    'What would I change next time?',
    'What will I focus on in my next session?',
    'What is one habit I want to improve this week?',
    'What is one strength I should continue developing?',
  ],
}

// Technique presets -- multi-select per category, note added once
// selected. Two styles (Boxing/Kickboxing), each split into several
// named categories.
export const TECHNIQUE_STYLES = [
  { style: 'Boxing', categories: {
    'Stance & Movement': ['Orthodox stance', 'Southpaw stance', 'Fighting stance', 'High guard', 'Peek-a-boo guard', 'Philly Shell (shoulder roll)', 'Long guard', 'Foot positioning', 'Forward step', 'Backward step', 'Side step', 'Pivot', 'L-step', 'Shuffle', 'Circle left/right', 'Ring cutting', 'Angle changes', 'Weight transfer', 'Bounce movement', 'Set and fire'],
    'Offensive Punches': ['Jab', 'Double jab', 'Triple jab', 'Power jab', 'Flick jab', 'Body jab', 'Cross', 'Straight right/left', 'Lead hook', 'Rear hook', 'Check hook', 'Body hook', 'Lead uppercut', 'Rear uppercut', 'Shovel hook', 'Overhand right', 'Overhand left', 'Corkscrew punch', 'Long hook', 'Short hook'],
    'Defence': ['High guard', 'Parry', 'Catch', 'Slip inside', 'Slip outside', 'Bob and weave', 'Duck', 'Pull back', 'Shoulder roll', 'Elbow block', 'Forearm block', 'Step back defence', 'Pivot defence', 'Clinch', 'Frame'],
    'Counter Punching': ['Slip jab-cross', 'Pull counter', 'Check hook', 'Counter uppercut', 'Parry jab-cross', 'Catch and shoot', 'Body counter', 'Angle counter', 'Shoulder roll counter'],
    'Feints': ['Jab feint', 'Shoulder feint', 'Hip feint', 'Foot feint', 'Level change', 'Hand feint', 'Rhythm change', 'Eye feint'],
    'Inside Fighting': ['Short hooks', 'Short uppercuts', 'Body ripping', 'Framing', 'Head positioning', 'Clinch control', 'Bumping', 'Shoulder pressure'],
    'Ring Craft': ['Corner escape', 'Cutting off the ring', 'Rope work', 'Pressure fighting', 'Counter fighting', 'Out-boxing', 'Distance management', 'Tempo control'],
  }},
  { style: 'Kickboxing', categories: {
    'Stance & Footwork': ['Orthodox stance', 'Southpaw stance', 'Fighting stance', 'High guard', 'Long guard', 'Bounce movement', 'Step and slide', 'Pivot', 'L-step', 'Side step', 'Circle movement', 'Ring control', 'Angle changes'],
    'Punches': ['Jab', 'Cross', 'Lead hook', 'Rear hook', 'Lead uppercut', 'Rear uppercut', 'Overhand', 'Body shots', 'Shovel hook', 'Spinning back fist (ruleset dependent)'],
    'Lead Leg Kicks': ['Front kick (Teep)', 'Snap front kick', 'Push kick', 'Front leg round kick', 'Front leg side kick', 'Front leg hook kick', 'Front leg axe kick'],
    'Rear Leg Kicks': ['Rear round kick', 'Body round kick', 'Low kick', 'High kick', 'Rear push kick', 'Side kick', 'Hook kick', 'Axe kick', 'Head knee'],
    'Spinning Techniques': ['Spinning back kick', 'Spinning hook kick', 'Spinning heel kick', 'Tornado kick', 'Jump spinning back kick', 'Jump spinning hook kick', 'Jump spinning heel kick'],
    'Defensive Skills': ['High guard', 'Long guard', 'Shin block', 'Knee check', 'Leg check', 'Catch kick', 'Scoop kick', 'Parry', 'Slip', 'Duck', 'Pull back', 'Clinch', 'Footwork defence'],
    'Sweeps & Dumps (Ruleset Dependent)': ['Inside sweep', 'Outside sweep', 'Catch-and-sweep', 'Off-balancing'],
    'Counters': ['Check-return kick', 'Catch-return kick', 'Slip-cross', 'Pull-cross', 'Counter low kick', 'Counter teep', 'Counter knee', 'Counter spinning kick'],
    'Feints': ['Jab feint', 'Kick feint', 'Teep feint', 'Shoulder feint', 'Hip feint', 'Step feint', 'Level change', 'Rhythm change'],
    'Advanced Skills': ['Switch kick', 'Question mark kick', 'Brazilian kick', 'Crescent kick', 'Jump side kick', 'Flying side kick', 'Rolling thunder kick (ruleset dependent)', 'Fake-low to high kick', 'Fake-teep to round kick', 'Angle kick setups'],
  }},
]

const RUN_CATEGORY_CARDS = [
  { key: 'Timed Sprints', label: 'Timed Sprints', icon: '⚡' },
  { key: 'Timed Distance Run', label: 'Timed Distance Run', icon: '🏁' },
  { key: 'Interval', label: 'Interval', icon: '🔁', resultLabel: 'Distance covered (km)', hasOnOffInput: true },
]
const RUN_PRESET_TESTS = {
  'Timed Sprints': ['30m', '40m', '50m', '100m', '200m', '300m', '400m', '600m', '800m'],
  'Timed Distance Run': ['1600m', '2000m', '4800m', '5000m', '10000m', '15000m'],
  'Interval': [
    '1 min on 1 min jog track distance',
    '1 min 30 sec on 1 min jog track distance',
    '2 min on 1 min jog track distance',
    '3 min on 1 min jog track distance',
    '10 seconds on 10 seconds jog track distance',
    '20 seconds on 20 seconds jog track distance',
    'Suicides 20 seconds on 10 seconds off',
    '3,2,1',
    '30 seconds',
    '25 seconds',
    '20 seconds',
  ],
}
// Used for Timed Sprints when "time" mode is picked (the fixed value is
// a time, e.g. "everyone sprints for 30sec", and the result entered
// per set is the distance covered).
const TIMED_SPRINTS_TIME_PRESETS = ['10sec', '20sec', '30sec', '40sec', '60sec']
const WATT_BIKE_PRESETS = {
  output: ['15 seconds on 90 seconds off', '10 seconds on 20 seconds off', '15 seconds on 30 seconds off'],   // '10s on 90s off' removed (Nov 2026) -- old entries still count as Output
  standard: ['20 seconds on 20 seconds off', '20 seconds on 40 seconds off', '30 seconds on 30 seconds off'],
  distance: ['30 seconds on 60 seconds off', '40 seconds on 40 seconds off', '90 seconds on 60 seconds off'],
}
const WATT_BIKE_GROUPS = [
  { key: 'output', label: 'Output interval', icon: '⚡', match: m => [...WATT_BIKE_PRESETS.output, '10 seconds on 90 seconds off'].includes(normalizeIntervalMode(m)) },
  { key: 'standard', label: 'Standard interval', icon: '🚴', match: m => WATT_BIKE_PRESETS.standard.includes(normalizeIntervalMode(m)) },
  { key: 'distance', label: 'Distance interval', icon: '📏', match: m => WATT_BIKE_PRESETS.distance.includes(normalizeIntervalMode(m)) },
]
// Bodyweight now supports multiple exercises selected at once within
// each category, each tracked independently. Entries store an explicit
// `category` field for reliable matching; entries.category is checked
// first, falling back to pattern-matching on the exercise name for any
// data logged before this change, so nothing already recorded is lost.
export const BODYWEIGHT_GROUPS = [
  { key: 'circuit', label: 'Fixed load circuit', icon: '🔴', exercises: ['Red', 'Yellow', 'Green', 'Blue', 'Black'], metric: 'time', durations: null },
  { key: 'compounds', label: 'Compounds', icon: '💪', exercises: ['Dips', 'Push-ups', 'Pull-ups', 'Squats'], metric: 'reps', durations: ['10 seconds', '30 seconds', '1 minute'] },
  { key: 'compound_lifts', label: 'Compound Lifts (Weights)', icon: '🏋️', exercises: ['Bench Press', 'Deadlift', 'Shoulder Press', 'Squat'], metric: 'weight_reps', durations: null },
  { key: 'isometrics', label: 'Isometrics', icon: '🧘', exercises: ['Flat plank', 'Side Plank - Right side up', 'Side Plank - Left side up', 'Bridge', 'Wall sit', 'Half push'], metric: 'time', durations: ['1 min', '2 min', '3 min', '5 min'] },
  { key: 'abs', label: 'Abs circuit', icon: '🔥', exercises: ['Crunches', 'Full sit-ups', 'Side crunch', 'Dorsal raises'], metric: 'reps', durations: ['1 min', '2 min', '3 min', '5 min'] },
]
function bodyweightMatchesGroup(e, grpKey) {
  if (!e) return false
  if (e.category) return e.category === grpKey
  const t = e.type || ''
  if (/circuit/i.test(t)) return grpKey === 'circuit'
  if (/plank|bridge|wall sit|half push/i.test(t)) return grpKey === 'isometrics'
  if (/crunch|sit-?up|dorsal/i.test(t)) return grpKey === 'abs'
  return grpKey === 'compounds'
}

// Each Stretch flow is a fixed named sequence -- the card tracks
// whether the whole flow was completed, not each individual stretch.
// Multiple flows can be marked complete independently of each other.
const STRETCH_FLOWS = [
  { label: 'Stretch flow one', timing: '40 seconds on 20 seconds off', stretches: [
    'Sumo stretch', 'Side lunge stretch (left and right)', 'Lunge stretch (left and right)',
    'Standing - Feet apart toe-touch (left and right)', 'Box Splits Stretch',
    'Box Splits Stretch forward and backward', 'Front Splits (left in front and right in front)',
    'Standing toe-touch stretch',
  ]},
  { label: 'Stretch flow two', timing: '40 seconds on 20 seconds off', stretches: [
    'Seated toe-touch stretch', 'Seated splits forward', 'Seated splits (left and right)',
    'Butterfly stretch', 'Teddy bear stretch (left and right)', 'Frog Splits',
    'Frog Splits forward', 'Frog Splits backward', 'Extended frog (left and right)',
    'Pigeon Stretch (left and right)', 'King pigeon stretch (left and right)',
  ]},
  { label: 'Stretch flow three', timing: '40 seconds on 20 seconds off', stretches: [
    'Look up neck stretch', 'Look down neck stretch', 'Head tilt (left and right)',
    'Head rotation (left and right)', 'Arms in front tank stretch',
    'Arm across the body (left and right)', 'Hand down the back (left and right)',
    'Kneel over hands in forearm stretch', 'Kneel over reach through shoulder stretch',
    'Spiderman lunge rotation and reach both directions (left and right)',
  ]},
]

// Test list lives in src/lib/testResults.js (shared by the athlete app and coach view)

export const MENTALITY_QUESTIONS = [
  { key: 'meditation',      label: 'Meditation',       icon: '🧘' },
  { key: 'visualisation',   label: 'Visualisation',    icon: '🎯' },
  { key: 'chess',           label: 'Play chess',       icon: '♟️' },
  { key: 'reading',         label: 'Reading',          icon: '📖' },
  { key: 'gaming',          label: 'Gaming (combat)',  icon: '🎮' },
  { key: 'eyeTracking',     label: 'Eye tracking drills', icon: '👁' },
  { key: 'coldWater',       label: 'Cold water training', icon: '🧊' },
  { key: 'activeRecovery',  label: 'Active recovery day', icon: '🚶' },
  { key: 'gratitude',       label: 'Self gratitude',   icon: '🙏' },
  { key: 'alterEgo',        label: 'Alter Ego',        icon: '🎭' },
  { key: 'coachability',    label: 'Coachability',     icon: '🤝' },
]
// Simple yes/no prompts for the Coachability card -- all answered
// together and saved as one entry, rather than each being its own
// separate question.
const COACHABILITY_PROMPTS = [
  { key: 'listened', label: 'Listened to feedback today' },
  { key: 'applied', label: 'Applied corrections given' },
  { key: 'askedQuestions', label: 'Asked questions when unsure' },
  { key: 'openToChallenge', label: 'Open to being challenged/pushed' },
  { key: 'positiveAttitude', label: 'Kept a positive attitude when corrected' },
  { key: 'listenOrDefend', label: 'When corrected, does the athlete listen or defend themselves?', positiveLabel: 'Listens', negativeLabel: 'Defends' },
  { key: 'appliesInstruction', label: 'When given an instruction, do they actually attempt to apply it?' },
  { key: 'solutionOrExcuse', label: 'When something goes wrong, do they look for a solution or an excuse?', positiveLabel: 'Solution', negativeLabel: 'Excuse' },
  { key: 'egoAside', label: 'Can they put their ego aside long enough to learn?' },
  { key: 'behaviourChanges', label: 'Does their behaviour change after feedback, or does the coach have to keep repeating the same message?', positiveLabel: 'Changes', negativeLabel: 'Repeats' },
]
const VIDEO_ANALYSIS_OPTIONS = ['Self in competition', 'Self in training', 'Elite athlete in competition', 'Elite athlete in training']
const MEDITATION_TYPE_OPTIONS = ['Guided meditation', 'Breathing meditation', 'Body scan meditation', 'Mindfulness meditation', 'Silent meditation', 'Other']
const VISUALISATION_OPTIONS = ['Performing a technique', 'Performing in competition']
// Full structured templates -- 5 performance areas each, with ~10
// specific types per area. "General" keeps the original short option
// list so nothing that was already there is lost.
const MEDITATION_CATEGORIES = [
  { key: 'general', label: 'General', description: '', types: MEDITATION_TYPE_OPTIONS.map(name => ({ name })) },
  { key: 'calm', label: 'Calm', description: 'Control Your Arousal', types: [
    { name: 'Breath-focused meditation', howTo: 'Sit comfortably, breathe naturally, and rest your attention on the sensation of each breath in and out.' },
    { name: 'Box breathing', howTo: 'Breathe in for 4, hold for 4, breathe out for 4, hold for 4. Repeat.' },
    { name: 'Slow controlled breathing', howTo: 'Breathe in for 4, breathe out for 6-8, making the exhale longer than the inhale.' },
    { name: 'Body scan meditation', howTo: 'Slowly move your attention from your feet up to your head, noticing tension in each area and letting it soften.' },
    { name: 'Progressive relaxation', howTo: 'Tense each muscle group for 5 seconds, then release, working from feet to head.' },
    { name: 'Pre-fight calming meditation', howTo: 'Sit quietly for 5-10 minutes before the fight, using slow breathing to settle nerves and focus the mind.' },
    { name: 'Between-round breathing reset', howTo: 'On the stool, take 3-4 slow breaths in for 4, out for 6, to bring the heart rate down.' },
    { name: 'Post-training relaxation', howTo: 'Lie or sit still for a few minutes after training, breathing slowly and letting the body settle.' },
    { name: 'Competition-nerves meditation', howTo: 'Acknowledge the nerves without fighting them, breathe slowly, and remind yourself nerves mean you\'re ready.' },
    { name: 'Grounding meditation', howTo: 'Notice 5 things you can feel/hear/see around you to bring your attention fully into the present moment.' },
  ]},
  { key: 'focus', label: 'Focus', description: 'Control Your Attention', types: [
    { name: 'Mindfulness meditation', howTo: 'Sit quietly and notice thoughts as they arise, without judging them, gently returning attention to the breath.' },
    { name: 'Present-moment meditation', howTo: 'Focus entirely on what is happening right now — sounds, sensations, breath — letting go of past or future thoughts.' },
    { name: 'Single-point focus', howTo: 'Pick one object (a candle, a spot on the wall, your breath) and hold your attention on it, refocusing whenever it wanders.' },
    { name: 'Breath concentration', howTo: 'Count each breath cycle up to 10, then start again, using the counting to anchor your attention.' },
    { name: 'Sound-focused meditation', howTo: 'Focus purely on the sounds around you, near and far, without labelling or judging them.' },
    { name: 'Sensory awareness', howTo: 'Cycle attention through each sense in turn — what you can see, hear, feel, smell — for a minute each.' },
    { name: 'Open-awareness meditation', howTo: 'Let attention rest broadly on whatever arises — thoughts, sounds, sensations — without fixing on any one thing.' },
    { name: 'Distraction-control practice', howTo: 'Deliberately introduce a mild distraction (noise, movement) and practise returning focus to your breath each time.' },
    { name: 'Moving meditation', howTo: 'Walk slowly and deliberately, keeping full attention on the sensation of each step and movement.' },
    { name: 'Mindful shadowboxing', howTo: 'Shadowbox slowly and deliberately, keeping full attention on technique and breathing rather than going through the motions.' },
  ]},
  { key: 'confidence', label: 'Confidence', description: 'Control Your Mindset', types: [
    { name: 'Confidence meditation', howTo: 'Sit quietly and bring to mind a time you performed well, holding that feeling in your body for a few minutes.' },
    { name: 'Positive self-talk meditation', howTo: 'Repeat a short, positive phrase about yourself slowly and deliberately, in time with your breathing.' },
    { name: 'Strengths-focused meditation', howTo: 'Bring to mind 3 of your genuine strengths as an athlete, and sit with the feeling each one brings.' },
    { name: 'Achievement reflection', howTo: 'Recall a specific achievement in detail — what happened, how it felt — and let that feeling settle.' },
    { name: 'Gratitude meditation', howTo: 'Bring to mind 3 things you\'re grateful for right now, sitting with the feeling each one brings.' },
    { name: 'Preparation-trust meditation', howTo: 'Reflect on the training you\'ve put in, reminding yourself that the work is done and you can trust it.' },
    { name: 'Cue-word meditation', howTo: 'Pick one word (e.g. "strong", "calm") and repeat it slowly in time with your breath for a few minutes.' },
    { name: 'Positive affirmation practice', howTo: 'Repeat a short affirmation ("I am prepared", "I am ready") slowly, several times, with full attention.' },
    { name: 'Self-belief meditation', howTo: 'Sit quietly and bring to mind evidence of your own ability, letting the feeling of self-belief grow.' },
    { name: 'Pre-competition confidence routine', howTo: 'Run through a short, familiar sequence of breathing plus a confidence phrase before competing.' },
  ]},
  { key: 'emotions', label: 'Emotions', description: 'Control Your Reactions', types: [
    { name: 'Thought-observation meditation', howTo: 'Watch your thoughts come and go like clouds, without getting pulled into them or judging them.' },
    { name: 'Acceptance meditation', howTo: 'Notice whatever feeling is present and let it be there without trying to change or fight it.' },
    { name: 'Emotional-awareness meditation', howTo: 'Sit quietly and name whatever emotion is present, noticing where you feel it in the body.' },
    { name: 'Pressure meditation', howTo: 'Bring to mind a pressured situation, notice the reaction it creates, and practise breathing slowly through it.' },
    { name: 'Reset meditation', howTo: 'Take 3-5 slow breaths, deliberately letting go of whatever just happened before moving on.' },
    { name: 'Mistake-release meditation', howTo: 'Bring the mistake to mind briefly, acknowledge it, then consciously let it go with an exhale.' },
    { name: 'Frustration-control meditation', howTo: 'Notice the frustration in the body, breathe slowly into it, and let the intensity reduce before reacting.' },
    { name: 'Non-judgement mindfulness', howTo: 'Notice thoughts and feelings as they are, without labelling them good or bad.' },
    { name: 'Staying-composed meditation', howTo: 'Practise slow, steady breathing while picturing a scenario that normally rattles you, staying calm throughout.' },
    { name: "Respond-don't-react practice", howTo: 'Before responding to anything, pause for one breath first, so the response is chosen rather than automatic.' },
  ]},
  { key: 'recovery', label: 'Recovery', description: 'Control Your Reset', types: [
    { name: 'Post-training meditation', howTo: 'Sit or lie quietly for a few minutes after training, breathing slowly and letting the nervous system settle.' },
    { name: 'Relaxation meditation', howTo: 'Lie down, breathe slowly, and consciously relax each part of the body in turn.' },
    { name: 'Sleep meditation', howTo: 'Lie in bed, breathe slowly, and let the body relax fully, releasing the need to control anything.' },
    { name: 'Body scan', howTo: 'Move attention slowly from feet to head, releasing tension in each area as you go.' },
    { name: 'Recovery breathing', howTo: 'Breathe in for 4, out for 6-8, for several minutes to activate the body\'s rest-and-recover state.' },
    { name: 'Mental switch-off meditation', howTo: 'Deliberately set aside training/competition thoughts for a set period, refocusing on breath whenever they return.' },
    { name: 'Muscle-relaxation meditation', howTo: 'Tense and release each major muscle group in turn, noticing the contrast between tension and relaxation.' },
    { name: 'Stress-release meditation', howTo: 'Breathe slowly, and with each exhale imagine releasing built-up tension from the day.' },
    { name: 'End-of-day mindfulness', howTo: 'Sit quietly, reflect briefly on the day without judgement, then let it go with a few slow breaths.' },
    { name: 'Positive training reflection', howTo: 'Bring to mind one thing that went well in training today, and sit with that feeling for a minute.' },
  ]},
]
const VISUALISATION_CATEGORIES = [
  { key: 'general', label: 'General', description: '', types: VISUALISATION_OPTIONS.map(name => ({ name })) },
  { key: 'technique', label: 'Technique', description: 'See Yourself Doing It Correctly', types: [
    { name: 'Punch technique visualisation', howTo: 'Vividly picture yourself throwing the punch with perfect technique — stance, rotation, snap, return to guard.' },
    { name: 'Kick technique visualisation', howTo: 'Vividly picture the kick from set-up to impact to recovery, with perfect balance and technique throughout.' },
    { name: 'Defensive technique visualisation', howTo: 'Picture an attack coming and see yourself defending it cleanly — the block, slip or parry, and the return.' },
    { name: 'Combination rehearsal', howTo: 'Mentally run through a full combination, feeling the rhythm and timing between each shot.' },
    { name: 'Footwork visualisation', howTo: 'Picture yourself moving with light, balanced footwork, always in the right position to attack or defend.' },
    { name: 'Head-movement rehearsal', howTo: 'Picture slipping and rolling shots smoothly, staying balanced and in position to counter.' },
    { name: 'Counter-attack visualisation', howTo: 'See the opponent\'s attack coming, picture your defence, then immediately see your counter landing.' },
    { name: 'Distance-control rehearsal', howTo: 'Picture yourself managing range perfectly — staying just out of reach, then closing the distance to attack.' },
    { name: 'Pad-work visualisation', howTo: 'Mentally rehearse a pad combination exactly as your coach calls it, seeing each shot land cleanly.' },
    { name: 'Perfect-execution imagery', howTo: 'Picture your best-ever technique performance in vivid detail — how it looked, felt and sounded.' },
  ]},
  { key: 'tactics', label: 'Tactics', description: 'See the Problem & the Solution', types: [
    { name: 'Opponent-style visualisation', howTo: 'Picture a specific opponent style and mentally rehearse your game plan for dealing with it.' },
    { name: 'Southpaw vs orthodox scenarios', howTo: 'Picture yourself adjusting footwork and angles to deal with the opposite stance.' },
    { name: 'Pressure-fighter scenarios', howTo: 'Picture an opponent walking you down, and see yourself using movement and countering to control the exchange.' },
    { name: 'Counter-fighter scenarios', howTo: 'Picture an opponent who waits and counters, and see yourself using feints and pressure to draw them out.' },
    { name: 'Taller/shorter opponent scenarios', howTo: 'Picture adjusting range, angles and technique choice to deal with the height difference.' },
    { name: 'Range-management visualisation', howTo: 'Picture yourself controlling the range throughout an exchange, staying at your preferred distance.' },
    { name: 'Ring/cage control', howTo: 'Picture yourself controlling position, cutting off the ring/cage and avoiding being trapped on the ropes/fence.' },
    { name: 'Creating openings', howTo: 'Picture setting up an opponent with feints or combinations, then seeing the opening appear and taking it.' },
    { name: 'Tactical adjustment visualisation', howTo: 'Picture a plan not working, then see yourself calmly switching to a different approach mid-round.' },
    { name: 'Plan A, B and C scenarios', howTo: 'Mentally rehearse your main game plan, then picture switching to your backup plans if needed.' },
  ]},
  { key: 'confidence', label: 'Confidence', description: 'See Yourself Succeeding', types: [
    { name: 'Successful-performance visualisation', howTo: 'Picture your whole performance going exactly as you want it to, from start to finish.' },
    { name: 'Winning exchanges', howTo: 'Picture yourself winning exchanges cleanly — landing your shots, avoiding theirs.' },
    { name: 'Executing your best techniques', howTo: 'Picture your best technique or combination landing perfectly under competition pressure.' },
    { name: 'Staying composed', howTo: 'Picture a difficult moment in the fight, and see yourself staying calm and in control throughout.' },
    { name: 'Recovering after mistakes', howTo: 'Picture making a mistake, then immediately see yourself refocusing and performing well straight after.' },
    { name: 'Strong final-round visualisation', howTo: 'Picture yourself finishing the final round strong, pushing the pace when it matters most.' },
    { name: 'Walking confidently to the ring', howTo: 'Picture the walk to the ring/cage — head up, relaxed shoulders, confident and focused.' },
    { name: 'Hearing your name announced', howTo: 'Picture the moment your name is announced, and see yourself feeling calm, ready and confident.' },
    { name: 'Trusting your preparation', howTo: 'Bring to mind your training, and picture yourself performing with full trust in that preparation.' },
    { name: 'Performing at your best', howTo: 'Picture yourself performing at your absolute best, exactly as you\'ve trained to.' },
  ]},
  { key: 'pressure', label: 'Pressure', description: 'See Yourself Handling Difficult Situations', types: [
    { name: 'Being under pressure', howTo: 'Picture a moment of heavy pressure and see yourself staying composed and making good decisions.' },
    { name: 'Opponent starting quickly', howTo: 'Picture an opponent coming out fast, and see yourself staying calm and matching or managing the pace.' },
    { name: 'Losing an early round', howTo: 'Picture being behind early, then see yourself staying calm and working your way back into the fight.' },
    { name: 'Getting tired', howTo: 'Picture the fatigue setting in, and see yourself digging in and maintaining technique and effort anyway.' },
    { name: 'Making a mistake', howTo: 'Picture making an error, then immediately see yourself letting it go and refocusing on the next action.' },
    { name: 'Technique not working', howTo: 'Picture your usual approach not working, and see yourself calmly adjusting to something that does.' },
    { name: 'Facing an aggressive opponent', howTo: 'Picture an aggressive opponent coming forward, and see yourself staying composed and countering effectively.' },
    { name: 'Dealing with crowd noise', howTo: 'Picture a loud, distracting crowd, and see yourself blocking it out and staying focused on the task.' },
    { name: "Receiving a coach's instruction between rounds", howTo: 'Picture your coach giving instructions between rounds, and see yourself listening and applying it immediately.' },
    { name: 'Changing tactics mid-fight', howTo: 'Picture realising a change is needed mid-fight, and see yourself calmly switching approach without panic.' },
    { name: 'Staying disciplined when frustrated', howTo: 'Picture a frustrating moment, and see yourself staying disciplined rather than reacting emotionally.' },
    { name: 'Finishing strongly', howTo: 'Picture the final moments of the fight, and see yourself finishing on your terms with a strong effort.' },
  ]},
  { key: 'performance', label: 'Performance', description: 'See the Whole Competition', types: [
    { name: 'Arriving at the venue', howTo: 'Picture arriving at the venue, feeling settled and focused, going through your normal routine.' },
    { name: 'Weigh-in', howTo: 'Picture the weigh-in going smoothly, staying calm and business-like throughout.' },
    { name: 'Changing room', howTo: 'Picture the changing room before the fight — your routine, your kit, your headspace.' },
    { name: 'Wrapping hands', howTo: 'Picture your hands being wrapped, using this quiet moment to settle your focus.' },
    { name: 'Warming up', howTo: 'Picture your warm-up routine, feeling your body and mind coming to full readiness.' },
    { name: 'Walking to the ring', howTo: 'Picture the walk-out, feeling calm, focused and ready for what\'s ahead.' },
    { name: 'Opening bell', howTo: 'Picture the opening bell going, and see yourself starting exactly as planned.' },
    { name: 'First exchange', howTo: 'Picture the very first exchange of the fight going well, landing clean and staying composed.' },
    { name: 'Following the game plan', howTo: 'Picture yourself sticking to the game plan you and your coach agreed on.' },
    { name: 'Listening to the corner', howTo: 'Picture your corner giving instructions between rounds, and see yourself taking it in and using it.' },
    { name: 'Between-round recovery', howTo: 'Picture the minute between rounds — breathing, recovering, resetting for the next round.' },
    { name: 'Tactical adjustments', howTo: 'Picture making a tactical change mid-fight based on what you\'re seeing, and it working well.' },
    { name: 'Final round', howTo: 'Picture the final round, giving everything you have left, finishing the way you want to.' },
    { name: 'End of competition', howTo: 'Picture the final bell, and see yourself feeling proud of the effort you gave, regardless of outcome.' },
    { name: 'Post-fight reflection', howTo: 'Picture yourself afterwards, calmly reflecting on what went well and what to work on next.' },
  ]},
]
const ACTIVE_RECOVERY_OPTIONS = ['Swimming', 'Walking', 'Yoga']

// a mentality focus option is a category (e.g. Meditation -> Recovery); entries store the type (Recovery breathing)
function inMentalCat(key, sub, e) {
  const cats = key === 'meditation' ? MEDITATION_CATEGORIES : key === 'visualisation' ? VISUALISATION_CATEGORIES : null
  const c = cats?.find(x => String(x.label).toLowerCase() === String(sub || '').trim().toLowerCase())
  const t = String(e?.type || e?.item || '').trim().toLowerCase()
  return !!(c && t && c.types.some(x => String(x.name).toLowerCase() === t))
}
function isMentalityQComplete(key, m) {
  if (!m) return false
  switch (key) {
    case 'videoAnalysis': return !!(m.videoAnalysis?.entries?.length > 0)
    case 'meditation': return !!(m.meditation?.entries?.length > 0)
    case 'visualisation': return !!(m.visualisation?.entries?.length > 0)
    case 'chess': return !!(m.chess?.count > 0)
    case 'reading': return !!(m.reading?.count > 0)
    case 'gaming': return !!(m.gaming?.count > 0)
    case 'eyeTracking': return !!(m.eyeTracking?.count > 0)
    case 'coldWater': return !!(m.coldWater?.count > 0)
    case 'activeRecovery': return !!(m.activeRecovery?.entries?.length > 0)
    case 'gratitude': return !!(m.gratitude?.count > 0)
    case 'coachability': return !!m.coachability && Object.values(m.coachability).filter(v => typeof v === 'boolean').length >= COACHABILITY_PROMPTS.length   // done (and scored) once every question is answered
    default: return false
  }
}

// Some athletes have historic Watt Bike entries saved as shorthand
// (e.g. "15-90" from an old free-text "Custom" entry) that mean the same
// thing as the newer full-text options (e.g. "15 seconds on 90 seconds
// off - Output (wattage)"). Normalizing here means these don't show up
// as separate, duplicate sub-types.
// A date is "on holiday" (excluded from attendance %) if either:
// - any club-wide holiday (class_id null) covers it, or
// - EVERY one of the classes that would have run that weekday for
//   this athlete is individually covered by a per-class holiday for
//   that same date
function isDateOnHoliday(dateStr, holidays, classIdsForThatWeekday, studentId) {
  // A row with only student_id set (no class_id) is an individual
  // override, not club-wide -- must be excluded from the "no class_id
  // at all" club-wide check, or it would incorrectly apply to everyone.
  const clubWide = holidays.some(h => !h.class_id && !h.student_id && h.start_date <= dateStr && h.end_date >= dateStr)
  if (clubWide) return true
  if (studentId && holidays.some(h => h.student_id === studentId && !h.class_id && h.start_date <= dateStr && h.end_date >= dateStr)) return true
  if (!classIdsForThatWeekday || classIdsForThatWeekday.length === 0) return false
  return classIdsForThatWeekday.every(cid =>
    holidays.some(h => h.class_id === cid && (!h.student_id || h.student_id === studentId) && h.start_date <= dateStr && h.end_date >= dateStr)
  )
}

function normalizeIntervalMode(raw) {
  if (!raw) return raw
  let s = String(raw).trim()
  const shorthand = s.match(/^(\d+)\s*-\s*(\d+)$/)
  if (shorthand) {
    const [, on, off] = shorthand
    s = `${on} seconds on ${off} seconds off`
  }
  return s.replace(/\s*-\s*(Output \(wattage\)|Distance \(km\))\s*$/i, '').trim()
}

// Display-only compact form of an interval label -- "30 seconds on 30
// seconds off" shows as "30-30" instead. The underlying stored/matched
// value (normalizeIntervalMode above) is untouched, so existing data
// and preset matching both keep working exactly as before; this only
// changes what's rendered on screen.
function formatIntervalLabel(raw) {
  if (!raw) return raw
  const s = String(raw).trim()
  const m = s.match(/^(\d+)\s*seconds?\s*on\s*(\d+)\s*seconds?\s*(?:on|off|jog track distance)?/i)
  return m ? `${m[1]}-${m[2]}` : s
}

// Running/Watt bike/Bodyweight now support multiple entries per
// session (like Test does), but existing historic data was saved as a
// single object rather than an array. This normalizes both shapes to
// an array transparently, so nothing already recorded is lost.
function toEntries(val) {
  if (Array.isArray(val)) return val
  if (val && typeof val === 'object' && Object.keys(val).length > 0) return [val]
  return []
}

// Generic radar/spider chart -- axes is [{ label, value (0-100), colour }].
// Hand-rolled SVG to match this file's existing custom-chart approach
// (see LineChart below) rather than pulling in a charting library.
function RadarChart({ axes, size = 280, onAxisClick, activeLabel }) {
  const cx = size / 2, cy = size / 2
  const maxR = size / 2 - 46 // leave room for axis labels
  const n = axes.length
  const angleFor = i => (Math.PI * 2 * i) / n - Math.PI / 2
  const pointFor = (i, pct) => {
    const angle = angleFor(i)
    const r = (Math.max(0, Math.min(100, pct ?? 0)) / 100) * maxR
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)]
  }
  const dataPoints = axes.map((a, i) => pointFor(i, a.value)).map(p => p.join(',')).join(' ')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <svg viewBox={`0 0 ${size} ${size}`} style={{ width: '100%', maxWidth: size, height: 'auto' }}>
        {/* Gridlines -- concentric polygons at 25/50/75/100% */}
        {[0.25, 0.5, 0.75, 1].map(t => (
          <polygon key={t}
            points={axes.map((_, i) => pointFor(i, t * 100).join(',')).join(' ')}
            fill="none" stroke="var(--border)" strokeWidth="1" />
        ))}
        {/* Axis lines + labels -- clickable to drill into that axis, even
            when there's no data yet (shown as "No data" rather than 0%,
            since a missing value isn't the same as a genuine 0%). */}
        {axes.map((a, i) => {
          const [x, y] = pointFor(i, 100)
          const labelR = maxR + 22
          const angle = angleFor(i)
          const lx = cx + labelR * Math.cos(angle)
          const ly = cy + labelR * Math.sin(angle)
          const isActive = activeLabel === a.label
          const hasData = a.value != null
          return (
            <g key={a.label} onClick={() => onAxisClick && onAxisClick(a.label)} style={{ cursor: onAxisClick ? 'pointer' : 'default' }}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border)" strokeWidth="1" />
              {isActive && <circle cx={lx} cy={ly - 4} r="30" fill={a.colour + '15'} />}
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="11" fontWeight="600" fill={hasData ? a.colour : 'var(--text-tertiary)'} textDecoration={isActive ? 'underline' : 'none'}>{a.label}</text>
              <text x={lx} y={ly + 13} textAnchor="middle" fontSize="10" fill="var(--text-tertiary)">{hasData ? `${Math.round(a.value)}%` : 'No data'}</text>
            </g>
          )
        })}
        {/* Data shape */}
        <polygon points={dataPoints} fill="#EF9F2730" stroke="#EF9F27" strokeWidth="2" />
        {axes.map((a, i) => {
          const [x, y] = pointFor(i, a.value)
          return a.value != null ? <circle key={a.label} cx={x} cy={y} r="4" fill={a.colour} /> : null
        })}
      </svg>
    </div>
  )
}

function getSubTypeOptions(sorted, key) {
  try {
    if (key === 'running') return [...new Set(sorted.flatMap(s => toEntries(s.running).map(e => e.category)).filter(Boolean))]
    if (key === 'watt_bike') return [...new Set(sorted.flatMap(s => toEntries(s.watt_bike).map(e => normalizeIntervalMode(e.interval_mode || e.type))).filter(Boolean))]
    if (key === 'bodyweight') return [...new Set(sorted.flatMap(s => toEntries(s.bodyweight).map(e => e.type)).filter(Boolean))]
    if (key === 'test') return [...new Set(sorted.flatMap(s => Object.keys(s.test || {})))].filter(k => k !== 'notes' && k !== 'type')
    if (key === 'techniques') return [...new Set(sorted.map(s => s.techniques?.type).filter(Boolean))]
    if (key === 'one_percenters') return [...new Set(sorted.map(s => s.one_percenters?.type).filter(Boolean))]
    if (key === 'mentality') return [...new Set(sorted.flatMap(s => s.mentality?.types || (s.mentality?.type ? [s.mentality.type] : [])))]
    return []
  } catch (e) { return [] }
}

function computeModuleStats(sorted, key, subType) {
  try {
    let entries = [], allTypeEntries = [], unit = '', higherIsBetter = true
    const numSets = arr => Array.isArray(arr) ? arr.map(v => parseFloat((v && typeof v === 'object') ? (v.wattage ?? v.value) : v)).filter(v => !isNaN(v)) : []
    if (key === 'running') {
      entries = sorted.flatMap(s => toEntries(s.running)
        .filter(e => !subType || e.category === subType)
        .flatMap(e => (Array.isArray(e.sets) ? e.sets : []).filter(v => v !== '' && v != null).map(v => { const raw = (v && typeof v === 'object') ? v.value : v; return { date: s.session_date, value: raw, sort: toSecs(raw), id: s.id } }).filter(x => x.value !== '' && x.sort != null)))
      higherIsBetter = subType === 'Interval'
      allTypeEntries = entries // different categories mix time vs distance -- PB stays scoped to the selected type
    } else if (key === 'watt_bike') {
      entries = sorted.flatMap(s => toEntries(s.watt_bike)
        .filter(e => !subType || normalizeIntervalMode(e.interval_mode || e.type) === subType)
        .map(e => ({ date: s.session_date, value: numSets(e.sets).length ? Math.max(...numSets(e.sets)) : null, id: s.id }))
        .filter(e => e.value != null))
      unit = 'W'
      // PB spans every interval mode -- same unit/direction throughout,
      // so the athlete's absolute best watt output is a meaningful PB
      // regardless of which mode is currently being viewed
      allTypeEntries = sorted.flatMap(s => toEntries(s.watt_bike)
        .map(e => ({ date: s.session_date, value: numSets(e.sets).length ? Math.max(...numSets(e.sets)) : null }))
        .filter(e => e.value != null))
    } else if (key === 'bodyweight') {
      entries = sorted.flatMap(s => toEntries(s.bodyweight)
        .filter(e => !subType || e.type === subType)
        .map(e => ({ date: s.session_date, value: numSets(e.sets).length ? Math.max(...numSets(e.sets)) : null, id: s.id }))
        .filter(e => e.value != null))
      unit = ' reps'
      allTypeEntries = sorted.flatMap(s => toEntries(s.bodyweight)
        .map(e => ({ date: s.session_date, value: numSets(e.sets).length ? Math.max(...numSets(e.sets)) : null }))
        .filter(e => e.value != null))
    } else if (key === 'test') {
      entries = subType ? sorted.filter(s => s.test?.[subType] != null).map(s => ({ date: s.session_date, value: s.test[subType], id: s.id })) : []
      higherIsBetter = !['200m sprint', '1600m time trial', '4800m time trial'].includes(subType)
      allTypeEntries = entries // different tests mix units entirely -- PB stays scoped to the selected test
    } else if (key === 'techniques') {
      const filtered = sorted.filter(s => !subType || s.techniques?.type === subType)
      entries = filtered.map(s => ({ date: s.session_date, value: numSets(s.techniques?.sets).length ? Math.max(...numSets(s.techniques?.sets)) : null, id: s.id })).filter(e => e.value != null)
      allTypeEntries = entries
    }
    const mostRecent = entries[entries.length - 1] || null
    const pb = allTypeEntries.reduce((best, e) => !best ? e : ((higherIsBetter ? (e.sort ?? e.value) > (best.sort ?? best.value) : (e.sort ?? e.value) < (best.sort ?? best.value)) ? e : best), null)
    return { mostRecent, pb, unit }
  } catch (e) { return { mostRecent: null, pb: null, unit: '' } }
}

// Simple "last logged" stat for modules with no clean numeric metric
// (Stretch flows, Mentality -- which now also covers historic Eye
// training/One percenters entries, since those were folded into it)
function computeLastLogged(sorted, key) {
  try {
    const hasEntry = s => {
      if (key === 'stretch') return s.stretch_flows?.some?.(Boolean)
      if (key === 'mentality') {
        const v = s.mentality
        const hasMentality = v && (typeof v === 'object' ? Object.values(v).some(Boolean) : !!v)
        return hasMentality || !!s.eye_training || (s.one_percenters && Object.values(s.one_percenters).some(Boolean))
      }
      const v = s[key]
      if (!v) return false
      return typeof v === 'object' ? Object.values(v).some(Boolean) : !!v
    }
    const entries = sorted.filter(hasEntry)
    return entries.length ? { count: entries.length, lastDate: entries[entries.length - 1].session_date } : { count: 0, lastDate: null }
  } catch (e) { return { count: 0, lastDate: null } }
}

// Defined at module scope (not inside the page component's render) so
// React treats it as a stable component across renders, rather than
// unmounting/remounting it every time the parent re-renders.
// Tap navigates to the linked tab; holding (~500ms) instead toggles
// between the raw x/x count and a percentage, without navigating.
// Shared by the Sessions/Results/PDP cards at the top of Home on both
// the athlete and coach views, so the two stay identical in feel.
function TopStatCard({ onNavigate, icon, iconImg, value, pctValue, hasPct, label, colour, title }) {
  const heldRef = useRef(false)
  const holdTimer = useRef(null)
  const [showPct, setShowPct] = useState(false)
  return (
    <button
      onPointerDown={() => {
        heldRef.current = false
        holdTimer.current = setTimeout(() => {
          heldRef.current = true
          if (hasPct) {
            setShowPct(v => !v)
            try { navigator.vibrate?.(35) } catch {}
          }
        }, 500)
      }}
      onPointerUp={() => clearTimeout(holdTimer.current)}
      onPointerLeave={() => clearTimeout(holdTimer.current)}
      onPointerCancel={() => clearTimeout(holdTimer.current)}
      onContextMenu={e => e.preventDefault()}
      onClick={() => {
        if (heldRef.current) { heldRef.current = false; return }
        rememberStat(label, value, hasPct ? pctValue : null)
        onNavigate()
      }}
      title={title || (hasPct ? 'Tap to view — hold to toggle %' : 'Tap to view')}
      className="card neon-stat" style={{ textAlign: 'center', padding: '12px 8px', cursor: 'pointer', width: '100%', fontFamily: 'var(--font-sans)', background: 'var(--bg-secondary)', appearance: 'none', WebkitAppearance: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'manipulation' }}>
      <StatOutline pct={hasPct ? (parseFloat(String(pctValue)) || 0) : 0} />
      {iconImg ? <img src={iconImg} alt="" style={{ height: 26, width: 'auto', marginBottom: 4, objectFit: 'contain', position: 'relative' }} /> : <div style={{ fontSize: 22, marginBottom: 4, position: 'relative' }}>{icon}</div>}
      <div className="neon-stat-value" style={{ fontSize: 22, fontWeight: 700, color: colour, position: 'relative' }}>
        {hasPct ? pctValue : value}
      </div>
      <div className="neon-stat-label" style={{ fontSize: 10, color: 'var(--text-secondary)', position: 'relative' }}>{label}</div>
    </button>
  )
}

// Short name for a module sub-type on the question card, e.g.
// "15 seconds on 30 seconds off" -> "15-30", "1 min 30 sec on 1 min jog ..." -> "90-60".
function shortSubType(t) {
  if (!t) return t
  const secs = str => {
    let n = 0, hit = false
    String(str).replace(/(\d+(?:\.\d+)?)\s*(minutes?|mins?|m\b|seconds?|secs?|s\b)/gi, (_, v, u) => { hit = true; n += parseFloat(v) * (/^m/i.test(u) ? 60 : 1); return '' })
    return hit ? Math.round(n) : null
  }
  const m = /^(.*?)\s+on\s+(.*?)\s+(off|jog|rest)\b/i.exec(t)
  if (m) { const a = secs(m[1]), b = secs(m[2]); if (a != null && b != null) return `${a}-${b}` }
  return t.replace(/ - (Output|Distance).*$/i, '')
}

function ModuleButton({ b, sorted, moduleSubType, setModuleSubType, colour, setTab, setResultsGraphSection, studentId, onToggleLog, onQuickLog, large, questionProgressByPeriod, focus }) {
  const subTypeOptions = getSubTypeOptions(sorted, b.key)
  const currentSubType = moduleSubType[b.key] ?? subTypeOptions[0] ?? null
  const noNumericStat = ['stretch', 'eye_training', 'one_percenters', 'mentality', 'wellbeing'].includes(b.key)
  const { mostRecent, unit } = noNumericStat ? { mostRecent: null, unit: '' } : computeModuleStats(sorted, b.key, currentSubType)
  // PB is the athlete's overall best for this exercise across every
  // sub-type, not just whichever one is currently being viewed --
  // otherwise a genuine best set on a different sub-type would never
  // show while cycling through the others.
  const { pb } = noNumericStat ? { pb: null } : computeModuleStats(sorted, b.key, null)
  const lastLogged = noNumericStat ? computeLastLogged(sorted, b.key) : null
  // PB for the sub-type currently shown (swipe to change type)
  const { pb: typePb } = noNumericStat ? { pb: null } : computeModuleStats(sorted, b.key, currentSubType)
  const swipeStart = useRef(null)
  const swipeStartY = useRef(null), holdXY = useRef(null)
  const holdTimer = useRef(null)
  const heldRef = useRef(false)

  function cycleType(direction = 1) {
    if (!subTypeOptions.length) return
    const idx = subTypeOptions.indexOf(currentSubType)
    const next = subTypeOptions[(idx + direction + subTypeOptions.length) % subTypeOptions.length]
    setModuleSubType(prev => ({ ...prev, [b.key]: next }))
  }

  const logHref = `/fit2fight?student_id=${studentId}&module=${b.key}`
  const isPhysicalModule = ['running', 'watt_bike', 'bodyweight', 'stretch', 'techniques'].includes(b.key)
  const isSimplifiedModule = ['wellbeing', 'mentality', 'test'].includes(b.key)
  const hideLeftZone = isSimplifiedModule || isPhysicalModule
  const canCycle = subTypeOptions.length > 1

  return (
    <div className="neon-module"
      data-zoom-head="1"   // tapping this card opens its panel underneath -> scroll this card to the top
      onTouchStart={e => { if (canCycle) { swipeStart.current = e.touches[0].clientX; swipeStartY.current = e.touches[0].clientY } }}
      onTouchEnd={e => {
        if (!canCycle || swipeStart.current == null) return
        const delta = e.changedTouches[0].clientX - swipeStart.current, dy = e.changedTouches[0].clientY - (swipeStartY.current ?? 0)
        // only a mostly-sideways swipe changes the card -- scrolling up / down never does
        if (Math.abs(delta) > 50 && Math.abs(delta) > Math.abs(dy) * 1.5) cycleType(delta < 0 ? 1 : -1)
        swipeStart.current = null
      }}
      style={{
        display: 'flex', alignItems: 'stretch', width: '100%',
        background: 'var(--bg-secondary)', border: `${large ? 2 : 1}px solid ${large ? colour : 'var(--border)'}`, borderRadius: 'var(--radius)',
        overflow: 'hidden', fontFamily: 'var(--font-sans)',
      }}>
      {/* Left: quick-log link to the full form, or (when there are
          multiple sub-types) a prev arrow for laptop/desktop use where
          swipe isn't available. Wellbeing/Mentality/Test/Running/Watt
          bike/Bodyweight/Stretch flows all have their own dedicated
          card grids on this page, so the log-link is skipped for them
          entirely -- the arrow still shows if they can cycle. */}
      {!hideLeftZone && (
        <a href={logHref} title={`Log ${b.label}${currentSubType ? ` — ${currentSubType}` : ''}`} style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', width: 34, flexShrink: 0,
          color: colour, fontSize: 18, fontWeight: 700, textDecoration: 'none', borderRight: '1px solid var(--border)',
        }}>+</a>
      )}

      {/* Middle: for Physical modules, tap opens the same "Log a result"
          section as the button below the card; holding (~500ms)
          instead quick-logs it as "done today" with no specific
          numbers, so it can be filled in with real detail later. For
          Test, tap switches to results (icon only, no label/sub-type
          text -- Test has its own dedicated card grid below for
          logging). Other modules keep cycling sub-type on tap too,
          alongside the swipe/arrows above. */}
      <button
        onPointerDown={e => {
          if (!isPhysicalModule || !onQuickLog) return
          heldRef.current = false
          holdXY.current = [e.clientX, e.clientY]
          holdTimer.current = setTimeout(() => {
            heldRef.current = true
            onQuickLog(b.key)
          }, 500)
        }}
        // moving the finger (scrolling / swiping) cancels the hold, so a scroll never quick-logs
        onPointerMove={e => { const [x0, y0] = holdXY.current || [e.clientX, e.clientY]; if (Math.abs(e.clientX - x0) > 8 || Math.abs(e.clientY - y0) > 8) clearTimeout(holdTimer.current) }}
        onPointerCancel={() => clearTimeout(holdTimer.current)} onPointerLeave={() => clearTimeout(holdTimer.current)}
        onPointerUp={() => clearTimeout(holdTimer.current)}
        onClick={() => {
          if (heldRef.current) { heldRef.current = false; return } // already handled by the hold
          isPhysicalModule ? onToggleLog?.(b.key) : cycleType(1)
        }}
        title={isPhysicalModule ? 'Tap to log in detail — hold to quick-log as done today' : undefined}
        style={{
        flex: 1, display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: large ? '12px 8px' : '6px 4px', background: 'none', border: 'none', borderRight: isSimplifiedModule ? 'none' : '1px solid var(--border)',
        cursor: (b.key === 'test' || subTypeOptions.length > 1) ? 'pointer' : 'default',
        minWidth: 0, touchAction: isPhysicalModule ? 'pan-y' : undefined,   // sideways swipe changes the card; up / down still scrolls the page
      }}>
        {false && questionProgressByPeriod && (   // D / W / M charge bars on the Physical cards: switched off (Nov 2026)
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, width: 18, flexShrink: 0 }}>
            {[['day', 'D'], ['week', 'W'], ['month', 'M']].map(([key, letter]) => {
              const { done, target } = questionProgressByPeriod[key]
              const hasTarget = target > 0
              const pct = hasTarget ? Math.min(100, Math.round((done / target) * 100)) : (done > 0 ? 100 : 0)
              const hit = hasTarget && done >= target
              return (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <span style={{ fontSize: 6, fontWeight: 700, width: 6, color: hasTarget ? (hit ? '#1D9E75' : 'var(--text-tertiary)') : 'var(--border)' }}>{letter}</span>
                  <div style={{ flex: 1, height: 3, borderRadius: 2, background: 'var(--border)', overflow: 'hidden' }}>
                    {(hasTarget || done > 0) && <div style={{ width: `${pct}%`, height: '100%', background: hit || !hasTarget ? '#1D9E75' : '#E24B4A', borderRadius: 2 }} />}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
          {/* emoji above the name, so long names (Bodyweight, Stretch flows) never run into it */}
          {isPhysicalModule && <span style={{ fontSize: large ? 26 : 16, lineHeight: 1 }}><AppEmoji e={b.icon} /></span>}
          {b.key !== 'test' && <span style={{ fontSize: large ? 14 : 9, fontWeight: 600, whiteSpace: 'nowrap' }}>{b.label}</span>}
          {b.key !== 'test' && currentSubType && <span style={{ fontSize: large ? 10 : 7, color: colour, fontWeight: 600, textAlign: 'center', lineHeight: 1.2 }}>{shortSubType(currentSubType)}</span>}
          {/* 🎯 this card is the month's Physical focus (centred under the name, like the other sections) */}
          {focus && <span className="neon-q-focus-row"><span className="neon-q-focus" aria-label="Monthly focus">🎯</span>{focus.sub && <span className="neon-q-focus-sub">{focus.sub}</span>}</span>}
          {canCycle && <span className="neon-type-dots" aria-hidden="true">{subTypeOptions.map(o => <i key={o} className={o === currentSubType ? 'on' : ''} />)}</span>}
        </div>
        {!isPhysicalModule && <span style={{ fontSize: large ? 26 : 16, flexShrink: 0 }}><AppEmoji e={b.icon} /></span>}
      </button>

      {/* Right: recent/PB (or last-logged), tap to view results --
          skipped for Wellbeing/Mentality/Test, which have their own
          dedicated card grids below instead. Next arrow sits right
          after it when this card can cycle sub-types. */}
      {!isSimplifiedModule && (
      <button type="button" className="neon-module-pb" onClick={() => { if (canCycle) cycleType(1) }} title={canCycle ? 'Swipe (or tap) to change type' : undefined} style={{
        width: 58, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '8px 4px', background: 'none', border: 'none', cursor: 'pointer',
      }}>
        {noNumericStat ? (
          <span style={{ fontSize: 8, color: 'var(--text-tertiary)', textAlign: 'center', lineHeight: 1.3 }}>
            {lastLogged.count > 0 ? `Logged ${lastLogged.count}×` : 'Not logged'}
          </span>
        ) : (
          <>
            <span className="neon-pb-label">PB</span>
            <span className="neon-pb-value">{typePb ? `${typePb.value}${unit}` : '—'}</span>
          </>
        )}
      </button>
      )}
    </div>
  )
}

const OUTDOOR_STEPS_TARGET = 8000   // ⌚ steps that count as Outdoors done for the day (confirm on Home)
const OUTDOOR_SPORTS = /run|jog|walk|hik|cycl|bik|ride|football|soccer|rugby|tennis|padel|paddle|golf|cricket|hockey|ski|surf|swim.*open|row(?!ing machine)/i
const sleepExtras = d => {
  const sc = d?.raw_data?.sleep?.score || {}, r = v => v != null ? Math.round(v) : undefined
  const need = sc.sleep_needed ? Object.values(sc.sleep_needed).reduce((n, v) => n + (Number(v) || 0), 0) : 0   // Whoop's sleep need (baseline + debt + strain - naps), ms
  const napSec = Number(d?.raw_data?.nap_seconds) || 0
  return { performance: r(sc.sleep_performance_percentage ?? d?.sleep_score), consistency: r(sc.sleep_consistency_percentage), sleepEfficiency: r(sc.sleep_efficiency_percentage),
    needHours: need ? +(need / 3600000).toFixed(1) : undefined, napHours: napSec ? +(napSec / 3600).toFixed(1) : undefined }
}
const SHOW_DWM = false   // question cards: D / W / M charge lines (off for now, kept)

const PDP_SECTIONS = [
  { key: 'winning_ways',        label: '🏆 Winning ways',         colour: '#1D9E75' },
  { key: 'winning_techniques',  label: '🥋 Techniques',           colour: '#378ADD' },
  // { key: 'losing_ways', label: '⚠️ Losing ways', colour: '#E24B4A' },   -- removed Nov 2026 (notes kept)
  // { key: 'what_to_do',          label: '📋 What to do (general)', colour: '#E24B4A' },   -- General hidden (Nov 2026); notes kept in the database
  // { key: 'maintain',            label: '✅ Maintain',              colour: '#1D9E75' },   -- General hidden (Nov 2026); notes kept in the database
  // { key: 'to_work_on',          label: '🎯 To work on',            colour: '#EF9F27' },   -- General hidden (Nov 2026); notes kept in the database
  { key: 'psychology_notes',      label: '🧠 Mentality — notes',      colour: '#666666' },
  { key: 'psychology_maintain',    label: '🧠 Mentality — maintain', colour: '#1D9E75' },
  { key: 'psychology_work_on',     label: '🧠 Mentality — work on',  colour: '#EF9F27' },
  { key: 'psychology_what_to_do',  label: '🧠 Mentality — to do',    colour: '#E24B4A' },
  { key: 'tech_notes',          label: '⚙️ Technical — notes',       colour: '#666666' },
  { key: 'tech_maintain',       label: '⚙️ Technical — maintain',  colour: '#1D9E75' },
  { key: 'tech_work_on',        label: '⚙️ Technical — work on',   colour: '#EF9F27' },
  { key: 'tech_what_to_do',     label: '⚙️ Technical — to do',     colour: '#E24B4A' },
  { key: 'tact_notes',          label: '🎯 Tactical — notes',        colour: '#666666' },
  { key: 'tact_maintain',       label: '🎯 Tactical — maintain',   colour: '#1D9E75' },
  { key: 'tact_work_on',        label: '🎯 Tactical — work on',    colour: '#EF9F27' },
  { key: 'tact_what_to_do',     label: '🎯 Tactical — to do',      colour: '#E24B4A' },
  { key: 'physical_notes',      label: '💪 Physical — notes',        colour: '#666666' },
  { key: 'physical_maintain',   label: '💪 Physical — maintain',   colour: '#1D9E75' },
  { key: 'physical_work_on',    label: '💪 Physical — work on',    colour: '#EF9F27' },
  { key: 'physical_what_to_do', label: '💪 Physical — to do',      colour: '#E24B4A' },
  { key: 'skill_notes',         label: '🧱 Skill — notes',           colour: '#666666' },
  { key: 'skill_maintain',      label: '🧱 Skill — maintain',      colour: '#1D9E75' },
  { key: 'skill_work_on',       label: '🧱 Skill — work on',       colour: '#EF9F27' },
  { key: 'skill_what_to_do',    label: '🧱 Skill — to do',         colour: '#E24B4A' },
]

// Module-scoped (not redefined on every render) so its internal text
// state doesn't get wiped out whenever the parent component re-renders.
function OpponentQuickNoteForm({ onSave, showShareToggle, disabled }) {
  const [text, setText] = useState('')
  const [sharedFlag, setSharedFlag] = useState(false)
  return (
    <div style={{ marginTop: 8 }}>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={5} placeholder="Add a note…"
        style={{ width: '100%', fontSize: 15, padding: '10px 12px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)', resize: 'vertical', marginBottom: 6 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {showShareToggle ? (
          <label style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input type="checkbox" checked={sharedFlag} onChange={e => setSharedFlag(e.target.checked)} /> Share with athlete
          </label>
        ) : <span />}
        <button className="btn btn-sm btn-primary" disabled={disabled || !text.trim()}
          onClick={() => { onSave(text, sharedFlag); setText(''); setSharedFlag(false) }}>Add note</button>
      </div>
    </div>
  )
}

// Bump this whenever the agreement text changes -- anyone who accepted
// an earlier version gets re-prompted automatically, since their
// stored terms_version won't match.
const TERMS_VERSION = 'v1-2026-08-10'

// Mirrors isWellbeingQComplete/isMentalityQComplete exactly -- checking
// a question's OWN values, not just "does the parent object exist",
// since clearing a question resets its values to empty/0 rather than
// deleting the object itself. A shallow "!!s.wellbeing" style check
// would stay true forever once anything's ever been touched, even
// after every question is cleared back to blank. (Both functions
// already exist above -- this just documents why SECTION_FIELD_CHECK
// below uses them instead of a shallow existence check.)
const WELLBEING_KEYS_FOR_CHECK = ['sleep', 'nutrition', 'hydration', 'outdoors', 'talk', 'screenFree', 'journal', 'creative', 'productivity']
const MENTALITY_KEYS_FOR_CHECK = ['videoAnalysis', 'meditation', 'visualisation', 'chess', 'reading', 'gaming', 'eyeTracking', 'coldWater', 'activeRecovery', 'gratitude', 'coachability']

// Matches each PDP section's header text colour -- used for progress
// bars and question/selection highlights within that section, instead
// of everything sharing one single (house-based) accent colour
// regardless of which section it's in.
const SECTION_ACCENT_COLOURS = {
  physical: '#EF9F27', technique: '#378ADD', tactical: '#E24B4A',
  mentality: '#8B5CF6', wellbeing: '#1D9E75',
}

// Press-and-hold wrapper -- shows a delete confirmation after ~500ms
// of holding, instead of a permanently-visible delete button. Defined
// at module scope (not nested inside a render function) so it keeps a
// stable identity across re-renders -- the same lesson as the
// ToDoPanel keyboard-closing bug elsewhere in this file: a component
// redefined on every render gets remounted by React on every state
// change, which would cancel an in-progress hold immediately.
function HoldToDelete({ onDelete, children }) {
  const [confirming, setConfirming] = useState(false)
  const timerRef = useRef(null)
  const startHold = () => { timerRef.current = setTimeout(() => setConfirming(true), 500) }
  const cancelHold = () => { if (timerRef.current) clearTimeout(timerRef.current) }
  return (
    <div style={{ position: 'relative' }}
      onMouseDown={startHold} onMouseUp={cancelHold} onMouseLeave={cancelHold}
      onTouchStart={startHold} onTouchEnd={cancelHold}>
      {children}
      {confirming && (
        <div onClick={e => e.stopPropagation()} style={{
          position: 'absolute', inset: 0, background: 'var(--bg)', display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', padding: '6px 10px', borderRadius: 'var(--radius)', zIndex: 5,
          border: '1px solid #E24B4A',
        }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#E24B4A' }}>Delete this?</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm" onClick={() => setConfirming(false)}>Cancel</button>
            <button className="btn btn-sm" style={{ background: '#E24B4A20', borderColor: '#E24B4A', color: '#E24B4A' }}
              onClick={() => { onDelete(); setConfirming(false) }}>Delete</button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Option order (Oct 2026): every question's options A–Z within their group,
// with a "General" group / option first. Order only -- nothing is renamed or
// removed, so saved entries (stored by name) are untouched.
;(() => {
  const nm = x => (typeof x === 'string' ? x : (x?.label || x?.name || '')).toString()
  const gen = x => /^general\b/i.test(nm(x))
  const cmp = (a, b) => (gen(b) - gen(a)) || nm(a).localeCompare(nm(b), undefined, { sensitivity: 'base' })
  const sortArr = a => { if (Array.isArray(a)) a.sort(cmp); return a }
  const sortObjKeys = o => { const e = Object.entries(o).sort(([a], [b]) => cmp(a, b)); for (const k of Object.keys(o)) delete o[k]; for (const [k, v] of e) o[k] = sortArr(v); return o }
  for (const cats of [MEDITATION_CATEGORIES, VISUALISATION_CATEGORIES]) { cats.forEach(c => sortArr(c.types)); cats.sort(cmp) }
  sortArr(ACTIVE_RECOVERY_OPTIONS); sortArr(VIDEO_ANALYSIS_OPTIONS)
  sortObjKeys(TACTICAL_CATEGORIES)
  TECHNIQUE_STYLES.forEach(st => sortObjKeys(st.categories))
})()

// PDP notes a coach marked 🔒 coach only (pdp_notes.__coach_only[section] = [text]) are hidden from the athlete
// boxing (KRBA) as the main discipline, or added in Discipline codes (e.g. 'KRBA' for someone who does both)
const isKrbaToo = s => s?.discipline === 'KRBA' || /(^|\/)\s*KRBA\s*(\/|$)/i.test(String(s?.discipline_codes || ''))
const pdpForAthlete = notes => {
  const hide = notes?.__coach_only
  if (!notes || !hide) return notes || {}
  const out = { ...notes }
  for (const [k, list] of Object.entries(hide)) if (Array.isArray(out[k]) && Array.isArray(list) && list.length) out[k] = out[k].filter(it => !list.includes(typeof it === 'string' ? it : (it?.text || it?.label || '')))
  return out
}

export default function AthleteApp() {
  const [testSessionOpen, setTestSessionOpen] = useState(false)
  const [testSessionCat, setTestSessionCat] = useState(null)   // open the test session on this test (from 'Tests this week')
  const { profile, isStaff, realIsAdmin, viewAs } = useAuth()
  // Admin "View as": show THAT person's athlete app (read-only preview -- nothing is saved)
  const appMemberId = viewAs?.id || profile?.id
  useEffect(() => {
    if (!viewAs) return
    setViewOnlyPage('__preview__')
    return () => setViewOnlyPage(null)
  }, [viewAs?.id])
  const navigate = useNavigate()

  // Same fix as the staff-side Layout -- this page isn't nested under
  // that shared Layout wrapper, so it needs its own copy of this.
  // Android Chrome's native long-press "Open in new tab / Copy link"
  // menu appears on any <a> tag, including ones styled as plain cards
  // for internal navigation, which breaks hold-gesture interactions
  // layered on top and isn't useful for in-app navigation anyway.
  useEffect(() => {
    function suppressCardLinkContextMenu(e) {
      if (e.target.closest?.('a.card')) e.preventDefault()
    }
    document.addEventListener('contextmenu', suppressCardLinkContextMenu)
    return () => document.removeEventListener('contextmenu', suppressCardLinkContextMenu)
  }, [])
  const [tab, setTab]           = useBackableTab('home')
  // On-screen ← Back: step back to the page you came from (same as the phone's back),
  // falling back to Home when there's nothing earlier in the app
  const goBackTab = () => { if (window.history.state?.tab && window.history.state.tab !== 'home' && window.history.length > 1) window.history.back(); else setTab('home') }
  const [termsChecked, setTermsChecked] = useState(false) // the checkbox inside the modal
  const [acceptingTerms, setAcceptingTerms] = useState(false)
  const [termsDismissedLocally, setTermsDismissedLocally] = useState(false) // avoids waiting on a full profile refetch after accepting
  const needsTermsAgreement = !!profile && profile.terms_version !== TERMS_VERSION && !termsDismissedLocally

  async function acceptTerms() {
    if (!profile) return
    setAcceptingTerms(true)
    const { error } = await supabase.from('members')
      .update({ terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION })
      .eq('id', profile.id)
    setAcceptingTerms(false)
    if (error) { alert('Error saving — please try again: ' + error.message); return }
    setTermsDismissedLocally(true)
  }

  // Handle the redirect back from Whoop's OAuth flow
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('whoop_connected') || params.get('wearable_connected')) {
      setTab('whoop')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (params.get('whoop_error') || params.get('wearable_error')) {
      alert('There was a problem connecting your wearable: ' + (params.get('whoop_error') || params.get('wearable_error')))
      setTab('whoop')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (params.get('tab')) {
      // General deep-link support -- e.g. the Fit II Fight logger's
      // "Results" button links back here with ?tab=fit2fight.
      setTab(params.get('tab'))
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])
  const [checkingIn, setCheckingIn]   = useState(false)
  const [checkedInMsg, setCheckedInMsg] = useState(null)
  const [checkInDrawerOpen, setCheckInDrawerOpen] = useState(false)
  // PTs / Leader registers (classes named 'PTs Register' / 'Leader Register'): separate check-in
  const [specialClasses, setSpecialClasses] = useState([])
  const specialFlagOf = c => { const n = c?.name || ''; return /\bpts?\b[^a-z]*register/i.test(n) ? 'is_pts' : /leaders?\b[^a-z]*register/i.test(n) ? 'is_leader' : null }
  useEffect(() => {
    supabase.from('classes').select('id, name, day_of_week, start_time').then(({ data }) => setSpecialClasses((data || []).filter(c => specialFlagOf(c))))
  }, [])
  const [activeCheckIn, setActiveCheckIn] = useState(null) // the open attendance row (checked in, not yet checked out) if still within its session window
  const [showWeightCheckPrompt, setShowWeightCheckPrompt] = useState(null) // 'in' | 'out' | null
  const [weightCheckValue, setWeightCheckValue] = useState('')
  const [scaleBusy, setScaleBusy] = useState(false), [scaleMsg, setScaleMsg] = useState('')   // ⚖️ Bluetooth scales
  const [fullKitChecked, setFullKitChecked] = useState(false)
  // Cycles the Sessions calendar between three views: the normal
  // attendance calendar, a Fit II Fight completed-actions-per-day
  // count, and a PDP completed-actions-per-day count.
  const [sessionsCalendarView, setSessionsCalendarView] = useState('sessions') // 'sessions' | 'f2f' | 'pdp'
  const [opponentNotes, setOpponentNotes] = useState([])
  const [shedTasks, setShedTasks] = useState([])
  const [newOpponentName, setNewOpponentName] = useState('')
  const [editingOpponentNoteId, setEditingOpponentNoteId] = useState(null)
  const [opponentNoteDraft, setOpponentNoteDraft] = useState('')
  const [sectionTargets, setSectionTargets] = useState([])
  const [student, setStudent]   = useState(null)
  const [houses, setHouses] = useState([])
  const [rankList, setRankList] = useState([])
  const [truePointTotals, setTruePointTotals] = useState({})
  const [showContribution, setShowContribution] = useState(false)
  const [showIndividualPct, setShowIndividualPct] = useState(false)
  // Top detail card: 0 = Name/Club/Age/Level, 1 = House info. Swipe
  // left/right on the card to switch.
  const [headerCardView, setHeaderCardView] = useState(0)
  const [housePointsExpanded, setHousePointsExpanded] = useState(false)
  const headerSwipeStartX = useRef(null)
  const headerWasSwipe = useRef(false) // suppresses the card's own "tap to go Home" after a genuine swipe
  const [showOverallPos, setShowOverallPos] = useState(false)
  const [apData, setApData]     = useState(null)
  const [assignedClasses, setAssignedClasses] = useState([])
  // Classes not ended (current + future-dated). The full list (incl. ended) is kept for attendance history.
  const currentAssignedClasses = assignedClasses.filter(a => !isPastAssignment(a))
  const [holidays, setHolidays] = useState([])
  // Date range the coach configured for the Attendance card on the
  // Coaches Dashboard, only when they set its scope to "Athletes" or
  // "Both" -- otherwise this athlete's own attendance % keeps using its
  // own default (since they joined, up to today).
  const [coachAttendanceDateSettings, setCoachAttendanceDateSettings] = useState(null)
  // Same idea as the attendance date sync, but for the F2F Results
  // card's count specifically -- only ever affects that card's number,
  // never the actual Results page's own graphs/list, which keeps its
  // own independent date filter untouched.
  const [coachF2fDateSettings, setCoachF2fDateSettings] = useState(null)
  // Read-only Profile card (Club/Level/Record/Weight/groups) -- starts
  // collapsed to just its title bar, same show/hide behaviour as the
  // equivalent card on the Coaches Dashboard. No editing here -- this
  // is purely a visibility toggle for the athlete's own info.
  const [myProfileExpanded, setMyProfileExpanded] = useState(false)
  // Neon header: this athlete's house points earned this calendar month
  const [monthHousePoints, setMonthHousePoints] = useState(null)
  useEffect(() => {
    const sid = student?.id
    if (!sid) { setMonthHousePoints(null); return }
    const d = new Date(); const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).toISOString()
    // worked out in the database (doesn't depend on reading the points history); falls back to reading it
    supabase.rpc('kc_my_month_points', { p_student: sid }).then(({ data, error }) => {
      if (!error && data != null) { setMonthHousePoints(Number(data) || 0); return }
      supabase.from('points_log').select('points_awarded').eq('student_id', sid)
        .in('point_scope', ['both', 'house']).gte('awarded_at', monthStart)
        .then(({ data: rows, error: e2 }) => { if (!e2 && rows?.length) setMonthHousePoints(rows.reduce((n, r) => n + (r.points_awarded || 0), 0)) })
    }, () => {})
  }, [student?.id])
  const [recentPointsExpanded, setRecentPointsExpanded] = useState(false)
  const [myNotesLog, setMyNotesLog] = useState([])
  const [showDonePdpNotes, setShowDonePdpNotes] = useState(false) // Notes: completed PDP tasks folded away
  const [pendingNoteDelete, setPendingNoteDelete] = useState(null)
  const pendingNoteDeleteRef = useRef(null)
  const [tptData, setTptData] = useState({ kickboxing: [], boxing: [] })
  const [mtpDiscA, setMtpDiscA] = useState(null)
  const [ttpBenchmark, setTtpBenchmark] = useState(null)
  const [ttpBenchmarkKB, setTtpBenchmarkKB] = useState(null)
  // Data before 1 Aug 2026 predates the soft launch and isn't reliable
  // for Performance/Attendance reporting, so the radar's date range
  // never goes earlier than this, regardless of the "last 30 days" default.
  const SOFT_LAUNCH_DATE = '2026-08-01'
  // Remembers the last-entered date range, following the logged-in
  // person across their own devices -- defaults to the last 30 days
  // only the very first time, before anything's been saved anywhere.
  const defaultRadarDateFrom = (() => {
    const d = new Date(); d.setDate(d.getDate() - 30); const iso = d.toISOString().split('T')[0]; return iso < SOFT_LAUNCH_DATE ? SOFT_LAUNCH_DATE : iso
  })()
  const [radarDateFrom, setRadarDateFrom] = useSyncedPreference('perfOverview_dateFrom', defaultRadarDateFrom)
  const [radarDateTo, setRadarDateTo] = useSyncedPreference('perfOverview_dateTo', new Date().toISOString().split('T')[0])
  const [radarDrilldown, setRadarDrilldown] = useState(null) // which axis label is expanded, or null
  const [f2fQuickLogSection, setF2fQuickLogSection] = useState(null) // which F2F section header is expanded to show its target questions
  const [f2fQuickLogQuestion, setF2fQuickLogQuestion] = useState(null) // which question within that section is expanded to show the log control
  const [f2fQuickLogTestValue, setF2fQuickLogTestValue] = useState('')
  const [f2fQuickLogSaving, setF2fQuickLogSaving] = useState(false)
  const [athleteHousePoints, setAthleteHousePoints] = useState({ f2f_question: 1, f2f_focus: 3, checkin: 0, checkout: 0, weigh_in: 3, weigh_out: 3, full_checkin: 0, pdp_action: 0, pdp_focus: 5, pdp_day: 5, pdp_complete: 5, pdp_calendar: 1, target_week: 5, sweep_task: 5 })
  const [athleteTimetableModal, setAthleteTimetableModal] = useState(null) // { sectionKey, item } or null
  const [expandedToDoItems, setExpandedToDoItems] = useState(() => new Set()) // composite "scope:type:index" keys whose own "To do" panel is currently revealed
  const [newToDoDrafts, setNewToDoDrafts] = useState({}) // scope key -> draft text for the athlete's own new to-do note
  const [schedWizardStep, setSchedWizardStep] = useState('days') // 'days' -> 'metric' -> 'value' -> 'submetric' -> 'subvalue'
  const [schedWizardDays, setSchedWizardDays] = useState([]) // recurring days of week, e.g. ['Monday', 'Wednesday']
  const [schedWizardTime, setSchedWizardTime] = useState('') // optional time of day
  const [schedWizardMetricType, setSchedWizardMetricType] = useState(null) // 'rounds' | 'time' | 'reps' | null
  const [schedWizardValue, setSchedWizardValue] = useState('')
  const [schedWizardSubType, setSchedWizardSubType] = useState(null) // 'time' | 'reps' | null -- only when metricType is 'rounds'
  const [schedWizardSubValue, setSchedWizardSubValue] = useState('')
  const [wearableConnections, setWearableConnections] = useState([]) // all providers, from the shared wearable backend
  const [whoopSessions, setWhoopSessions] = useState([]) // workouts from any provider
  const [wearableDaily, setWearableDaily] = useState([])  // steps / sleep / recovery per day
  const [sessionsShown, setSessionsShown] = useState(false)   // Wearables: session cards hidden until pressed
  const [vo2Dismissed, setVo2Dismissed] = useState(() => { try { return localStorage.getItem('kc-vo2-dismissed') || '' } catch { return '' } })
  const [wearableSetup, setWearableSetup] = useState(null) // { provider, code } -- set-up guide open for a phone health app
  const [hcBusy, setHcBusy] = useState(false) // Health Connect connect/sync in progress
  const [newNoteText, setNewNoteText] = useState('')
  const [showTrainingTips, setShowTrainingTips] = useState(false), [tipIdx, setTipIdx] = useState(0)
  const [noteSession, setNoteSession] = useState(null)        // 📎 { date, classId, label } the new note is attached to
  const [noteSessionPick, setNoteSessionPick] = useState(false)
  const [noteMedia, setNoteMedia] = useState([])               // 🎬 videos linked to the new note
  const [showFullscreenNoteComposer, setShowFullscreenNoteComposer] = useState(false)
  const [openNoteId, setOpenNoteId] = useState(null) // which existing note is open full-screen (view/edit), or null
  const [openNoteDraft, setOpenNoteDraft] = useState('')
  const [dayDetailModal, setDayDetailModal] = useState(null) // dateStr, or null
  const [sessionNoteModal, setSessionNoteModal] = useState(null) // { dateStr, classId, className, attendanceId } or null
  const [sessionNoteDraft, setSessionNoteDraft] = useState('')
  const [savingSessionNote, setSavingSessionNote] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const [pendingNoteMedia, setPendingNoteMedia] = useState(null) // { file, previewUrl, type: 'photo'|'video' } chosen but not yet saved
  const [uploadingNoteMedia, setUploadingNoteMedia] = useState(false)
  const [openNoteMediaUrl, setOpenNoteMediaUrl] = useState(null) // signed URL for whichever note is currently open, if it has media
  const [myChartPopup, setMyChartPopup] = useState(null)
  const [highlightedMyEntryId, setHighlightedMyEntryId] = useState(null)
  const myPressTimer = useRef(null)
  const myHeldRef = useRef(false)
  const [wattChartFilter, setWattChartFilter] = useState('all')
  const [runChartFilter, setRunChartFilter] = useState('all')
  const [bwChartFilter, setBwChartFilter] = useState('all')
  const [techChartFilter, setTechChartFilter] = useState('all')
  const [resultsGraphSection, setResultsGraphSection] = useState(0)
  const resultsGraphSwipeStart = useRef(null)
  const [allClasses, setAllClasses] = useState([])
  const [showAddClass, setShowAddClass] = useState(false)
  const [addClassSelection, setAddClassSelection] = useState('')
  const [savingClassAdd, setSavingClassAdd] = useState(false)
  const [clubEvents, setClubEvents] = useState([])
  const [myReports, setMyReports] = useState([])
  const [expandedReportId, setExpandedReportId] = useState(null)
  const [sessionsCalMonth, setSessionsCalMonth] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() } })
  const [weekTimetableStart, setWeekTimetableStart] = useState(() => {
    const d = new Date()
    const day = d.getDay()
    const diffToMonday = day === 0 ? -6 : 1 - day
    d.setDate(d.getDate() + diffToMonday)
    d.setHours(0, 0, 0, 0)
    return d
  })
  const [classDetailPanel, setClassDetailPanel] = useState(null) // { classInfo, dateStr } when a class in the weekly timetable is clicked
  const [classNoteText, setClassNoteText] = useState('')
  const [savingClassNote, setSavingClassNote] = useState(false)
  const [points, setPoints]     = useState([])
  const [sessions, setSessions] = useState([])
  const [attendanceData, setAttendanceData] = useState([])
  const [allAttendance, setAllAttendance] = useState([])
  const [f2fStatsScope, setF2fStatsScope] = useState(0)
  const [expandedHomeWb, setExpandedHomeWb] = useState(null)
  const [todaysWellbeing, setTodaysWellbeing] = useState({})
  const [sessionsLoaded, setSessionsLoaded] = useState(false)   // today's answers loaded (before anything auto-fills)
  const [pushPermission, setPushPermission] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'))
  const [subscribingPush, setSubscribingPush] = useState(false)

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
    const rawData = window.atob(base64)
    return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)))
  }

  // Requests permission and subscribes this device to push
  // notifications, saving the subscription against this student's
  // member record so the server knows where to send future
  // notifications (coach logged something, moved on the ladder, etc).
  async function enablePushNotifications() {
    if (typeof Notification === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      alert('Push notifications aren\'t supported on this browser/device.')
      return
    }
    setSubscribingPush(true)
    try {
      const permission = await Notification.requestPermission()
      setPushPermission(permission)
      if (permission !== 'granted') { setSubscribingPush(false); return }
      const registration = await navigator.serviceWorker.ready
      const VAPID_PUBLIC_KEY = 'BFx43dN_KrP2jDPB0X8YL3hhRoFiocwTaEKFYGwaUmFcRUnF6kFNTyFs3r61t0o6r3prkVOQQ2WMmDpE4yaqgRI'
      const applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
      const json = subscription.toJSON()
      const { error } = await supabase.from('push_subscriptions').upsert({
        member_id: student.member_id, endpoint: json.endpoint,
        p256dh: json.keys.p256dh, auth: json.keys.auth,
      }, { onConflict: 'endpoint' })
      if (error) alert('Error saving subscription: ' + error.message)
    } catch (err) {
      alert('Error enabling notifications: ' + err.message)
    }
    setSubscribingPush(false)
  }
  const [lastWellbeing, setLastWellbeing] = useState({}) // most recent prior day's wellbeing, for pre-filling only
  const [savingWellbeing, setSavingWellbeing] = useState(false)
  // Brief "✓ Saved" confirmation shown after any question interaction
  // (checkbox, button, typed field) so it's always clear a tap actually
  // registered -- not just for the explicit Save buttons.
  const [saveConfirmation, setSaveConfirmation] = useState(null)
  const saveConfirmationTimer = useRef(null)
  function flashSaved(msg = '✓ Saved') {
    setSaveConfirmation(msg)
    clearTimeout(saveConfirmationTimer.current)
    saveConfirmationTimer.current = setTimeout(() => setSaveConfirmation(null), 2200)
  }
  // Specific confirmation text for a wellbeing entry, e.g. "30 mins outdoors added"
  function describeWellbeingChange(field, cur, next) {
    const label = WELLBEING_QUESTIONS.find(q => q.key === field)?.label || 'Entry'
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
    const diff = k => +(((next?.[k] || 0) - (cur?.[k] || 0)).toFixed(2))
    const cleared = k => (next?.[k] || 0) === 0 && (cur?.[k] || 0) > 0
    switch (field) {
      case 'outdoors':
        if (cleared('totalMinutes')) return '🌳 Outdoors reset'
        if (diff('totalMinutes') > 0) return `🌳 ${diff('totalMinutes')} mins outdoors added`
        break
      case 'hydration':
        if (cleared('total')) return '💧 Hydration reset'
        if (diff('total') > 0) return `💧 ${diff('total')}L water added`
        break
      case 'talk':
        if (cleared('count')) return '💬 Talk reset'
        if (diff('count') > 0) return `💬 ${plural(diff('count'), 'talk')} added`
        break
      case 'journal':
        if (next?.privateJournal !== cur?.privateJournal && diff('count') === 0) return next?.privateJournal ? '📓 Journal set to private' : '📓 Journal set to shared'
        if (cleared('count')) return '📓 Journal cleared'
        if (diff('count') > 0) return '📓 Journal entry added'
        break
      case 'creative':
        if (cleared('count')) return '🎨 Creative tasks cleared'
        if (diff('count') > 0) return `🎨 ${plural(diff('count'), 'creative task')} added`
        break
      case 'productivity':
        if (cleared('count')) return '✅ Productivity cleared'
        if (diff('count') > 0) return `✅ ${plural(diff('count'), 'productive task')} added`
        break
      case 'screenFree':
        if (next?.hours || next?.custom) return `📵 ${next.hours || next.custom} screen free added`
        return '📵 Screen free cleared'
      case 'sleep':
        if (next?.hours !== cur?.hours && next?.hours) return `😴 ${next.hours} hours sleep added`
        if (next?.efficiency !== cur?.efficiency && next?.efficiency) return `😴 Sleep performance ${next.efficiency}% added`
        break
    }
    return `✓ ${label} saved`
  }
  const [hydrationCustomAdd, setHydrationCustomAdd] = useState('')
  const [outdoorsCustomAdd, setOutdoorsCustomAdd] = useState('')
  const [talkCustomAdd, setTalkCustomAdd] = useState('')
  const [creativeCustomAdd, setCreativeCustomAdd] = useState('')
  const [productivityCustomAdd, setProductivityCustomAdd] = useState('')
  const [journalDraft, setJournalDraft] = useState('')
  const [expandedHomeMentality, setExpandedHomeMentality] = useState(null)
  const [showAlterEgoModal, setShowAlterEgoModal] = useState(false)
  const [weightTargetPctInComp, setWeightTargetPctInComp] = useState(0.025)
  const [weightTargetPctOutComp, setWeightTargetPctOutComp] = useState(0.05)
  const [weightTargetActiveMode, setWeightTargetActiveMode] = useState('in_comp')
  const [alterEgoWorkbook, setAlterEgoWorkbook] = useState({})
  const [newReflectionText, setNewReflectionText] = useState({ helped: '', fellShort: '', adjust: '', didItShowUp: null })
  const [savingAlterEgo, setSavingAlterEgo] = useState(false)
  const [todaysMentalityLog, setTodaysMentalityLog] = useState({})
  const [savingMentalityLog, setSavingMentalityLog] = useState(false)
  const [chessCustomAdd, setChessCustomAdd] = useState('')
  const [pickDraft, setPickDraft] = useState({}) // drafts for AmountPicker / ChecklistPicker
  const [readingCustomAdd, setReadingCustomAdd] = useState('')
  const [gamingCustomAdd, setGamingCustomAdd] = useState('')
  const [eyeTrackingCustomAdd, setEyeTrackingCustomAdd] = useState('')
  const [mentalityDraftDurations, setMentalityDraftDurations] = useState({}) // "field::type" -> draft minutes, before saving as an entry
  const [expandedLoggerCategory, setExpandedLoggerCategory] = useState({}) // field -> currently open category key, or null
  const [expandedLoggerHowTo, setExpandedLoggerHowTo] = useState({}) // "field::type" -> true if its how-to text is shown
  const [coldWaterCustomAdd, setColdWaterCustomAdd] = useState('')
  const [gratitudeDraft, setGratitudeDraft] = useState('')
  const [gratitudeCues, setGratitudeCues] = useSyncedPreference('gratitude_cues', [])     // 🙏 up to 3 chosen cues
  const [gratitudeFocus, setGratitudeFocus] = useSyncedPreference('gratitude_focus', '')   // Body / Confidence / Beat self-criticism
  const [todaysTest, setTodaysTest] = useState({})
  const [savingTest, setSavingTest] = useState(false)
  const [runCategoryTests, setRunCategoryTests] = useState({})
  const [intervalModes, setIntervalModes] = useState([])
  const [bodyweightTypeOptions, setBodyweightTypeOptions] = useState([])
  const [stretchOptionsList, setStretchOptionsList] = useState([])
  const [expandedHomeRun, setExpandedHomeRun] = useState(null)
  const [showCompoundLifts, setShowCompoundLifts] = useState(false) // Compound Lifts: its own card under Physical
  // Light vibration on every press in the athlete app (phones that support it;
  // iPhones ignore it). One listener for the whole app, nothing else changes.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return
    const onDown = e => {
      if (!e.isTrusted) return   // only the finger's own press -- not the app pressing buttons for itself (opening a section buzzed twice)
      const t = e.target?.closest?.('button, a, [role="button"], input[type="checkbox"], input[type="radio"], select, summary')
      if (t && !t.disabled && t.getAttribute('aria-disabled') !== 'true') { try { navigator.vibrate(8) } catch { /* not supported */ } }
    }
    // 'click' (not pointerdown): only fires for a real tap, so scrolling or
    // swiping across buttons no longer buzzes on every touch
    document.addEventListener('click', onDown, { capture: true, passive: true })
    return () => document.removeEventListener('click', onDown, { capture: true })
  }, [])
  const [wattEffortSel, setWattEffortSel] = useState({}) // watt bike: which effort is being edited, per group
  const [sprintVideoTick, setSprintVideoTick] = useState(0) // re-mounts the sprint inputs after a video time is added
  const [fightOpen, setFightOpen] = useState(false) // KR Fight game for Gaming (combat)
  const [gamesMenu, setGamesMenu] = useState(false) // Games tile: choose a game
  const [docsOpen, setDocsOpen] = useState(false)   // 📄 Docs: licences / membership / medical renewals
  const docsAlert = useDocsAlert([student?.id])
  const [lmsOpen, setLmsOpen] = useState(false)     // Last Man Standing
  const [chessOpen, setChessOpen] = useState(false) // in-app chess game for the Chess question
  const [guidedFor, setGuidedFor] = useState(null) // { field, type } -- guided meditation / visualisation session
  const [bwVideoTick, setBwVideoTick] = useState(0) // re-mounts bodyweight set inputs after a video count / time is added
  const [circuitPicking, setCircuitPicking] = useState(false) // Fixed load circuit: Record -> pick colour
  // One live heart rate connection for the whole app (check-in can start it; keeps going across tabs)
  // max heart rate for zones / % of max: the wearable's own measured max (Whoop body data) when it has one, else 220 - age
  const wearMaxHr = (wearableConnections || []).map(c => Number(c?.body_data?.max_heart_rate)).find(v => v >= 140 && v <= 230) || null
  const liveMaxHr = wearMaxHr || (() => { const d = student?.members?.date_of_birth; if (!d) return 190; const b = new Date(d), n = new Date(); const age = n.getFullYear() - b.getFullYear() - ((n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) ? 1 : 0); return Math.max(150, 220 - age) })()
  const live = useLiveHeartRate({ studentId: student?.id, maxHr: liveMaxHr })
  live.findClassNow = () => classNow()
  const [liveHrPrompt, setLiveHrPrompt] = useState(null) // check-in reminder: { classId, attendanceId, already }
  const [pendingLiveHr, setPendingLiveHr] = useState(null)
  const [focusTip, setFocusTip] = useState(null)
  const [hrrOpen, setHrrOpen] = useState(false)
  const [doneNote, setDoneNote] = useState(null)
  const [, setVvTick] = useState(0)
  useEffect(() => { const vv = window.visualViewport; if (!vv || !doneNote) return; const f = () => setVvTick(t => t + 1); vv.addEventListener('resize', f); vv.addEventListener('scroll', f); return () => { vv.removeEventListener('resize', f); vv.removeEventListener('scroll', f) } }, [doneNote])   // after ✓ DONE: 'Add a note?' -> write -> saved on that entry
  const [myNoteSearch, setMyNoteSearch] = useState('')   // Notes page: search my notes
  const myNoteMatches = (n, q) => { const hay = `${n.note_text || ''} ${n.title || ''} ${n.logged_at ? new Date(n.logged_at).toLocaleDateString('en-GB') : ''}`.toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w)) }
  const [outdoorsDismissed, setOutdoorsDismissed] = useState('')
  const [wearActsTick, setWearActsTick] = useState(0)
  const [recoveryDismissed, setRecoveryDismissed] = useState('')   // re-render after confirming / skipping wearable activities   // which question's 🎯 note is showing
  const [aePage, setAePage] = useState(0) // Alter Ego workbook: one part per page
  const aeSwipe = useRef(null)
  const sectionLeague = useSectionLeague(student?.id) // place + score in each section's league (same as the League board)
  // Pillar cards: with one open, pressing a different card just closes the open one; the next press opens it
  const pillarGuard = key => {
    const open = { physical: showPhysicalSection, technique: showTechniqueSection, tactical: showTacticalSection, mentality: showMentalitySection, wellbeing: showWellbeingSection }
    if (!Object.entries(open).some(([k, v]) => v && k !== key)) return false
    setShowPhysicalSection(false); setShowTechniqueSection(false); setShowTacticalSection(false); setShowMentalitySection(false); setShowWellbeingSection(false)
    return true
  }
  // heart rate sessions recorded in the app (live reader / Android recorder) -- shown with the wearable workouts
  const [appHrSessions, setAppHrSessions] = useState([])
  const loadAppHrSessions = () => { const id = student?.id; if (!id) { setAppHrSessions([]); return } supabase.from('hr_sessions').select('*').eq('student_id', id).order('created_at', { ascending: false }).limit(20).then(({ data }) => setAppHrSessions((data || []).map(hrSessionAsWorkout)), () => {}) }
  useEffect(() => { loadAppHrSessions() }, [student?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [wearSettingsOpen, setWearSettingsOpen] = useState(false) // Wearables: connections behind the ⚙
  // section target as tally marks (the period that has a target: week first, then day, then month)
  const SectionTally = ({ sectionKey, colour }) => {
    // D / W / M always shown: tally gates where there's a target, a dash where there isn't
    const bp = getSectionProgressByPeriod(sectionKey)
    return (
      <span className="neon-tally-wrap">
        {[['day', 'D'], ['week', 'W'], ['month', 'M']].map(([k, l]) => (
          <span key={k} className="neon-tally-row">
            <span className="neon-tally-per">{l}</span>
            {bp[k]?.target > 0 ? <TallyGate target={bp[k].target} done={bp[k].done} colour={colour} label={({ day: 'Today', week: 'This week', month: 'This month' })[k]} /> : <span className="neon-tally-dash">–</span>}
          </span>
        ))}
      </span>
    )
  }


  // ── Targets by week (Today card, streak, weekly bonus) ──────────────────────
  // weekly-target progress for a section between two dates (same counting as the section bars)
  function sectionWeekProgress(sectionKey, fromStr, toStr) {
    let done = 0, target = 0
    const byQuestion = {}
    sectionTargets.filter(t => t.section_key === sectionKey).forEach(t => { (byQuestion[t.question_label || ''] ||= []).push(t) })
    for (const [questionLabel, list] of Object.entries(byQuestion)) {
      let t = list.find(x => x.student_id === student?.id && parseFrequencyTarget(x.target_value)?.period === 'week')
      if (!t) t = list.find(x => !x.student_id && parseFrequencyTarget(x.target_value)?.period === 'week')
      if (!t) continue
      const freq = parseFrequencyTarget(t.target_value)
      const inRange = sessions.filter(x => x.session_date >= fromStr && x.session_date <= toStr)
      done += Math.min(freq.targetNum, questionLabel
        ? inRange.reduce((sum, x) => sum + questionLoggedCount(sectionKey, questionLabel, x), 0)
        : inRange.filter(x => SECTION_FIELD_CHECK[sectionKey]?.(x)).length)
      target += freq.targetNum
    }
    return { done, target }
  }
  const TARGET_SECTIONS = [['mentality', 'Mentality', '#22B14C'], ['tactical', 'Tactical', '#FF2A2A'], ['technique', 'Technical', '#2F6BFF'], ['physical', 'Physical', '#E6B800'], ['wellbeing', 'Foundation', '#C93BFF']]
  const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const weekStartOf = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }
  // weeks in a row with all the weekly targets hit (this week counts once it's hit)
  function weeklyTargetStreak() {
    let streak = 0
    const thisWeek = weekStartOf(new Date())
    for (let w = 0; w < 52; w++) {
      const start = new Date(thisWeek); start.setDate(start.getDate() - 7 * w)
      const end = new Date(start); end.setDate(end.getDate() + 6)
      let done = 0, target = 0
      for (const [k] of TARGET_SECTIONS) { const p = sectionWeekProgress(k, isoDay(start), isoDay(end)); done += p.done; target += p.target }
      if (!target) break
      const hit = done >= target
      if (w === 0) { if (hit) streak++; continue }   // this week not finished yet: only adds once hit
      if (hit) streak++; else break
    }
    return streak
  }

  useEffect(() => {
    if (!student || !sectionTargets.length || !sessions.length) return
    const ws = weekStartOf(new Date()), we = new Date(ws); we.setDate(we.getDate() + 6)
    TARGET_SECTIONS.forEach(async ([k, label]) => {
      const p = sectionWeekProgress(k, isoDay(ws), isoDay(we))
      if (!p.target || p.done < p.target) return
      const detail = `${label} week of ${isoDay(ws)}`, flag = `kc_tw_${student.id}_${detail}`
      try { if (localStorage.getItem(flag)) return; localStorage.setItem(flag, '1') } catch { /* */ }
      const { count } = await supabase.from('points_log').select('id', { count: 'exact', head: true }).eq('student_id', student.id).ilike('point_type', `%${detail}%`)
      if (!count) awardHousePoints('target_week', detail)
    })
  }, [student?.id, sessions, sectionTargets]) // eslint-disable-line react-hooks/exhaustive-deps

  // Coach reactions on PDP actions -- shown once, then marked seen
  const [reactions, setReactions] = useState([])
  useEffect(() => {
    if (!student?.id) return
    supabase.from('kc_reactions').select('*').eq('student_id', student.id).is('seen_at', null).order('created_at')
      .then(({ data }) => { if (data?.length) setReactions(data) }, () => {})
  }, [student?.id])
  const closeReactions = async () => {
    const ids = reactions.map(r => r.id); setReactions([])
    if (ids.length) await supabase.from('kc_reactions').update({ seen_at: new Date().toISOString() }).in('id', ids).then(() => {}, () => {})
  }

  // Daily reminders (once a day, can be switched off): session today, weekly running left, monthly tests left
  const [appSettingsOpen, setAppSettingsOpen] = useState(false) // Home: Settings tile
  const [remindersOn, setRemindersOn] = useState(() => { try { return localStorage.getItem('kc_reminders') !== 'off' } catch { return true } })
  const [reminderPopup, setReminderPopup] = useState(null)
  const setReminders = on => { setRemindersOn(on); try { localStorage.setItem('kc_reminders', on ? 'on' : 'off') } catch { /* ignore */ } try { saveNotifyRef.current?.({ on }) } catch { /* */ } }
  const saveNotifyRef = useRef(null)
  // ── Reminders (one switch): a MORNING round-up (first open before 2pm) and an EVENING round-up (first open
  // after 5pm) listing what's due, plus ONE-OFF nudges during the day when something new comes up. ──
  const [reminderToast, setReminderToast] = useState(null)
  const buildReminders = (evening) => {
    const items = [], today = new Date().toISOString().split('T')[0], now = new Date()
    const pts = Number(athleteHousePoints?.f2f_question) || 1
    // 📅 session today
    const dow = now.toLocaleDateString('en-GB', { weekday: 'long' }).toLowerCase()
    const todays = (assignedClasses || []).filter(a => a.classes && (a.classes.day_of_week || '').toLowerCase().includes(dow) && assignmentActiveOn(a, today))
      .sort((a, b) => String(a.classes.start_time).localeCompare(String(b.classes.start_time)))
    if (!evening) for (const a of todays) items.push({ icon: '📅', text: `You have a session today at ${String(a.classes.start_time).slice(0, 5)}${a.classes.name ? ` (${a.classes.name})` : ''}` })
    // 📝 PDP today
    try { const dayName = now.toLocaleDateString('en-GB', { weekday: 'long' }); for (const it of getScheduledItemsForDay(dayName).filter(x => !x.completed).slice(0, 4)) items.push({ icon: '📝', text: `PDP today: ${it.text || it.note_text || it.label || ''}` }) } catch { /* */ }
    // 🏃 1+2. weekly Physical targets left + points still on offer
    let onOffer = 0
    try {
      const labels = [...new Set((sectionTargets || []).filter(t => t.section_key === 'physical' && t.question_label).map(t => t.question_label))]
      const left = []
      for (const l of labels) { const r = getQuestionProgressByPeriod('physical', l); if (r?.week?.target > r.week.done) { left.push(`${r.week.target - r.week.done} ${l}`); onOffer += (r.week.target - r.week.done) * pts } }
      if (left.length) items.push({ icon: '🏃', text: `Left this week: ${left.join(', ')} (+${onOffer} pts)` })
    } catch { /* */ }
    // 📋 tests this month
    try { const t2 = getSectionProgressByPeriod('test'); if (t2?.month?.target > 0 && t2.month.done < t2.month.target) items.push({ icon: '📋', text: `Tests: ${t2.month.target - t2.month.done} left to complete this month` }) } catch { /* */ }
    // 🎯 3. monthly focus not set
    try { const miss = ['mentality', 'tactical', 'technique', 'physical'].filter(k => !myFocus?.[k]); if (miss.length) items.push({ icon: '🎯', text: `Pick your ${now.toLocaleDateString('en-GB', { month: 'long' })} focus in ${miss.map(k => ({ mentality: 'Mentality', tactical: 'Tactical', technique: 'Technical', physical: 'Physical' })[k]).join(', ')} (+1 pt each)` }) } catch { /* */ }
    // ⌚ 4. wearable things to confirm
    if (todaysWellbeing?.sleep?.unconfirmed) items.push({ icon: '⌚', text: 'Confirm last night\'s sleep from your wearable' })
    // ⚖️ 5. forgot to check out
    if (activeCheckIn?.attended_at && (now - new Date(activeCheckIn.attended_at)) > 150 * 60000) items.push({ icon: '⚖️', text: 'Check out of your class for your weigh-out points' })
    // 📋 7. MTP this month
    try { const all = [...(tptData.kickboxing || []), ...(tptData.boxing || [])]; if (!all.some(r => String(r.assessed_at || '').slice(0, 7) === today.slice(0, 7))) items.push({ icon: '📋', text: 'Fill in your MTP form this month' }) } catch { /* */ }
    // 🔥 8. streak at risk (evening)
    if (evening) {
      const has = d => (sessions || []).some(x => x.session_date === d && ['running', 'watt_bike', 'bodyweight', 'techniques', 'tactical', 'mentality_log', 'wellbeing', 'other_session'].some(f => { const v = x[f]; return Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : !!v }))
      if (!has(today)) { let n = 0; const d = new Date(); for (let i = 1; i < 60; i++) { d.setDate(d.getDate() - 1); if (has(d.toISOString().split('T')[0])) n++; else break } if (n > 0) items.push({ icon: '🔥', text: `Log something today to keep your ${n}-day streak` }) }
    }
    // ⚖️ 10. comp weight check
    try { const div = parseFloat(String(apData?.weight_division || '').replace(/[^0-9.]/g, '')); const w = Number(student?.weight_kg); if (div && w && w > div) items.push({ icon: '⚖️', text: `Comp weight check: ${(w - div).toFixed(1)}kg over ${div}kg` }) } catch { /* */ }
    return items
  }
  useEffect(() => {
    if (!student || !remindersOn) return
    const today = new Date().toISOString().split('T')[0], h = new Date().getHours()
    const slot = h < 14 ? 'am' : h >= 17 ? 'pm' : null
    if (!slot) return
    const key = `kc_reminders_${slot}`
    try { if (localStorage.getItem(key) === today) return } catch { /* */ }
    const t = setTimeout(() => {
      const items = buildReminders(slot === 'pm')
      try { localStorage.setItem(key, today) } catch { /* */ }
      void items   // round-up pop-up replaced by the Home time-slot card
    }, 2500)
    return () => clearTimeout(t)
  }, [student?.id, remindersOn, assignedClasses.length, sessionsLoaded]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!reminderToast) return; const t = setTimeout(() => setReminderToast(null), 10000); return () => clearTimeout(t) }, [reminderToast])
  // one-off nudges during the day: new PDP items from the coach, league movement, new wearable data to confirm
  useEffect(() => {
    if (!student || !remindersOn) return
    const seen = (k, v) => { try { const old = localStorage.getItem('kc_seen_' + k); localStorage.setItem('kc_seen_' + k, String(v)); return old } catch { return null } }
    const msgs = []
    try { const pn = apData?.pdp_notes || {}; const n = PDP_SECTIONS.reduce((c, sct) => c + ((Array.isArray(pn[sct.key]) ? pn[sct.key] : []).filter(it => it?.visible !== false).length), 0); const old = seen('pdp', n); if (old != null && n > Number(old)) msgs.push(`📝 Your coach added ${n - Number(old)} new PDP item${n - Number(old) > 1 ? 's' : ''}`) } catch { /* */ }
    try { const sl = todaysWellbeing?.sleep?.unconfirmed ? String(todaysWellbeing.sleep.wearable_id || 'sleep') : ''; const old = seen('sleepconf', sl); if (sl && old !== sl) msgs.push('⌚ Your sleep came in from your wearable -- tap Confirm in Foundation') } catch { /* */ }
    if (msgs.length) setReminderToast(msgs.join(' · '))
  }, [student?.id, remindersOn, apData?.pdp_notes, todaysWellbeing?.sleep?.wearable_id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [videoTool, setVideoTool] = useState(null) // { mode: 'jump'|'sprint', distance, onSave, label }
  const [runEffortSel, setRunEffortSel] = useState({}) // running: which effort is being edited, per type ('__new__' = a new one)
  const [showPhysicalSection, setShowPhysicalSection] = useState(false)
  const [showTechniqueSection, setShowTechniqueSection] = useState(false)
  const techniqueSectionRef = useRef(null)
  // Keyed by "style::category::technique" -- holds the live input DOM
  // node for each technique's note field, so the Save button can read
  // its current value without needing a separate piece of state per
  // technique (there can be dozens across all styles/categories).
  const techniqueNoteRefs = useRef({})
  const sncDescRefs = useRef({})
  const sprintTestOtherRef = useRef(null)
  const wattIntervalOtherRef = useRef(null)
  const tacticalNoteRefs = useRef({})
  const [expandedTechniqueCategory, setExpandedTechniqueCategory] = useState(null) // "Boxing::Stance & Movement"
  const [todaysTechniques, setTodaysTechniques] = useState([])
  const [showTacticalSection, setShowTacticalSection] = useState(false)
  const tacticalSectionRef = useRef(null)
  const [expandedTacticalCategory, setExpandedTacticalCategory] = useState(null)
  // closing / changing the open question folds its 'Logged today' list again (so it's folded next time it opens)
  useEffect(() => { setPickDraft(p => { let ch = false; const n = {}; for (const [k, v] of Object.entries(p)) { if (v?.showLog) { ch = true; n[k] = { ...v, showLog: false } } else n[k] = v } return ch ? n : p }) }, [expandedTechniqueCategory, expandedTacticalCategory]) // eslint-disable-line react-hooks/exhaustive-deps
  const [todaysTactical, setTodaysTactical] = useState([])
  const [showMentalitySection, setShowMentalitySection] = useState(false)
  // Sections open like a new page: straight to the top of the open section; closing returns to the squares
  const quadRef = useRef(null)
  const openSec = showPhysicalSection ? 'physical' : showTechniqueSection ? 'technique' : showTacticalSection ? 'tactical' : showMentalitySection ? 'mentality' : null
  const lastOpenSec = useRef(null)
  const SEC_ORDER = ['mentality', 'tactical', 'technique', 'physical']
  const SEC_META = { mentality: ['Mentality', '#22B14C'], tactical: ['Tactical', '#FF2A2A'], technique: ['Technical', '#2F6BFF'], physical: ['Physical', '#E6B800'] }
  const openSection = k => { setShowMentalitySection(k === 'mentality'); setShowTacticalSection(k === 'tactical'); setShowTechniqueSection(k === 'technique'); setShowPhysicalSection(k === 'physical') }
  const closeSections = () => { if (window.history.state?.kcSec) window.history.back(); else openSection(null) }
  const stepSection = d => { const i = SEC_ORDER.indexOf(openSec); if (i < 0) return; openSection(SEC_ORDER[(i + d + SEC_ORDER.length) % SEC_ORDER.length]) }
  useEffect(() => {
    const ref = { physical: physicalSectionRef, technique: techniqueSectionRef, tactical: tacticalSectionRef, mentality: mentalitySectionRef }[openSec]
    const y = el => el ? el.getBoundingClientRect().top + window.scrollY - 70 : null
    const bh = document.body.classList.contains('kc-bh')   // new home: the squares do their own scrolling -- the old jump-to-section must not run
    if (bh) { /* no scroll */ } else if (openSec && ref?.current) requestAnimationFrame(() => { const t = y(ref.current); if (t != null) window.scrollTo({ top: Math.max(0, t), behavior: 'auto' }) })
    else if (!openSec && lastOpenSec.current && quadRef.current) requestAnimationFrame(() => { const t = y(quadRef.current); if (t != null) window.scrollTo({ top: Math.max(0, t), behavior: 'auto' }) })
    // the phone's back closes the open section first
    if (openSec && !lastOpenSec.current) { try { window.history.pushState({ ...(window.history.state || {}), kcSec: 1 }, '') } catch { /* */ } }
    // remember the section for a few minutes (reopening the app comes back to it)
    try { if (openSec) localStorage.setItem('kc_last_section', JSON.stringify({ k: openSec, at: Date.now() })); else localStorage.removeItem('kc_last_section') } catch { /* */ }
    lastOpenSec.current = openSec
  }, [openSec]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onPop = () => { if (lastOpenSec.current) openSection(null) }
    window.addEventListener('popstate', onPop)
    try { const l = JSON.parse(localStorage.getItem('kc_last_section') || 'null'); if (l && Date.now() - l.at < 10 * 60000 && SEC_ORDER.includes(l.k)) setTimeout(() => openSection(l.k), 400) } catch { /* */ }
    return () => window.removeEventListener('popstate', onPop)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const mentalitySectionRef = useRef(null)
  const [showWellbeingSection, setShowWellbeingSection] = useState(false)
  const wellbeingSectionRef = useRef(null)
  const physicalSectionRef = useRef(null)
  const runPanelRef = useRef(null)
  const wattPanelRef = useRef(null)
  const bodyweightPanelRef = useRef(null)
  const stretchPanelRef = useRef(null)
  const [activePhysicalCategory, setActivePhysicalCategory] = useState(null)
  // section header tapped (go back one step): an open Physical card (Watt bike, Running…) closes first, then the section
  useEffect(() => {
    const onBack = e => { if (activePhysicalCategory) { e.detail.handled = true; setActivePhysicalCategory(null); setExpandedHomeRun(null); setExpandedHomeWatt(null); setExpandedHomeBodyweight(null); setExpandedHomeStretch(null); } }
    window.addEventListener('kc-section-back', onBack)
    return () => window.removeEventListener('kc-section-back', onBack)
  }, [activePhysicalCategory]) // eslint-disable-line react-hooks/exhaustive-deps
  const showRunCards = activePhysicalCategory === 'running'
  const showWattCards = activePhysicalCategory === 'watt_bike'
  const showBodyweightCards = activePhysicalCategory === 'bodyweight'
  const showStretchCards = activePhysicalCategory === 'stretch'
  const [expandedHomeWatt, setExpandedHomeWatt] = useState(null)
  const [expandedHomeBodyweight, setExpandedHomeBodyweight] = useState(null)
  const bwOpenRow = useRef(0)   // row of the open Bodyweight card (its panel opens under that row)
  const [expandedHomeStretch, setExpandedHomeStretch] = useState(null)
  const [stretchInfoOpen, setStretchInfoOpen] = useState({})

  useEffect(() => {
    supabase.from('team_settings').select('*').in('key', ['weight_target_pct_in_comp', 'weight_target_pct_out_comp', 'weight_target_active_mode'])
      .then(({ data }) => {
        if (!data) return
        const inComp = data.find(d => d.key === 'weight_target_pct_in_comp')
        const outComp = data.find(d => d.key === 'weight_target_pct_out_comp')
        const mode = data.find(d => d.key === 'weight_target_active_mode')
        if (inComp) setWeightTargetPctInComp(parseFloat(inComp.value))
        if (outComp) setWeightTargetPctOutComp(parseFloat(outComp.value))
        if (mode) setWeightTargetActiveMode(mode.value)
      })
  }, [])

  useEffect(() => {
    supabase.from('team_settings').select('*').in('key', ['card_date_all_sessions_from', 'card_date_all_sessions_to', 'card_date_all_sessions_scope'])
      .then(({ data }) => {
        if (!data?.length) return
        const from = data.find(d => d.key === 'card_date_all_sessions_from')?.value
        const to = data.find(d => d.key === 'card_date_all_sessions_to')?.value
        const scope = data.find(d => d.key === 'card_date_all_sessions_scope')?.value
        if (from && to && (scope === 'athletes' || scope === 'both')) {
          const r = rollingCardRange(from)
          setCoachAttendanceDateSettings(r || { from, to })
        }
      })
  }, [])

  useEffect(() => {
    supabase.from('team_settings').select('*').in('key', ['card_date_f2f_sessions_from', 'card_date_f2f_sessions_to', 'card_date_f2f_sessions_scope'])
      .then(({ data }) => {
        if (!data?.length) return
        const from = data.find(d => d.key === 'card_date_f2f_sessions_from')?.value
        const to = data.find(d => d.key === 'card_date_f2f_sessions_to')?.value
        const scope = data.find(d => d.key === 'card_date_f2f_sessions_scope')?.value
        if (from && to && (scope === 'athletes' || scope === 'both')) {
          const r = rollingCardRange(from)
          setCoachF2fDateSettings(r || { from, to })
        }
      })
  }, [])

  // Clicking outside the Physical section collapses the whole thing;
  // clicking outside an open detail panel (but still inside Physical)
  // collapses just that panel.
  useEffect(() => {
    if (!showPhysicalSection) return
    function handleClick(e) {
      if (physicalSectionRef.current && !physicalSectionRef.current.contains(e.target) && !e.target.closest?.('[role="dialog"], [aria-modal="true"]')) {
        setShowPhysicalSection(false)
        setActivePhysicalCategory(null)
        setExpandedHomeRun(null)
        setExpandedHomeWatt(null)
        setExpandedHomeBodyweight(null)
        setExpandedHomeStretch(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showPhysicalSection])

  useEffect(() => {
    if (!showTechniqueSection) return
    function handleClick(e) {
      if (techniqueSectionRef.current && !techniqueSectionRef.current.contains(e.target) && !e.target.closest?.('[role="dialog"], [aria-modal="true"]')) {
        setShowTechniqueSection(false)
        setExpandedTechniqueCategory(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showTechniqueSection])

  useEffect(() => {
    if (!showTacticalSection) return
    function handleClick(e) {
      if (tacticalSectionRef.current && !tacticalSectionRef.current.contains(e.target) && !e.target.closest?.('[role="dialog"], [aria-modal="true"]')) {
        setShowTacticalSection(false)
        setExpandedTacticalCategory(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showTacticalSection])

  useEffect(() => {
    if (!showMentalitySection) return
    function handleClick(e) {
      if (mentalitySectionRef.current && !mentalitySectionRef.current.contains(e.target) && !e.target.closest?.('[role="dialog"], [aria-modal="true"]')) {
        setShowMentalitySection(false)
        setExpandedHomeMentality(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showMentalitySection])

  useEffect(() => {
    if (!showWellbeingSection) return
    function handleClick(e) {
      if (wellbeingSectionRef.current && !wellbeingSectionRef.current.contains(e.target) && !e.target.closest?.('[role="dialog"], [aria-modal="true"]')) {
        setShowWellbeingSection(false)
        setExpandedHomeWb(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showWellbeingSection])

  useEffect(() => {
    if (!expandedHomeRun) return
    function handleClick(e) {
      if (e.target?.closest?.('[role="dialog"], [aria-modal="true"], .kc-focus')) return   // the focus box (Set as focus) isn't 'outside' either   // a pop-up on top (e.g. HR recovery) isn't 'outside'
      if (runPanelRef.current && !runPanelRef.current.contains(e.target)) setExpandedHomeRun(null)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [expandedHomeRun])

  useEffect(() => {
    if (!expandedHomeWatt) return
    function handleClick(e) {
      if (e.target?.closest?.('[role="dialog"], [aria-modal="true"], .kc-focus')) return   // the focus box (Set as focus) isn't 'outside' either   // a pop-up on top (e.g. HR recovery) isn't 'outside'
      if (wattPanelRef.current && !wattPanelRef.current.contains(e.target)) setExpandedHomeWatt(null)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [expandedHomeWatt])

  useEffect(() => {
    if (!expandedHomeBodyweight) return
    function handleClick(e) {
      if (e.target?.closest?.('[role="dialog"], [aria-modal="true"], .kc-focus')) return   // the focus box (Set as focus) isn't 'outside' either   // a pop-up on top (e.g. HR recovery) isn't 'outside'
      if (bodyweightPanelRef.current && !bodyweightPanelRef.current.contains(e.target)) setExpandedHomeBodyweight(null)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [expandedHomeBodyweight])

  useEffect(() => {
    if (expandedHomeStretch == null) return
    function handleClick(e) {
      if (e.target?.closest?.('[role="dialog"], [aria-modal="true"], .kc-focus')) return   // the focus box (Set as focus) isn't 'outside' either   // a pop-up on top (e.g. HR recovery) isn't 'outside'
      if (stretchPanelRef.current && !stretchPanelRef.current.contains(e.target)) setExpandedHomeStretch(null)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [expandedHomeStretch])
  const [todaysRunning, setTodaysRunning] = useState([])
  const [todaysWattBike, setTodaysWattBike] = useState([])
  const [todaysBodyweight, setTodaysBodyweight] = useState([])
  const [todaysStretches, setTodaysStretches] = useState(['', '', ''])
  const [expandedStretchFlow, setExpandedStretchFlow] = useState(null) // index of the stretch flow card opened full-size
  const [followFlow, setFollowFlow] = useState(null)
  const [stretchRangesOpen, setStretchRangesOpen] = useState(false) // Stretch ranges list starts collapsed
  const [todaysSnc, setTodaysSnc] = useState([])
  const [showSncCards, setShowSncCards] = useState(false)
  const [sncRoutineDraft, setSncRoutineDraft] = useState('')
  const [savingPhysical, setSavingPhysical] = useState(false)
  const [moduleSubType, setModuleSubType] = useState({})
  const [loading, setLoading]   = useState(true)
  // A parent (linked to children by a coach's invite) who isn't an athlete themselves -> parent screen.
  // Athletes are unaffected: this only runs when no athlete record is linked to this login.
  useEffect(() => {
    if (loading || student || !profile?.id) return
    supabase.from('guardians').select('id', { count: 'exact', head: true }).eq('parent_member_id', profile.id)
      .then(({ count }) => { if (count > 0) window.location.replace('/parent') })
  }, [loading, student, profile?.id])
  const [editNote, setEditNote] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [saving, setSaving]     = useState(false)

  useEffect(() => {
    if (profile) load()
    else if (profile === null) setLoading(false)
  }, [profile])

  async function load() {
    try {
      const { data: sRows } = await supabase
        .from('students')
        .select('*, members(first_name, last_name, date_of_birth, email, phone, houses(name))')
        .eq('member_id', appMemberId)
        .limit(1)
      const s = sRows?.[0] || null
      setStudent(s)
      if (s) {
        const [{ data: ap }, { data: pts }, { data: sess }, { data: myAtt }] = await Promise.all([
          supabase.from('athlete_profiles').select('*').eq('student_id', s.id).limit(1),
          supabase.from('points_log').select('*').eq('student_id', s.id).order('awarded_at', { ascending: false }).limit(20),
          supabase.from('fit2fight_sessions').select('*').eq('student_id', s.id).order('session_date', { ascending: false }),
          supabase.from('attendance').select('*').eq('student_id', s.id).order('session_date', { ascending: false }),
        ])
        setApData(ap?.[0] || null)
        setAlterEgoWorkbook(ap?.[0]?.alter_ego_workbook || {})
        setPoints(pts || [])
        setSessions(sess || [])
        setAttendanceData(myAtt || [])
        // Reset the tracked "today's session row" ref on a fresh load --
        // stale from a previous load, this could otherwise cause saves
        // to target the wrong row (or the wrong day) after a reload.
        todaysSessionIdRef.current = (sess || []).find(s2 => s2.session_date === new Date().toISOString().split('T')[0])?.id ?? null

        // (removed: a read of every athlete's attendance that nothing on this page used)

        supabase.from('student_class_assignments').select('*, classes(*)')
          .eq('student_id', s.id)
          .then(({ data, error }) => { if (!error) setAssignedClasses(sortByDayTime(data || [])) })

        supabase.from('holidays').select('*').then(({ data }) => setHolidays(data || []))

        supabase.from('opponent_notes').select('*').eq('student_id', s.id).order('created_at', { ascending: true })
          .then(({ data, error }) => { if (!error) setOpponentNotes(data || []) })

        // Sweep the Sheds -- tasks a coach has assigned to this athlete
        supabase.from('shed_tasks').select('*').eq('student_id', s.id).order('assigned_at', { ascending: false })
          .then(({ data, error }) => { if (!error) setShedTasks(data || []) })

        // Every target (section-level AND individual question-level)
        // that could apply to this athlete -- either team-wide or set
        // specifically for them. Used to build the combined done/target
        // ratio shown on each section header.
        supabase.from('team_targets').select('*')
          .or(`student_id.is.null,student_id.eq.${s.id}`)
          .then(({ data, error }) => { if (!error) setSectionTargets(data || []) })

        // Coach notes are private by default now (only visible if
        // explicitly shared) -- the athlete's own notes, and a few
        // coach actions that represent the athlete's own activity
        // (e.g. completing a PDP task), stay visible regardless.
        supabase.from('athlete_notes_log').select('*').eq('student_id', s.id)
          .or('author_role.eq.athlete,visible_to_athlete.eq.true')
          .order('logged_at', { ascending: false })
          .then(({ data, error }) => { if (!error) setMyNotesLog(data || []) })

        supabase.from('tpt_kickboxing').select('*').eq('student_id', s.id).order('assessed_at', { ascending: false }).limit(2)
          .then(({ data, error }) => { if (!error) setTptData(prev => ({ ...prev, kickboxing: data || [] })) })
        supabase.from('tpt_boxing').select('*').eq('student_id', s.id).order('assessed_at', { ascending: false }).limit(2)
          .then(({ data, error }) => { if (!error) setTptData(prev => ({ ...prev, boxing: data || [] })) })

        // MTP benchmark only currently exists for boxing (KRBA) --
        // there's no equivalent for kickboxing yet, so the MTP radar
        // axis is only meaningful for KRBA athletes for now.
        supabase.from('ttp_benchmarks').select('*').eq('discipline', 'boxing')
          .order('set_at', { ascending: false }).limit(1)
          .then(({ data, error }) => { if (!error) setTtpBenchmark(data?.[0] || null) })

        supabase.from('ttp_benchmarks').select('*').eq('discipline', 'kickboxing')
          .order('set_at', { ascending: false }).limit(1)
          .then(({ data, error }) => { if (!error) setTtpBenchmarkKB(data?.[0] || null) })

        loadConnections(s.id).then(setWearableConnections)
        loadWorkouts(s.id).then(setWhoopSessions)
        loadDaily(s.id).then(setWearableDaily)
        // Inside the Android app: quietly push the latest Health Connect data, then refresh
        healthConnect.autoSyncIfLinked().then(r => { if (r) { loadDaily(s.id).then(setWearableDaily); loadWorkouts(s.id).then(setWhoopSessions); loadConnections(s.id).then(setWearableConnections) } })

        supabase.from('classes').select('*').eq('active', true).order('day_of_week').order('start_time')
          .then(({ data, error }) => { if (!error) setAllClasses(data || []) })

        supabase.from('club_events').select('*').eq('send_to_all_students', true).order('event_date')
          .then(({ data, error }) => {
            if (error) return
            const relevant = (data || []).filter(ev => {
              if (ev.target_type === 'individual') return ev.target_student_id === s.id
              if (ev.target_type === 'kr') return !!s.is_kr
              if (ev.target_type === 'krba') return isKrbaToo(s)
              return true // 'all' or unset (older events)
            })
            setClubEvents(relevant)
          })

        supabase.from('athlete_reports').select('*').eq('student_id', s.id).order('sent_at', { ascending: false })
          .then(({ data, error }) => { if (!error) setMyReports(data || []) })

        // Ranks come from kc_athlete_rank_points (totals + house only -- no names or
        // contact details). Falls back to the old direct reads if that function isn't there yet.
        const [{ data: houseData }, rankRpc0, hidRpc] = await Promise.all([
          supabase.from('houses').select('id, name, points').order('points', { ascending: false }),
          supabase.rpc('kc_athlete_rank_points'),
          supabase.rpc('public_league_hidden'),
        ])
        // people kept off the leagues don't count in anyone else's rank
        const hidSet = new Set((hidRpc?.data || []).map(r => r.student_id))
        const rankRpc = rankRpc0?.data ? { ...rankRpc0, data: rankRpc0.data.filter(r => !hidSet.has(r.student_id)) } : rankRpc0
        setHouses(houseData || [])
        let rankData = null
        if (!rankRpc.error && rankRpc.data) {
          rankData = rankRpc.data.map(r => ({ id: r.student_id, house_points: r.house_points, members: { houses: { name: r.house_name } } }))
          setRankList(rankData)
          setTruePointTotals(Object.fromEntries(rankRpc.data.map(r => [r.student_id, Number(r.total_points) || 0])))
        } else {
          const { data: rd } = await supabase.from('students').select('id, house_points, members(houses(name))')
            .or('is_kr.eq.true,is_pts.eq.true,discipline.eq.KRBA')
          rankData = rd
          setRankList(rankData || [])
        }

        if (rankRpc.error && rankData?.length) {
          const { data: ptsLog } = await supabase.from('points_log').select('student_id, points_awarded')
            .in('student_id', rankData.map(r => r.id))
          const totals = {}
          ;(ptsLog || []).forEach(p => { totals[p.student_id] = (totals[p.student_id] || 0) + (p.points_awarded || 0) })
          setTruePointTotals(totals)
        }
      }
    } catch(e) {
      console.error('AthleteApp load error:', e)
    }
    setLoading(false)
  }

  async function saveNote(text) {
    if (!student) return
    setSaving(true)
    const current = apData?.pdp_notes || {}
    const updated = { ...current, athlete_notes: text ? [text] : [] }
    await supabase.from('athlete_profiles')
      .upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    setApData(a => ({ ...(a || {}), pdp_notes: updated }))
    setEditNote(false)
    setSaving(false)
  }

  // Athlete adds one of their own shared PDP items to their calendar --
  // matches the coach's own "send to timetable" feature, so the athlete
  // can schedule when they'll actually work on something their coach
  // has shared with them.
  // Athlete's own "Ready" competition-prep notes -- unlike the
  // coach-authored PDP sections above (shared, read-only to the
  // athlete), this is written by the athlete themselves.
  async function saveAthletePdpReadyField(field, value) {
    if (!student) return
    const pdp = apData?.pdp_notes || {}
    const updated = { ...pdp, ready: { ...(pdp.ready || {}), [field]: value } }
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    if (error) { alert('Error saving: ' + error.message); return }
    setApData(a => ({ ...a, pdp_notes: updated }))
    flashSaved()
  }

  // Next upcoming date (including today) for a given weekday name --
  // used to attach a note to a specific real session occurrence rather
  // than just a recurring day-of-week pattern.
  function nextDateForDayOfWeek(dayName) {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    const targetIdx = days.indexOf(dayName)
    if (targetIdx === -1) return null
    const d = new Date()
    const diff = (targetIdx - d.getDay() + 7) % 7
    d.setDate(d.getDate() + diff)
    return d.toISOString().split('T')[0]
  }

  const [addedToSessionConfirm, setAddedToSessionConfirm] = useState(null) // class_id just confirmed, briefly shown

  // Attaches the current PDP item's text as a session note (same
  // attendance.note field/mechanism as the Weekly Timetable) to the
  // next real upcoming occurrence of a specific assigned class --
  // separate from the recurring day/time reminder below, this ties the
  // note to one actual session so it shows up when that session is
  // pressed in the Weekly Timetable.
  async function addNoteToSpecificSession(classInfo, classId) {
    if (!athleteTimetableModal) return
    const dateStr = nextDateForDayOfWeek(classInfo.day_of_week)
    if (!dateStr) return
    const existingAttendance = attendanceData.find(a => a.class_id === classId && a.session_date === dateStr)
    await saveSessionNote({
      attendanceId: existingAttendance?.id || null, dateStr, classId,
      noteText: athleteTimetableModal.item,
      onSaved: () => {
        setAddedToSessionConfirm(classId)
        setTimeout(() => setAddedToSessionConfirm(null), 2000)
      },
    })
  }

  function ScheduleWizardPanel() {
    const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    return (
      <div>
        {schedWizardStep === 'days' && (
          <>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>Which day(s)? (repeats every week)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {DAYS_OF_WEEK.map(d => (
                <button key={d} type="button" onClick={() => setSchedWizardDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])}
                  className="btn btn-sm" style={{ background: schedWizardDays.includes(d) ? '#E24B4A20' : undefined, borderColor: schedWizardDays.includes(d) ? '#E24B4A' : undefined }}>
                  {d.slice(0, 3)}
                </button>
              ))}
            </div>

            {/* Actual assigned classes on the selected day(s) -- picking
                one attaches this note directly to that upcoming session
                (separate from the recurring reminder below), viewable
                from the Weekly Timetable when that session is pressed. */}
            {schedWizardDays.length > 0 && (() => {
              const classesOnSelectedDays = currentAssignedClasses.filter(a => schedWizardDays.includes(a.classes?.day_of_week))
              if (!classesOnSelectedDays.length) return null
              return (
                <div style={{ marginBottom: 14, padding: 10, background: 'var(--bg-secondary)', borderRadius: 'var(--radius)' }}>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>Or attach to one of your actual sessions:</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {classesOnSelectedDays.map(a => (
                      <button key={a.id} type="button" className="btn btn-sm" style={{ justifyContent: 'space-between' }}
                        onClick={() => addNoteToSpecificSession(a.classes, a.class_id)}>
                        <span>{a.classes?.name} — {a.classes?.day_of_week} {a.classes?.start_time?.slice(0, 5)}</span>
                        {addedToSessionConfirm === a.class_id && <span style={{ color: '#1D9E75', fontWeight: 600 }}>✓ Added to session</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })()}

            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Time (optional)</label>
            <input type="time" value={schedWizardTime} onChange={e => setSchedWizardTime(e.target.value)} style={{ width: '100%', marginBottom: 14 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" disabled={!schedWizardDays.length} onClick={() => setSchedWizardStep('metric')}>Next</button>
              <button className="btn" onClick={() => setAthleteTimetableModal(null)}>Cancel</button>
            </div>
          </>
        )}

        {schedWizardStep === 'metric' && (
          <>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 8 }}>How should this be measured? (optional)</label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              {[['rounds', 'Rounds'], ['time', 'Time'], ['reps', 'Reps']].map(([key, label]) => (
                <button key={key} type="button" className="btn btn-sm" style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => { setSchedWizardMetricType(key); setSchedWizardStep('value') }}>{label}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={athleteSendToTimetable}>Save (no detail)</button>
              <button className="btn" onClick={() => setSchedWizardStep('days')}>Back</button>
            </div>
          </>
        )}

        {schedWizardStep === 'value' && (
          <>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>
              {schedWizardMetricType === 'rounds' ? 'How many rounds?' : schedWizardMetricType === 'time' ? 'How long (seconds)?' : 'How many reps?'}
            </label>
            <input type="number" inputMode="numeric" value={schedWizardValue} onChange={e => setSchedWizardValue(e.target.value)}
              placeholder={schedWizardMetricType === 'time' ? 'e.g. 30' : 'e.g. 3'} style={{ width: '100%', marginBottom: 14 }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" disabled={!schedWizardValue} onClick={athleteSendToTimetable}>Save</button>
              {schedWizardMetricType === 'rounds' && (
                <button className="btn" disabled={!schedWizardValue} onClick={() => setSchedWizardStep('submetric')}>Next</button>
              )}
              <button className="btn" onClick={() => setSchedWizardStep('metric')}>Back</button>
            </div>
          </>
        )}

        {schedWizardStep === 'submetric' && (
          <>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 8 }}>Per round, measured by?</label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              {[['time', 'Time'], ['reps', 'Reps']].map(([key, label]) => (
                <button key={key} type="button" className="btn btn-sm" style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => { setSchedWizardSubType(key); setSchedWizardStep('subvalue') }}>{label}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={athleteSendToTimetable}>Save (rounds only)</button>
              <button className="btn" onClick={() => setSchedWizardStep('value')}>Back</button>
            </div>
          </>
        )}

        {schedWizardStep === 'subvalue' && (
          <>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>
              {schedWizardSubType === 'time' ? 'Seconds per round?' : 'Reps per round?'}
            </label>
            <input type="number" inputMode="numeric" value={schedWizardSubValue} onChange={e => setSchedWizardSubValue(e.target.value)}
              placeholder={schedWizardSubType === 'time' ? 'e.g. 30' : 'e.g. 10'} style={{ width: '100%', marginBottom: 14 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" disabled={!schedWizardSubValue} onClick={athleteSendToTimetable}>Save</button>
              <button className="btn" onClick={() => setSchedWizardStep('submetric')}>Back</button>
            </div>
          </>
        )}
      </div>
    )
        }

  async function athleteSendToTimetable() {
    if (!athleteTimetableModal || !schedWizardDays.length || !student) return
    const { sectionKey, item } = athleteTimetableModal
    const key = `__timetable_${sectionKey}`
    const pdp = apData?.pdp_notes || {}
    const current = pdp[key] || {}
    const metric = schedWizardMetricType ? {
      type: schedWizardMetricType,
      value: schedWizardValue || null,
      subType: schedWizardMetricType === 'rounds' ? schedWizardSubType : null,
      subValue: schedWizardMetricType === 'rounds' ? (schedWizardSubValue || null) : null,
    } : null
    const updated = {
      ...pdp,
      [key]: { ...current, [item]: { days: schedWizardDays, time: schedWizardTime || null, metric } },
    }
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    if (error) { alert('Error adding to calendar: ' + error.message); return }
    setApData(a => ({ ...a, pdp_notes: updated }))
    awardHousePoints('pdp_calendar')
    setAthleteTimetableModal(null)
    setSchedWizardStep('days'); setSchedWizardDays([]); setSchedWizardTime('')
    setSchedWizardMetricType(null); setSchedWizardValue(''); setSchedWizardSubType(null); setSchedWizardSubValue('')
  }

  // Looks up a scheduled timetable entry for a given PDP item, if the
  // athlete has already added it to their calendar. Recurring -- days
  // is an array of weekday names it repeats on every week, not a
  // single date.
  // All items the athlete has scheduled (via the wizard above) that
  // repeat on a given weekday, across every PDP section -- this is what
  // actually "sends" a scheduled item to the Weekly Timetable.
  function getScheduledItemsForDay(day) {
    const pdp = pdpForAthlete(apData?.pdp_notes)
    const out = []
    PDP_SECTIONS.forEach(section => {
      const key = `__timetable_${section.key}`
      Object.entries(pdp[key] || {}).forEach(([item, entry]) => {
        if (entry?.days?.includes(day)) {
          const metricStr = formatScheduleMetric(entry.metric)
          out.push({ item, text: item + (metricStr ? ` — ${metricStr}` : ''), time: entry.time, completed: entry.completed, sectionKey: section.key, colour: section.colour })
        }
      })
    })
    return out
  }
  function timetableEntry(sectionKey, item) {
    return ((apData?.pdp_notes || {})[`__timetable_${sectionKey}`] || {})[item] || null
  }

  // Lets the athlete add their own "to do" item directly -- writes to
  // the SAME pdp_notes field the coach's view reads/writes, so it's
  // immediately visible to the coach too, no separate "send" step
  // (matching how the coach's to-do items are already always visible
  // to the athlete).
  async function addAthleteToDoItem(toDoKey, text) {
    if (!text.trim() || !student) return
    const currentNotes = apData?.pdp_notes || {}
    const updated = { ...currentNotes, [toDoKey]: [...(currentNotes[toDoKey] || []), text.trim()] }
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    if (error) { alert('Error adding note: ' + error.message); return }
    setApData(a => ({ ...a, pdp_notes: updated }))
  }
  // Removes one specific item (by its text) from a PDP section array
  // (Maintain/Work-on/To-do/Notes) -- these are plain string arrays,
  // not rows with their own ids, so matched and removed by exact text.
  async function removeAthletePdpItem(sectionKey, itemText) {
    if (!student) return
    const currentNotes = apData?.pdp_notes || {}
    const current = currentNotes[sectionKey] || []
    const idx = current.indexOf(itemText)
    if (idx === -1) return
    const updatedArray = [...current.slice(0, idx), ...current.slice(idx + 1)]
    const updated = { ...currentNotes, [sectionKey]: updatedArray }
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    if (error) { alert('Error deleting note: ' + error.message); return }
    setApData(a => ({ ...a, pdp_notes: updated }))
  }
  // Short "3 rounds x 30 sec" style summary of a scheduled item's metric.
  function formatScheduleMetric(metric) {
    if (!metric?.type) return null
    if (metric.type === 'rounds') {
      let s = `${metric.value || '?'} round${metric.value == 1 ? '' : 's'}`
      if (metric.subType === 'time' && metric.subValue) s += ` × ${metric.subValue}s`
      if (metric.subType === 'reps' && metric.subValue) s += ` × ${metric.subValue} reps`
      return s
    }
    if (metric.type === 'time') return metric.value ? `${metric.value}s` : null
    if (metric.type === 'reps') return metric.value ? `${metric.value} reps` : null
    return null
  }

  async function toggleShedTask(taskId, completed) {
    const { error } = await supabase.from('shed_tasks')
      .update({ completed, completed_at: completed ? new Date().toISOString() : null })
      .eq('id', taskId)
    if (error) { alert('Error updating task: ' + error.message); return }
    setShedTasks(prev => prev.map(t => t.id === taskId ? { ...t, completed, completed_at: completed ? new Date().toISOString() : null } : t))
    // 🧹 points for each Sweep the sheds task done -- only after the tick has saved, and once per task (unticking / re-ticking never scores again)
    if (completed) {
      const task = shedTasks.find(t => t.id === taskId)
      await awardHousePoints('sweep_task', `${(task?.task_text || 'Task').slice(0, 100)} #${String(taskId).slice(0, 8)}`)
    }
  }

  async function addOwnOpponentNote(opponentName, noteText) {
    if (!student || !opponentName.trim() || !noteText.trim()) return
    const { data, error } = await supabase.from('opponent_notes').insert({
      student_id: student.id, opponent_name: opponentName.trim(), note_text: noteText.trim(),
      author_role: 'athlete', author_member_id: profile?.id || null, is_shared: true,
    }).select().single()
    if (error) { alert('Error saving note: ' + error.message); return }
    setOpponentNotes(prev => [...prev, data])
  }

  async function updateOwnOpponentNote(noteId, newText) {
    if (!newText.trim()) return
    const { error } = await supabase.from('opponent_notes').update({ note_text: newText.trim() }).eq('id', noteId)
    if (error) { alert('Error updating note: ' + error.message); return }
    setOpponentNotes(prev => prev.map(n => n.id === noteId ? { ...n, note_text: newText.trim() } : n))
    setEditingOpponentNoteId(null)
  }

  // (Sleep used to be auto-filled silently from a wearable here; it is now a
  // tap-to-add suggestion inside the Sleep question -- see WearableSuggestions.)

  useEffect(() => {
    const todaysDate = new Date().toISOString().split('T')[0]
    const todaysSession = sessions.find(s => s.session_date === todaysDate)
    setTodaysWellbeing(todaysSession?.wellbeing || {})
    setSessionsLoaded(true)
    // Most recent PRIOR day with any wellbeing logged -- used purely as
    // a convenience pre-fill (sleep hours, nutrition choice, etc. tend
    // to repeat day to day), never written to today's record until the
    // athlete actually taps Save/selects it themselves. Deliberately
    // NOT used for the running-total fields (hydration/outdoors/talk
    // counts) -- those reset to 0 every day by design, and pre-filling
    // them with yesterday's final total would misleadingly suggest
    // today's total already includes water/time/conversations that
    // haven't actually happened yet.
    const priorWithWellbeing = sessions
      .filter(s => s.session_date < todaysDate && s.wellbeing && Object.keys(s.wellbeing).length > 0)
      .sort((a, b) => b.session_date.localeCompare(a.session_date))[0]
    setLastWellbeing(priorWithWellbeing?.wellbeing || {})
    setTodaysMentalityLog(todaysSession?.mentality_log || {})
    setTodaysTest(todaysSession?.test || {})
    setTodaysRunning(toEntries(todaysSession?.running))
    setTodaysWattBike(toEntries(todaysSession?.watt_bike))
    setTodaysBodyweight(toEntries(todaysSession?.bodyweight))
    setTodaysStretches(todaysSession?.stretch_flows || ['', '', ''])
    setTodaysSnc(toEntries(todaysSession?.snc))
    setTodaysTechniques(toEntries(todaysSession?.techniques))
    setTodaysTactical(toEntries(todaysSession?.tactical))
  }, [sessions])

  useEffect(() => {
    supabase.from('settings').select('key,value').in('key', ['f2f_run_categories', 'f2f_interval_modes', 'f2f_bodyweight_types', 'f2f_stretch_options', 'athlete_house_points'])
      .then(({ data }) => {
        const map = Object.fromEntries((data || []).map(r => [r.key, r.value]))
        setRunCategoryTests(map.f2f_run_categories || {})
        setIntervalModes(map.f2f_interval_modes || ['20 seconds on 20 seconds off', '30 seconds on 30 seconds off', '40 seconds on 20 seconds off'])
        setBodyweightTypeOptions(map.f2f_bodyweight_types || ['Push-ups', 'Pull-ups', 'Squats', 'Dips', 'Sit-ups', 'Burpees', 'Other'])
        setStretchOptionsList(map.f2f_stretch_options || ['Other'])
        setAthleteHousePoints({ f2f_question: 1, f2f_focus: 3, checkin: 0, checkout: 0, weigh_in: 3, weigh_out: 3, full_checkin: 0, pdp_action: 0, pdp_focus: 5, pdp_day: 5, pdp_complete: 5, pdp_calendar: 1, target_week: 5, sweep_task: 5, ...(map.athlete_house_points || {}) })
      })
  }, [])

  // Awards house + individual points for an athlete's own in-app action
  // (F2F quick-log, self check-in, sending a PDP note to calendar).
  // Uses the atomic adjust_student_points RPC (a single UPDATE
  // statement) rather than reading the current total and writing it
  // back, which is what let two point-awards landing close together
  // silently clobber one another and lose points -- exactly what
  // happened to Millan Rai's stored total vs their points_log history.
  // Also logs a points_log row (same as every other point award in the
  // app) so it shows up with a reason in the athlete's own points
  // history list, not just as an invisible bump to the raw totals.
  // A cleared / removed question takes back the house point it earned today:
  // a matching minus entry is added (history stays honest, totals net out),
  // student + house totals go down, no animation. Only ever undoes an award
  // actually made today for that question, and never more than once.
  async function revokeF2fQuestionPoint(questionLabel) {
    if (!student) return
    {
      const fnMissing = e => e && (e.code === 'PGRST202' || /could not find the function/i.test(e.message || ''))
      const { data: taken, error } = await supabase.rpc('kc_revoke_my_f2f_point', { p_detail: questionLabel })
      if (!error) {
        if (taken > 0) {
          setStudent(prev => prev ? { ...prev, individual_points: (prev.individual_points || 0) - taken } : prev)
          setMonthHousePoints(n => Math.max(0, (n || 0) - taken))
        }
        return
      }
      if (!fnMissing(error)) return
    }
    const today = new Date().toISOString().split('T')[0]
    const award = `F2F question logged: ${questionLabel}`, undo = `F2F question cleared: ${questionLabel}`
    const { data: rows, error } = await supabase.from('points_log').select('point_type, points_awarded')
      .eq('student_id', student.id).in('point_type', [award, undo]).gte('awarded_at', today)
    if (error) return
    const awards = (rows || []).filter(r => r.point_type === award)
    const net = awards.length - (rows || []).filter(r => r.point_type === undo).length
    if (net <= 0) return
    const amount = awards[0]?.points_awarded || athleteHousePoints.f2f_question || 0
    if (!amount) return
    const { data: s } = await supabase.from('students').select('members(houses(name))').eq('id', student.id).single()
    await supabase.rpc('adjust_student_points', { p_student_id: student.id, p_house_delta: -amount, p_individual_delta: -amount })
    await supabase.from('points_log').insert({
      student_id: student.id, point_type: undo, points_awarded: -amount, point_scope: 'both', awarded_at: new Date().toISOString(),
    })
    const houseName = s?.members?.houses?.name
    if (houseName) await supabase.rpc('adjust_house_points', { p_house_name: houseName, p_delta: -amount })
    setStudent(prev => prev ? { ...prev, house_points: (prev.house_points || 0) - amount, individual_points: (prev.individual_points || 0) - amount } : prev)
    setMonthHousePoints(n => Math.max(0, (n || 0) - amount))
  }

  // which class an award is for (check in / out and weigh in / out count once per class per day)
  function classLabelFor(classId) {
    const c = (assignedClasses || []).find(a => a.classes?.id === classId)?.classes
    return c ? [c.day_of_week, String(c.start_time || '').slice(0, 5), c.name].filter(Boolean).join(' ') : null
  }
  // Taking back a point (e.g. a PDP action unticked the same day)
  const [sectionPts, setSectionPts] = useState({})
  const [ptsTick, setPtsTick] = useState(0)   // bumped after every award / take-back so the section PTS refresh
  async function revokeHousePoints(reasonKey, detail) {
    if (!student) return
    const { data: taken, error } = await supabase.rpc('kc_revoke_my_points', { p_reason: reasonKey, p_detail: detail || null })
    if (error) { console.warn('Points not taken back:', error.message); return }
    if (taken > 0) {
      setStudent(prev => prev ? { ...prev, individual_points: (prev.individual_points || 0) - taken } : prev)
      setMonthHousePoints(n => Math.max(0, (n || 0) - taken))
      setPtsTick(t => t + 1)
    }
  }

  async function awardHousePoints(reasonKey, detail) {
    const amount = athleteHousePoints[reasonKey]
    if (!student || !amount) return
    // Preferred: the database awards it (own record only, points from Settings, once per day,
    // log + totals together). Falls back to the old path only if that function isn't installed yet.
    {
      const fnMissing = e => e && (e.code === 'PGRST202' || /could not find the function/i.test(e.message || ''))
      const { data: awarded, error } = await supabase.rpc('kc_award_my_points', { p_reason: reasonKey, p_detail: detail || null })
      if (!error) {
        if (awarded > 0) {
          setStudent(prev => prev ? { ...prev, individual_points: (prev.individual_points || 0) + awarded } : prev)
          setPtsTick(t => t + 1)
          celebrateHousePoint(awarded)
        }
        return
      }
      if (!fnMissing(error)) { console.warn('Award not saved:', error.message); return }
    }
    const reasonLabels = {
      f2f_question: 'F2F question logged',
      checkin: 'Self check-in (app)',
      checkout: 'Self check-out (app)',
      weigh_in: 'Weigh in',
      weigh_out: 'Weigh out',
      pdp_action: 'PDP action done',
      pdp_focus: 'PDP focus action done',
      full_checkin: 'Full check-in',
      f2f_focus: 'F2F question logged',
      pdp_day: 'PDP done for today',
      pdp_complete: 'PDP item moved to Maintain',
      pdp_calendar: 'PDP added to calendar',
      target_week: 'Weekly target hit',
      sweep_task: 'Sweep the sheds task done',
    }
    // a Sweep the sheds task only ever scores once
    if (reasonKey === 'sweep_task') {
      const { data: done } = await supabase.from('points_log').select('id').eq('student_id', student.id).eq('point_type', `${reasonLabels.sweep_task}: ${detail}`).limit(1)
      if (done?.length) return
    }
    const { data: s } = await supabase.from('students').select('members(houses(name))').eq('id', student.id).single()
    await supabase.rpc('adjust_student_points', { p_student_id: student.id, p_house_delta: amount, p_individual_delta: amount })
    await supabase.from('points_log').insert({
      student_id: student.id, point_type: (reasonLabels[reasonKey] || reasonKey) + (detail ? `: ${detail}` : ''),
      points_awarded: amount, point_scope: 'both', awarded_at: new Date().toISOString(),
    })
    const houseName = s?.members?.houses?.name
    if (houseName) await supabase.rpc('adjust_house_points', { p_house_name: houseName, p_delta: amount })
    setStudent(prev => prev ? { ...prev, house_points: (prev.house_points || 0) + amount, individual_points: (prev.individual_points || 0) + amount } : prev)
    celebrateHousePoint(amount)
  }

  // "+1 house point earned" pop-up that flies into the monthly house-points
  // chip in the header, then bumps that number. Falls back to a simple fade
  // if the header chip isn't on screen.
  function celebrateHousePoint(amount) {
    try {
      const el = document.createElement('div')
      el.className = 'neon-point-pop'
      el.textContent = `+${amount} house point${amount === 1 ? '' : 's'} earned`
      document.body.appendChild(el)
      const target = document.querySelector('.neon-chip-left')
      const bump = () => {
        setMonthHousePoints(n => (n || 0) + amount)
        if (target) { target.classList.remove('neon-chip-bump'); void target.offsetWidth; target.classList.add('neon-chip-bump') }
      }
      const pop = el.animate(
        [{ opacity: 0, transform: 'translate(-50%, -50%) scale(0.6)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1.08)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }],
        { duration: 320, easing: 'ease-out', fill: 'forwards' })
      pop.onfinish = () => setTimeout(() => {
        const r = target?.getBoundingClientRect()
        const from = el.getBoundingClientRect()
        const dx = r ? (r.left + r.width / 2) - (from.left + from.width / 2) : 0
        const dy = r ? (r.top + r.height / 2) - (from.top + from.height / 2) : -40
        const fly = el.animate(
          [{ opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }, { opacity: r ? 0.9 : 0, transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.35)` }],
          { duration: r ? 650 : 400, easing: 'cubic-bezier(0.5, 0, 0.75, 0.2)', fill: 'forwards' })
        fly.onfinish = () => { el.remove(); bump() }
      }, 800)
    } catch { setMonthHousePoints(n => (n || 0) + amount) }
  }

  // Hold-to-quick-log: marks a card as "done today" without requiring
  // specific values yet -- appends a lightweight marker entry that
  // can be expanded with real detail later. Reuses the same
  // upsert-today's-session pattern as saveWellbeingField below.
  async function quickLogArrayField(field, currentEntries, setter) {
    if (!student) return
    const todaysDate = new Date().toISOString().split('T')[0]
    const newEntries = [...currentEntries, { quickLogged: true, sets: [] }]
    setter(newEntries)

    const existing = sessions.find(s => s.session_date === todaysDate)
    let error
    if (existing) {
      ;({ error } = await supabase.from('fit2fight_sessions').update({ [field]: newEntries }).eq('id', existing.id))
      if (!error) setSessions(prev => prev.map(s => s.id === existing.id ? { ...s, [field]: newEntries } : s))
    } else {
      const { data, error: insertErr } = await supabase.from('fit2fight_sessions')
        .insert({ student_id: student.id, session_date: todaysDate, [field]: newEntries })
        .select().single()
      error = insertErr
      if (!error && data) setSessions(prev => [data, ...prev])
    }
    if (error) alert('Error saving: ' + error.message)
    else { flashSaved(`✓ ${field.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())} logged`); offerUndo('Quick log', () => savePhysicalField(field, currentEntries, setter)) }
  }

  function handleNoteMediaSelect(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const type = file.type.startsWith('video/') ? 'video' : 'photo'
    setPendingNoteMedia({ file, previewUrl: URL.createObjectURL(file), type })
  }

  function clearPendingNoteMedia() {
    if (pendingNoteMedia?.previewUrl) URL.revokeObjectURL(pendingNoteMedia.previewUrl)
    setPendingNoteMedia(null)
  }

  async function addNote() {
    if ((!newNoteText.trim() && !pendingNoteMedia) || !student) return
    setSavingNote(true)

    let mediaStoragePath = null
    let mediaType = null
    if (pendingNoteMedia) {
      setUploadingNoteMedia(true)
      try {
        const { data: sessionData } = await supabase.auth.getSession()
        const accessToken = sessionData?.session?.access_token
        const urlRes = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/athlete-note-media-url`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ mode: 'upload', file_name: pendingNoteMedia.file.name }),
        })
        const urlData = await urlRes.json()
        if (urlData.error) throw new Error(urlData.error)
        await fetch(urlData.upload_url, { method: 'PUT', body: pendingNoteMedia.file })
        mediaStoragePath = urlData.storage_path
        mediaType = pendingNoteMedia.type
      } catch (err) {
        if (!newNoteText.trim()) {
          // Photo-only note (e.g. scanned written notes) -- nothing to save without the photo
          alert('Could not upload the photo: ' + err.message + ' — please try again.')
          setUploadingNoteMedia(false); setSavingNote(false); return
        }
        alert('Could not attach photo/video: ' + err.message + ' — saving the note without it.')
      }
      setUploadingNoteMedia(false)
    }

    const { data, error } = await supabase.from('athlete_notes_log')
      .insert({ student_id: student.id, note_text: newNoteText.trim() || (mediaType === 'video' ? '🎬 Video note' : '📷 Scanned note'), logged_at: new Date().toISOString(), author_role: 'athlete', visible_to_athlete: true, media_storage_path: mediaStoragePath, media_type: mediaType , ...(noteSession ? { session_date: noteSession.date, class_id: noteSession.classId || null, session_label: noteSession.label } : {}), ...(noteMedia.length ? { media_links: noteMedia } : {}) })
      .select().single()
    if (error) { alert('Error saving note: ' + error.message); setSavingNote(false); return }
    flashSaved('📝 Note added')
    setMyNotesLog(prev => [data, ...prev])
    setNewNoteText('')
    setNoteSession(null)
    setNoteMedia([])
    clearPendingNoteMedia()
    setSavingNote(false)
  }

  // 📎 Sessions a note can be attached to: the athlete's timetabled classes (and any other check-ins) over the last 3 weeks
  function recentSessionsForNotes(days = 21) {
    const out = [], seen = new Set()
    const d0 = new Date()
    for (let k = 0; k <= days; k++) {
      const d = new Date(d0); d.setDate(d0.getDate() - k)
      const ds = d.toISOString().split('T')[0], jsDay = d.getDay()
      ;(assignedClasses || []).filter(a => a.classes && assignmentActiveOn(a, ds) && (DAY_TO_JS_DAYS[a.classes.day_of_week] || []).includes(jsDay)).forEach(a => {
        const key = ds + '|' + a.classes.id; if (seen.has(key)) return; seen.add(key)
        const att = (attendanceData || []).find(x => x.session_date === ds && x.class_id === a.classes.id)
        out.push({ date: ds, classId: a.classes.id, label: a.classes.name, time: a.classes.start_time?.slice(0, 5) || '', attended: att?.attendance_type === 'attended' || att?.attendance_type === 'full_kit' })
      })
      ;(attendanceData || []).filter(x => x.session_date === ds && (x.attendance_type === 'attended' || x.attendance_type === 'full_kit')).forEach(x => {
        const key = ds + '|' + (x.class_id || 'checkin'); if (seen.has(key)) return; seen.add(key)
        const cls = (assignedClasses || []).find(a => a.classes?.id === x.class_id)?.classes
        out.push({ date: ds, classId: x.class_id || null, label: cls?.name || 'Training session', time: cls?.start_time?.slice(0, 5) || '', attended: true })
      })
    }
    return out
  }
  const fmtSessDay = ds => new Date(ds + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  const notesForSession = (ds, classId) => (myNotesLog || []).filter(n => n.session_date === ds && (!classId || !n.class_id || n.class_id === classId))

  async function openNoteMedia(storagePath) {
    setOpenNoteMediaUrl(null)
    if (!storagePath) return
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData?.session?.access_token
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/athlete-note-media-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ mode: 'read', storage_path: storagePath }),
    })
    const data = await res.json()
    if (!data.error) setOpenNoteMediaUrl(data.url)
  }

  async function deleteNote(noteId) {
    const note = myNotesLog.find(n => n.id === noteId)
    if (!note) return
    setMyNotesLog(prev => prev.filter(n => n.id !== noteId))
    clearTimeout(pendingNoteDeleteRef.current?.timer)
    const timer = setTimeout(async () => {
      const { error } = await supabase.from('athlete_notes_log').delete().eq('id', noteId)
      if (error) {
        alert('Error deleting note: ' + error.message)
        setMyNotesLog(prev => [note, ...prev].sort((a, b) => new Date(b.logged_at) - new Date(a.logged_at)))
      }
      setPendingNoteDelete(null)
      pendingNoteDeleteRef.current = null
    }, 5000)
    pendingNoteDeleteRef.current = { note, timer }
    setPendingNoteDelete(note)
  }

  function undoDeleteNote() {
    if (!pendingNoteDeleteRef.current) return
    clearTimeout(pendingNoteDeleteRef.current.timer)
    setMyNotesLog(prev => [pendingNoteDeleteRef.current.note, ...prev].sort((a, b) => new Date(b.logged_at) - new Date(a.logged_at)))
    pendingNoteDeleteRef.current = null
    setPendingNoteDelete(null)
  }

  async function updateNote(noteId, text) {
    if (!text.trim()) return
    setSavingNote(true)
    const { error } = await supabase.from('athlete_notes_log').update({ note_text: text.trim() }).eq('id', noteId)
    setSavingNote(false)
    if (error) { alert('Error saving note: ' + error.message); return }
    setMyNotesLog(prev => prev.map(n => n.id === noteId ? { ...n, note_text: text.trim() } : n))
    setOpenNoteId(null); setOpenNoteMediaUrl(null)
  }

  // Simple keyword-matching (not true AI) to spot notes that read like
  // they belong in a specific F2F category, so they can be sent there
  // with one tap instead of the athlete retyping the same thing twice.
  // Deliberately conservative -- only flags a note when there's a clear
  // signal, rather than guessing on ambiguous text.
  //
  // action types:
  //   'wellbeing-notes' -- has a free-text notes field (nutrition/
  //                        creative/productivity), so the note's text
  //                        is appended straight in
  //   'wellbeing-open'  -- no notes field (sleep/hydration), so this
  //                        just opens that question for the athlete to
  //                        fill in themselves
  //   'mentality-open'  -- opens the matching Mentality question
  //   'physical-open'   -- opens the matching Physical panel
  //   'interval-run'    -- opens Running > Interval specifically
  const NOTE_CATEGORY_MATCHERS = [
    { key: 'nutrition', label: 'Nutrition', action: 'wellbeing-notes', field: 'nutrition', keywords: [
      'egg', 'toast', 'chicken', 'rice', 'pasta', 'protein', 'shake', 'smoothie', 'oats', 'porridge',
      'breakfast', 'lunch', 'dinner', 'snack', 'meal', 'salad', 'fish', 'yoghurt', 'yogurt', 'calories',
      'ate ', 'eating', 'food', 'fruit', 'veg', 'vegetables', 'carbs',
    ]},
    { key: 'interval', label: 'Interval Run', action: 'interval-run', keywords: [
      'interval', 'sprint', 'seconds on', 'sec on', 'on/off', 'on off', 'rest interval',
    ]},
    { key: 'sleep', label: 'Sleep', action: 'wellbeing-open', field: 'sleep', keywords: [
      'slept', 'hours sleep', 'hrs sleep', 'went to bed', 'bad night', 'good night sleep', 'insomnia', 'woke up', 'nap',
    ]},
    { key: 'hydration', label: 'Hydration', action: 'wellbeing-open', field: 'hydration', keywords: [
      'litres of water', 'liters of water', 'glasses of water', 'dehydrated', 'drank water', 'water intake',
    ]},
    { key: 'creative', label: 'Creative time', action: 'wellbeing-notes', field: 'creative', keywords: [
      'drew', 'painted', 'played guitar', 'played piano', 'wrote a song', 'creative time', 'sketched', 'played music',
    ]},
    { key: 'productivity', label: 'Productivity', action: 'wellbeing-notes', field: 'productivity', keywords: [
      'productive day', 'got loads done', 'ticked off my list', 'to-do list', 'todo list', 'got a lot done',
    ]},
    { key: 'meditation', label: 'Meditation', action: 'mentality-open', questionKey: 'meditation', keywords: [
      'meditated', 'meditation', 'breathing exercise', 'mindfulness',
    ]},
    { key: 'reading', label: 'Reading', action: 'mentality-open', questionKey: 'reading', keywords: [
      'read a book', 'reading a book', 'pages of', 'finished a chapter',
    ]},
    { key: 'chess', label: 'Chess', action: 'mentality-open', questionKey: 'chess', keywords: [
      'played chess', 'chess game', 'chess match',
    ]},
    { key: 'gaming', label: 'Gaming', action: 'mentality-open', questionKey: 'gaming', keywords: [
      'played fifa', 'on the xbox', 'on the playstation', 'video game', 'gaming session',
    ]},
    { key: 'coldWater', label: 'Cold water', action: 'mentality-open', questionKey: 'coldWater', keywords: [
      'cold shower', 'ice bath', 'cold plunge', 'cold water therapy',
    ]},
    { key: 'gratitude', label: 'Gratitude', action: 'mentality-open', questionKey: 'gratitude', keywords: [
      'grateful for', 'feeling grateful', 'thankful for',
    ]},
    { key: 'stretch', label: 'Stretch flows', action: 'physical-open', panel: 'stretch', keywords: [
      'stretching session', 'did some stretches', 'stretch flow', 'flexibility session',
    ]},
  ]
  function detectNoteCategory(text) {
    const lower = (text || '').toLowerCase()
    return NOTE_CATEGORY_MATCHERS.find(m => m.keywords.some(w => lower.includes(w))) || null
  }
  // Single handler covering every action type above -- keeps the send
  // logic in one place rather than a separate function per category.
  async function sendNoteToCategory(matcher, noteText) {
    if (matcher.action === 'wellbeing-notes') {
      const existing = todaysWellbeing[matcher.field]?.notes || ''
      const combined = existing ? `${existing}\n${noteText}` : noteText
      await saveWellbeingField(matcher.field, cur => ({ ...cur, notes: combined }))
      setTab('home')
      setShowWellbeingSection(true)
      setExpandedHomeWb(matcher.field)
      setTimeout(() => wellbeingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } else if (matcher.action === 'wellbeing-open') {
      setTab('home')
      setShowWellbeingSection(true)
      setExpandedHomeWb(matcher.field)
      setTimeout(() => wellbeingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } else if (matcher.action === 'mentality-open') {
      setTab('home')
      setShowMentalitySection(true)
      setExpandedHomeMentality(matcher.questionKey)
      setTimeout(() => mentalitySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } else if (matcher.action === 'physical-open') {
      setTab('home')
      setShowPhysicalSection(true)
      setActivePhysicalCategory(matcher.panel)
      setExpandedHomeRun(null); setExpandedHomeWatt(null); setExpandedHomeBodyweight(null); setExpandedHomeStretch(null)
      if (matcher.panel === 'stretch') setExpandedHomeStretch(true)
      setTimeout(() => physicalSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } else if (matcher.action === 'interval-run') {
      setTab('home')
      setShowPhysicalSection(true)
      setActivePhysicalCategory('running')
      setExpandedHomeRun('Interval')
      setExpandedHomeWatt(null); setExpandedHomeBodyweight(null); setExpandedHomeStretch(null)
      setTimeout(() => physicalSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    }
  }

  async function quickLogStretch() {
    if (!student) return
    const todaysDate = new Date().toISOString().split('T')[0]
    const newStretches = [...todaysStretches.filter(Boolean), 'Quick logged']
    setTodaysStretches(newStretches)

    const existing = sessions.find(s => s.session_date === todaysDate)
    let error
    if (existing) {
      ;({ error } = await supabase.from('fit2fight_sessions').update({ stretch_flows: newStretches }).eq('id', existing.id))
      if (!error) setSessions(prev => prev.map(s => s.id === existing.id ? { ...s, stretch_flows: newStretches } : s))
    } else {
      const { data, error: insertErr } = await supabase.from('fit2fight_sessions')
        .insert({ student_id: student.id, session_date: todaysDate, stretch_flows: newStretches })
        .select().single()
      error = insertErr
      if (!error && data) setSessions(prev => [data, ...prev])
    }
    if (error) alert('Error saving: ' + error.message)
    else flashSaved('🧘 Stretch added')
  }

  // Save a single wellbeing question's data directly from the Home page,
  // without needing to open the full Fit2Fight log form. Updates today's
  // session if one already exists, otherwise creates one.
  // A new day while the app was left open: reload so 'today' is really today. Without this, yesterday's answers
  // were still in memory and got copied into today's entry the first time anything saved (e.g. the sleep fill).
  useEffect(() => {
    const day0 = new Date().toISOString().split('T')[0]
    const check = () => { if (new Date().toISOString().split('T')[0] !== day0) window.location.reload() }
    const t = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check); window.addEventListener('focus', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check) }
  }, [])
  async function saveWellbeingField(field, updater, confirmMsg) {
    if (!student) return
    setSavingWellbeing(true)
    const todaysDate = new Date().toISOString().split('T')[0]
    const current = todaysWellbeing[field] || {}
    let updatedField = updater(current)
    // a quick log keeps its 'quickLogged' mark (no points); any real entry afterwards clears it
    if (updatedField && typeof updatedField === 'object') { const { __q, ...rest } = updatedField; updatedField = __q ? rest : (rest.quickLogged ? (({ quickLogged, ...r }) => r)(rest) : rest) }
    if (undoWeight(updatedField) < undoWeight(current)) { const prev = current; offerUndo(WELLBEING_QUESTIONS.find(q => q.key === field)?.label || field, () => saveWellbeingField(field, () => prev)) }
    const newWellbeing = { ...todaysWellbeing, [field]: updatedField }
    const q = WELLBEING_QUESTIONS.find(q => q.key === field)
    setTodaysWellbeing(newWellbeing) // optimistic local update

    const existing = sessions.find(s => s.session_date === todaysDate)
    let error
    if (existing) {
      ;({ error } = await supabase.from('fit2fight_sessions').update({ wellbeing: newWellbeing }).eq('id', existing.id))
      if (!error) setSessions(prev => prev.map(s => s.id === existing.id ? { ...s, wellbeing: newWellbeing } : s))
    } else {
      const { data, error: insertErr } = await supabase.from('fit2fight_sessions')
        .insert({ student_id: student.id, session_date: todaysDate, wellbeing: newWellbeing })
        .select().single()
      error = insertErr
      if (!error && data) setSessions(prev => [data, ...prev])
    }
    if (error) alert('Error saving: ' + error.message)
    else {
      // points only once the entry is safely saved
      if (q) checkF2fQuestionPoints({ wellbeing: { [field]: current } }, { wellbeing: { [field]: updatedField } }, [{ sectionKey: 'wellbeing', questionLabel: q.label }])
      flashSaved(confirmMsg || describeWellbeingChange(field, current, updatedField))
    }
    setSavingWellbeing(false)
  }

  // Resets a single Wellbeing question back to its empty state -- the
  // "unselect" option for a card that's already been logged
  function clearWellbeingQuestion(key) {
    const defaults = {
      sleep: { hours: '', efficiency: '' },
      nutrition: { targetPreset: '', quality: '', coffee: 0 },
      hydration: { total: 0 },
      outdoors: { totalMinutes: 0 },
      talk: { count: 0 },
      screenFree: { hours: '', custom: '' },
      journal: { count: 0, notes: '', privateJournal: false },
      creative: { count: 0, notes: '' },
      productivity: { count: 0, notes: '' },
    }
    if (defaults[key]) saveWellbeingField(key, () => defaults[key])
  }

  // Same pattern as saveWellbeingField/clearWellbeingQuestion above, but
  // for the granular Mentality question breakdown (stored in the
  // separate mentality_log column so it doesn't clash with the simple
  // multi-select 'mentality' field used by the log form).
  async function saveAlterEgoWorkbook(updates) {
    if (!student) return
    setSavingAlterEgo(true)
    const next = { ...alterEgoWorkbook, ...updates }
    setAlterEgoWorkbook(next)
    const { error } = await supabase.from('athlete_profiles')
      .upsert({ student_id: student.id, alter_ego_workbook: next }, { onConflict: 'student_id' })
    if (error) alert('Error saving: ' + error.message)
    else flashSaved()
    setApData(p => ({ ...(p || {}), alter_ego_workbook: next }))
    setSavingAlterEgo(false)
  }

  async function addAlterEgoReflection() {
    if (!student) return
    setSavingAlterEgo(true)
    const entry = { date: new Date().toISOString(), ...newReflectionText }
    const next = { ...alterEgoWorkbook, reflections: [entry, ...(alterEgoWorkbook.reflections || [])] }
    setAlterEgoWorkbook(next)
    const { error } = await supabase.from('athlete_profiles')
      .upsert({ student_id: student.id, alter_ego_workbook: next }, { onConflict: 'student_id' })
    if (error) alert('Error saving: ' + error.message)
    else flashSaved()
    setApData(p => ({ ...(p || {}), alter_ego_workbook: next }))
    setNewReflectionText({ helped: '', fellShort: '', adjust: '', didItShowUp: null })
    setSavingAlterEgo(false)
  }

  async function saveMentalityField(field, updater) {
    if (!student) return
    setSavingMentalityLog(true)
    const todaysDate = new Date().toISOString().split('T')[0]
    const current = todaysMentalityLog[field] || {}
    const updatedField = updater(current)
    if (undoWeight(updatedField) < undoWeight(current)) { const prev = current; offerUndo(field === 'videoAnalysis' ? 'Video Analysis' : (MENTALITY_QUESTIONS.find(q => q.key === field)?.label || field), () => saveMentalityField(field, () => prev)) }
    const newLog = { ...todaysMentalityLog, [field]: updatedField }
    const q = MENTALITY_QUESTIONS.find(q => q.key === field)
    setTodaysMentalityLog(newLog)

    const existing = sessions.find(s => s.session_date === todaysDate)
    let error
    if (existing) {
      ;({ error } = await supabase.from('fit2fight_sessions').update({ mentality_log: newLog }).eq('id', existing.id))
      if (!error) setSessions(prev => prev.map(s => s.id === existing.id ? { ...s, mentality_log: newLog } : s))
    } else {
      const { data, error: insertErr } = await supabase.from('fit2fight_sessions')
        .insert({ student_id: student.id, session_date: todaysDate, mentality_log: newLog })
        .select().single()
      error = insertErr
      if (!error && data) setSessions(prev => [data, ...prev])
    }
    if (error) alert('Error saving: ' + error.message)
    else {
      // points only once the entry is safely saved
      if (q) checkF2fQuestionPoints({ mentality_log: { [field]: current } }, { mentality_log: { [field]: updatedField } }, [{ sectionKey: 'mentality', questionLabel: q.label }])
      else if (field === 'videoAnalysis') checkF2fQuestionPoints({ mentality_log: { [field]: current } }, { mentality_log: { [field]: updatedField } }, [{ sectionKey: 'tactical', questionLabel: 'Video analysis' }])   // Tactical question
      flashSaved()
    }
    setSavingMentalityLog(false)
  }

  function clearMentalityQuestion(key) {
    const defaults = {
      videoAnalysis: { entries: [] },
      meditation: { entries: [] },
      visualisation: { entries: [] },
      chess: { count: 0 },
      reading: { count: 0 },
      gaming: { count: 0 },
      eyeTracking: { count: 0 },
      coldWater: { count: 0 },
      activeRecovery: { entries: [] },
      gratitude: { count: 0, notes: '' },
    }
    if (defaults[key]) saveMentalityField(key, () => defaults[key])
  }

  // Saves a single test value directly into today's flat test map
  // (test: { [testName]: value }) -- same shape the log form and
  // results charts already use.
  // Several results in one write (e.g. punch count saves per-round AND per-minute).
  // Two separate saveTestValue calls back to back would each start from the same
  // stale copy of today's results, so the second would wipe the first.
  async function saveTestValue(testName, value) {
    return saveTestValues({ [testName]: value })
  }

  async function saveTestValues(values) {
    if (!student) return
    setSavingTest(true)
    const todaysDate = new Date().toISOString().split('T')[0]
    const newTest = { ...todaysTest, ...values }
    setTodaysTest(newTest)

    const existing = sessions.find(s => s.session_date === todaysDate)
    let error
    if (existing) {
      ;({ error } = await supabase.from('fit2fight_sessions').update({ test: newTest }).eq('id', existing.id))
      if (!error) setSessions(prev => prev.map(s => s.id === existing.id ? { ...s, test: newTest } : s))
    } else {
      const { data, error: insertErr } = await supabase.from('fit2fight_sessions')
        .insert({ student_id: student.id, session_date: todaysDate, test: newTest })
        .select().single()
      error = insertErr
      if (!error && data) setSessions(prev => [data, ...prev])
    }
    if (error) alert('Error saving: ' + error.message)
    else flashSaved()
    setSavingTest(false)
  }

  async function restoreTestObject(obj) {
    const todaysDate = new Date().toISOString().split('T')[0]
    setTodaysTest(obj)
    const existing = sessions.find(s => s.session_date === todaysDate)
    if (!existing) return
    const { error } = await supabase.from('fit2fight_sessions').update({ test: obj }).eq('id', existing.id)
    if (error) { alert('Could not undo: ' + error.message); return }
    setSessions(prev => prev.map(s => s.id === existing.id ? { ...s, test: obj } : s))
  }

  async function clearTestCategory(catKey) {
    if (!student) return
    const cat = TEST_CATEGORIES.find(c => c.key === catKey)
    if (!cat) return
    if (!window.confirm(`Clear all ${cat.label} results for today? (You can undo straight after.)`)) return
    setSavingTest(true)
    const prevTestU = { ...todaysTest }
    const newTest = { ...todaysTest }
    cat.tests.forEach(t => delete newTest[t.name])
    setTodaysTest(newTest)

    const todaysDate = new Date().toISOString().split('T')[0]
    const existing = sessions.find(s => s.session_date === todaysDate)
    if (existing) {
      const { error } = await supabase.from('fit2fight_sessions').update({ test: newTest }).eq('id', existing.id)
      if (!error) setSessions(prev => prev.map(s => s.id === existing.id ? { ...s, test: newTest } : s))
      if (error) alert('Error saving: ' + error.message)
    }
    setSavingTest(false)
    offerUndo(`${cat.label} results`, () => restoreTestObject(prevTestU))
  }

  // Generic save for Running/Watt bike/Bodyweight/Stretch flows -- these
  // are single-object fields (not flat multi-value maps like Test), so
  // saving means writing the whole updated object/array for that field.
  // Two related race conditions fixed here:
  // 1. Each save sends the FULL current value (not a partial diff), so
  //    if two taps happen in quick succession (e.g. logging two
  //    stretch flows one after another -- a completely normal thing to
  //    do), their two network requests can complete OUT OF ORDER on a
  //    slow/flaky connection. Whichever response arrives at the client
  //    LAST simply overwrites the row with whatever snapshot IT was
  //    given -- if that's the earlier, less-complete one, the later
  //    (correct, more complete) save gets silently undone. This
  //    doesn't require any mistake on the athlete's part, just two
  //    genuine actions close together.
  // 2. Whether to insert vs. update also depends on "does today's row
  //    already exist", checked via the `sessions` state closure --
  //    which may not yet reflect a row that a slightly-earlier queued
  //    save is in the middle of creating, risking a duplicate insert
  //    for the same day.
  // Fixed by serialising all saves through one queue (so they always
  // apply in the order they were started, not the order their network
  // responses happen to arrive) and tracking today's row id in a ref
  // that's updated the moment it's known, rather than re-deriving it
  // from `sessions` on every call.
  const physicalSaveQueueRef = useRef(Promise.resolve())
  const todaysSessionIdRef = useRef(null)

  // Works out which target-tracked question(s), if any, a physical-field
  // save affects -- e.g. saving 'techniques' with a new entry whose
  // style is "Jab" affects the Technique section's "Jab" question. Used
  // to award a house point only when a targeted question newly becomes
  // "logged" (not on every edit/keystroke), regardless of whether the
  // save came from the full F2F form or the diamond's quick-log.
  function questionsAffectedByPhysicalSave(dbField, newValue) {
    if (dbField === 'techniques') return [   // the style (weekly targets) AND each technique question (the monthly focus is a question, e.g. Offensive punches)
      ...[...new Set(toEntries(newValue).map(t => t.style).filter(Boolean))].map(style => ({ sectionKey: 'technique', questionLabel: style })),
      ...[...new Set(toEntries(newValue).map(t => t.category).filter(c => c && c !== 'Quick log'))].map(cat => ({ sectionKey: 'technique', questionLabel: cat })),
    ]
    if (dbField === 'tactical') return [...new Set(toEntries(newValue).map(t => t.category).filter(Boolean))].map(category => ({ sectionKey: 'tactical', questionLabel: category }))
    if (dbField === 'test') return TEST_CATEGORIES.map(cat => ({ sectionKey: 'test', questionLabel: cat.label }))
    if (dbField === 'running') {
      const labels = new Set(['Running'])
      toEntries(newValue).forEach(e => {
        const found = Object.entries(RUN_CATEGORY_TARGET_LABELS).find(([, v]) => v === e.category)
        if (found) labels.add(found[0])
      })
      return [...labels].map(l => ({ sectionKey: 'physical', questionLabel: l }))
    }
    if (dbField === 'watt_bike') return [{ sectionKey: 'physical', questionLabel: 'Watt Bike' }]
    if (dbField === 'bodyweight') return [{ sectionKey: 'physical', questionLabel: 'Bodyweight' }]
    if (dbField === 'stretch_flows') return [{ sectionKey: 'physical', questionLabel: 'Stretch flows' }]
    if (dbField === 'snc') return [{ sectionKey: 'physical', questionLabel: 'SnC' }]
    return []
  }

  // Awards a house point for any targeted question that just flipped
  // from "not logged" to "logged" as a result of this save -- fires
  // identically whether the save came from the full F2F form or the
  // diamond's quick-log, since both funnel through these same three
  // save functions.
  // Physical (Nov 2026): every question is always on, but points only up to its target -- e.g. Running
  // '2 per week': runs 1 and 2 that week earn the question points, a 3rd is saved without points.
  // No target set = no points. The coach-wide target is used unless the athlete has their own.
  function physicalWithinTarget(questionLabel) {
    const byPeriod = getQuestionProgressByPeriod('physical', questionLabel)
    const set = Object.values(byPeriod).filter(p => p.target > 0)
    return set.length > 0 && set.every(p => p.done < p.target)   // done = before this log
  }
  // Points per day (Nov 2026): Technical / Mentality / Tactical up to 3 a day, Physical up to 2 a day, Foundation once per question
  const DAILY_CAP = { technique: 3, mentality: 3, tactical: 3, physical: 2, wellbeing: 1 }
  const nth = (label, k) => k <= 1 ? label : `${label} #${k}`
  function awardCounted(reason, label, oldN, newN, cap) {
    for (let k = 1; k <= Math.min(newN, cap); k++) awardHousePoints(reason, nth(label, k))          // server ignores ones already given today
    for (let k = Math.min(oldN, cap); k > Math.min(newN, cap); k--) revokeF2fQuestionPoint(nth(label, k))   // entries removed
  }
  function subCount(sec, label, sub, s) {
    if (!s || !sub) return 0
    const eq = v => String(v || '').trim().toLowerCase() === String(sub).trim().toLowerCase()
    if (/^video analysis$/i.test(label)) return (s.mentality_log?.videoAnalysis?.entries || []).filter(e => eq(e.type) || eq(e.item)).length
    if (sec === 'technique') return (s.techniques || []).filter(t => sameQ(t.category, label) && eq(t.technique)).length
    if (sec === 'tactical') return (s.tactical || []).filter(t => sameQ(t.category, label) && eq(t.item)).length
    if (sec === 'mentality') { const q = MENTALITY_QUESTIONS.find(q => sameQ(q.label, label)); return ((q ? s.mentality_log?.[q.key] : null)?.entries || []).filter(e => eq(e.category) || eq(e.type) || eq(e.item) || inMentalCat(q.key, sub, e)).length }
    return 0
  }
  // Points come from real entries only: a quick log (✓ DONE / quick-log tap) still marks the question done,
  // but scores nothing until it has real data (a note added to it counts as real)
  function realOnly(sl) {
    if (!sl) return sl
    const isReal = e => !e?.quickLogged || !!String(e?.note || '').trim()
    const out = { ...sl }
    if (Array.isArray(sl.techniques)) out.techniques = sl.techniques.filter(isReal)
    if (Array.isArray(sl.tactical)) out.tactical = sl.tactical.filter(isReal)
    if (sl.mentality_log) {
      out.mentality_log = {}
      for (const [k, v] of Object.entries(sl.mentality_log)) {
        if (!v || typeof v !== 'object') { out.mentality_log[k] = v; continue }
        const n = { ...v }
        if (Array.isArray(v.entries)) n.entries = v.entries.filter(isReal)
        if (v.count != null) n.count = Math.max(0, (Number(v.count) || 0) - (Number(v.quick) || 0))
        out.mentality_log[k] = n
      }
    }
    if (sl.wellbeing) {
      out.wellbeing = {}
      for (const [k, v] of Object.entries(sl.wellbeing)) if (!(v && typeof v === 'object' && v.quickLogged)) out.wellbeing[k] = v
    }
    return out
  }
  function checkF2fQuestionPoints(oldSessionLike, newSessionLike, affected) {
    oldSessionLike = realOnly(oldSessionLike); newSessionLike = realOnly(newSessionLike)
    affected.forEach(({ sectionKey, questionLabel }) => {
      if (sectionKey === 'physical') {
        const wasLogged = questionLogged(sectionKey, questionLabel, oldSessionLike)
        const isLoggedNow = questionLogged(sectionKey, questionLabel, newSessionLike)
        const oN = wasLogged ? Math.max(1, questionLoggedCount(sectionKey, questionLabel, oldSessionLike)) : 0
        const nN = isLoggedNow ? Math.max(1, questionLoggedCount(sectionKey, questionLabel, newSessionLike)) : 0
        if (nN > oN) {   // a new log: points up to 2 a day, each one inside the weekly target
          if (!physicalWithinTarget(questionLabel) || nN > DAILY_CAP.physical) return
          awardHousePoints('f2f_question', nth(questionLabel, nN))
          const focus = myFocus.physical
          if (focus && sameQ(focus, questionLabel)) awardHousePoints('f2f_focus', nth(questionLabel, nN))   // monthly focus = bonus on top
        } else if (nN < oN) for (let k = Math.min(oN, DAILY_CAP.physical); k > nN; k--) revokeF2fQuestionPoint(nth(questionLabel, k))
        return
      }
      if (sectionKey === 'wellbeing') {   // Foundation: always on -- 1 point per question per day (several entries in a day still 1)
        const wasLogged = questionLogged(sectionKey, questionLabel, oldSessionLike)
        const isLoggedNow = questionLogged(sectionKey, questionLabel, newSessionLike)
        if (!wasLogged && isLoggedNow) awardHousePoints('f2f_question', questionLabel)
        else if (wasLogged && !isLoggedNow) revokeF2fQuestionPoint(questionLabel)
        return
      }
      const subF = myFocus[`${sectionKey}__sub`]
      if (subF && myFocus[sectionKey]) {
        if (!sameQ(myFocus[sectionKey], questionLabel)) return   // other questions: no points while a sub-option is the focus
        awardCounted('f2f_focus', questionLabel, subCount(sectionKey, questionLabel, subF, oldSessionLike), subCount(sectionKey, questionLabel, subF, newSessionLike), DAILY_CAP[sectionKey] || 3)
        return
      }
      const isTargeted = sectionTargets.some(t => t.section_key === sectionKey && t.question_label === questionLabel)
      const focus = myFocus[sectionKey]
      const isFocusQ = !!focus && sameQ(focus, questionLabel)
      if (!isTargeted && !isFocusQ) return
      const wasLogged = questionLogged(sectionKey, questionLabel, oldSessionLike)
      const isLoggedNow = questionLogged(sectionKey, questionLabel, newSessionLike)
      // No question points in a section until this month's 🎯 focus is chosen. Then: the focus question
      // scores f2f_focus (3), 'always on' questions score as normal, everything else logs without points.
      if (!focus) return
      const oN = wasLogged ? Math.max(1, questionLoggedCount(sectionKey, questionLabel, oldSessionLike)) : 0
      const nN = isLoggedNow ? Math.max(1, questionLoggedCount(sectionKey, questionLabel, newSessionLike)) : 0
      if (isFocusQ) awardCounted('f2f_focus', questionLabel, oN, nN, DAILY_CAP[sectionKey] || 3)
      else if (!isGreyedQ(sectionKey, questionLabel)) awardCounted('f2f_question', questionLabel, oN, nN, DAILY_CAP[sectionKey] || 3)
    })
  }

  async function savePhysicalField(dbField, newValue, localSetter, confirmMsg) {
    { const todayU = new Date().toISOString().split('T')[0]; const prevU = (sessions.find(x => x.session_date === todayU) || {})[dbField]
      if (undoWeight(newValue) < undoWeight(prevU)) offerUndo(UNDO_FIELD_LABELS[dbField] || dbField, () => savePhysicalField(dbField, prevU, localSetter)) }
    if (!student) return
    const todaysDateForCheck = new Date().toISOString().split('T')[0]
    const existingForCheck = sessions.find(s => s.session_date === todaysDateForCheck)
    const oldValue = existingForCheck?.[dbField]
    localSetter(newValue) // optimistic local update, applies immediately regardless of queue position
    setSavingPhysical(true)
    const runSave = async () => {
      const todaysDate = new Date().toISOString().split('T')[0]
      if (todaysSessionIdRef.current == null) {
        const existing = sessions.find(s => s.session_date === todaysDate)
        if (existing) todaysSessionIdRef.current = existing.id
      }
      let error
      if (todaysSessionIdRef.current != null) {
        ;({ error } = await supabase.from('fit2fight_sessions').update({ [dbField]: newValue }).eq('id', todaysSessionIdRef.current))
        if (!error) setSessions(prev => prev.map(s => s.id === todaysSessionIdRef.current ? { ...s, [dbField]: newValue } : s))
      } else {
        const { data, error: insertErr } = await supabase.from('fit2fight_sessions')
          .insert({ student_id: student.id, session_date: todaysDate, [dbField]: newValue })
          .select().single()
        error = insertErr
        if (!error && data) { todaysSessionIdRef.current = data.id; setSessions(prev => [data, ...prev]) }
      }
      if (error) { alert('Error saving: ' + error.message); return }
      // points only once the entry is safely saved
      checkF2fQuestionPoints({ [dbField]: oldValue }, { [dbField]: newValue }, questionsAffectedByPhysicalSave(dbField, newValue))
      flashSaved(confirmMsg)
    }
    physicalSaveQueueRef.current = physicalSaveQueueRef.current.then(runSave, runSave)
    await physicalSaveQueueRef.current
    setSavingPhysical(false)
  }

  // Quick-log: a fast, one-tap way to log a result for a specific
  // targeted question, launched from the diamond graph's F2F drilldown,
  // as an alternative to opening the full F2F log form. Reuses the
  // exact same save functions/DB fields the full form uses, so
  // whatever's logged here shows up identically in session history and
  // counts toward the same targets. Most question types get a sensible
  // one-tap default (matching the simplest "did you do this" case);
  // Test questions need a real number so those get a tiny inline input
  // instead (see the Test-specific UI, not this function).
  async function quickLogTargetQuestion(sectionKey, questionLabel) {
    if (!student) return
    setF2fQuickLogSaving(true)
    try {
      if (sectionKey === 'technique') {
        { const prevQ = todaysTechniques; await savePhysicalField('techniques', [...todaysTechniques, { style: questionLabel, category: 'Quick log', technique: 'Quick log', note: '', quickLogged: true }], setTodaysTechniques); offerUndo('Quick log', () => savePhysicalField('techniques', prevQ, setTodaysTechniques)) }
      } else if (sectionKey === 'tactical') {
        { const prevQ = todaysTactical; await savePhysicalField('tactical', [...todaysTactical, { category: questionLabel, item: 'Quick log', note: '', quickLogged: true, at: new Date().toISOString() }], setTodaysTactical); offerUndo('Quick log', () => savePhysicalField('tactical', prevQ, setTodaysTactical)) }
      } else if (sectionKey === 'physical' && !/stretch/i.test(questionLabel)) {
        flashSaved(`Open ${questionLabel} and enter your result to log it`)
        return
      } else if (sectionKey === 'physical') {
        if (RUN_CATEGORY_TARGET_LABELS[questionLabel]) {
          { const prevQ = todaysRunning; await savePhysicalField('running', [...todaysRunning, { category: RUN_CATEGORY_TARGET_LABELS[questionLabel], sets: [], quickLogged: true }], setTodaysRunning); offerUndo('Quick log', () => savePhysicalField('running', prevQ, setTodaysRunning)) }
        } else {
          const field = PHYSICAL_FIELD_TARGET_LABELS[questionLabel]
          if (field === 'running') { const prevQ = todaysRunning; await savePhysicalField('running', [...todaysRunning, { sets: [], quickLogged: true }], setTodaysRunning); offerUndo('Quick log', () => savePhysicalField('running', prevQ, setTodaysRunning)) }
          else if (field === 'watt_bike') { const prevQ = todaysWattBike; await savePhysicalField('watt_bike', [...todaysWattBike, { sets: [], quickLogged: true }], setTodaysWattBike); offerUndo('Quick log', () => savePhysicalField('watt_bike', prevQ, setTodaysWattBike)) }
          else if (field === 'bodyweight') { const prevQ = todaysBodyweight; await savePhysicalField('bodyweight', [...todaysBodyweight, { sets: [], quickLogged: true }], setTodaysBodyweight); offerUndo('Quick log', () => savePhysicalField('bodyweight', prevQ, setTodaysBodyweight)) }
          else if (field === 'stretch_flows') {
            const next = [...todaysStretches]
            const emptyIdx = next.findIndex(v => !v)
            const label = (stretchOptionsList && stretchOptionsList[0]) || 'Other'
            if (emptyIdx !== -1) next[emptyIdx] = label; else next[0] = label
            await savePhysicalField('stretch_flows', next, setTodaysStretches)
          } else if (field === 'snc') {
            { const prevQ = todaysSnc; await savePhysicalField('snc', [...todaysSnc, { routine: SNC_ROUTINE_PRESETS[0], description: '', sets: [], quickLogged: true }], setTodaysSnc); offerUndo('Quick log', () => savePhysicalField('snc', prevQ, setTodaysSnc)) }
          }
        }
      } else if (sectionKey === 'wellbeing') {
        const q = WELLBEING_QUESTIONS.find(q => q.label === questionLabel)
        const defaults = {
          sleep: w => ({ ...w, hours: w.hours || 8 }),
          nutrition: w => ({ ...w, quality: w.quality || 'Good' }),
          hydration: w => ({ ...w, total: (w.total || 0) + HYDRATION_ADD_OPTIONS[0] }),
          outdoors: w => ({ ...w, totalMinutes: (w.totalMinutes || 0) + OUTDOORS_ADD_OPTIONS[0] }),
          talk: w => ({ ...w, count: (w.count || 0) + 1 }),
          screenFree: w => ({ ...w, hours: w.hours || SCREEN_FREE_OPTIONS[0] }),
          journal: w => ({ ...w, count: (w.count || 0) + 1 }),
          creative: w => ({ ...w, count: (w.count || 0) + 1 }),
          productivity: w => ({ ...w, count: (w.count || 0) + 1 }),
        }
        if (q && defaults[q.key]) await saveWellbeingField(q.key, w => ({ ...defaults[q.key](w), quickLogged: true, __q: 1 }))
      } else if (sectionKey === 'mentality' && /^video analysis$/i.test(questionLabel)) {
        await saveMentalityField('videoAnalysis', m => ({ ...m, entries: [...(m?.entries || []), { quickLogged: true }] }))
      } else if (sectionKey === 'mentality') {
        const q = MENTALITY_QUESTIONS.find(q => q.label === questionLabel)
        const defaults = {
          meditation: m => ({ ...m, entries: [...(m.entries || []), { category: 'general', type: MEDITATION_TYPE_OPTIONS[0], quickLogged: true }] }),
          visualisation: m => ({ ...m, entries: [...(m.entries || []), { type: VISUALISATION_OPTIONS[0], quickLogged: true }] }),
          chess: m => ({ ...m, count: (m.count || 0) + 1, quick: (m.quick || 0) + 1 }),
          reading: m => ({ ...m, count: (m.count || 0) + 1, quick: (m.quick || 0) + 1 }),
          gaming: m => ({ ...m, count: (m.count || 0) + 1, quick: (m.quick || 0) + 1 }),
          eyeTracking: m => ({ ...m, count: (m.count || 0) + 1, quick: (m.quick || 0) + 1 }),
          coldWater: m => ({ ...m, count: (m.count || 0) + 1, quick: (m.quick || 0) + 1 }),
          activeRecovery: m => ({ ...m, entries: [...(m.entries || []), { quickLogged: true }] }),
          gratitude: m => ({ ...m, count: (m.count || 0) + 1, quick: (m.quick || 0) + 1 }),
          coachability: m => ({ ...m, quickLogged: true }),
        }
        if (q && defaults[q.key]) await saveMentalityField(q.key, defaults[q.key])
      }
    } finally {
      setF2fQuickLogSaving(false)
      setF2fQuickLogQuestion(null)
    }
  }

  // Test questions genuinely need a real number (it's an athletic
  // result, not a "did you do it" tick), so this writes one specific
  // test's value into today's test object rather than using a default.
  async function quickLogTestValue(testName, value) {
    if (!student || value === '' || value == null) return
    setF2fQuickLogSaving(true)
    try {
      await savePhysicalField('test', { ...todaysTest, [testName]: value }, setTodaysTest)
    } finally {
      setF2fQuickLogSaving(false)
      setF2fQuickLogQuestion(null)
      setF2fQuickLogTestValue('')
    }
  }

  async function addClassAssignment() {
    if (!addClassSelection || !student) return
    setSavingClassAdd(true)
    const clA = (typeof allClasses !== 'undefined' ? allClasses : []).find(c => c.id === addClassSelection)
    const dates = await askAssignmentDates({ mode: 'add', label: clA ? `${clA.name} (${clA.day_of_week} ${clA.start_time?.slice(0, 5) || ''})` : '' })
    if (!dates) { setSavingClassAdd(false); return }
    const { data, error } = await insertAssignment({ student_id: student.id, class_id: addClassSelection, ...dates }, '*, classes(*)')
    if (error) { alert('Error adding class: ' + error.message); setSavingClassAdd(false); return }
    setAssignedClasses(prev => sortByDayTime([...prev, data]))
    setShowAddClass(false)
    setAddClassSelection('')
    setSavingClassAdd(false)
  }

  // Removing ends the assignment (default today, can be backdated); the row is kept for attendance history
  async function removeClassAssignment(assignmentId) {
    const a = assignedClasses.find(x => x.id === assignmentId)
    const d = await askAssignmentDates({ mode: 'remove', label: a?.classes ? `${a.classes.name} (${a.classes.day_of_week} ${a.classes.start_time?.slice(0, 5) || ''})` : '' })
    if (!d) return
    const { error } = await endAssignment(assignmentId, d.end_date)
    if (error) return alert('Error removing class: ' + error.message)
    setAssignedClasses(prev => prev.map(x => x.id === assignmentId ? { ...x, end_date: d.end_date } : x))
  }

  // Detects whether there's an existing check-in for today that's
  // still "open" (not checked out) -- so refreshing the page still
  // shows the Check out button rather than losing that state. Stays
  // available for the rest of the day it happened (previously cut off
  // just 1 hour after the class's start time, which was often too
  // tight -- e.g. training ran long, or the athlete simply didn't open
  // the app again until later).
  useEffect(() => {
    if (!student || !attendanceData.length) { setActiveCheckIn(null); return }
    try { (JSON.parse(localStorage.getItem('kc_my_checkins') || '[]')).forEach(id => myCheckInIds.current.add(id)) } catch { /* */ }
    const todayStr = new Date().toISOString().split('T')[0]
    // Only rows from the athlete's OWN self-check-in count here -- a
    // coach marking them present via Registers (including the
    // double-session cascade) never expects a check-out step, and
    // shouldn't make this app think one's needed.
    const spIds = new Set(specialClasses.map(c => c.id))
    const todaysOpenEntries = attendanceData.filter(a => a.session_date === todayStr && !a.checked_out_at && (a.self_checked_in || myCheckInIds.current.has(a.id)) && (!spIds.has(a.class_id) || myCheckInIds.current.has(a.id)))   // PTs / Leader Register check-ins made here count too
    if (!todaysOpenEntries.length) { setActiveCheckIn(null); return }
    const mostRecent = todaysOpenEntries.sort((a, b) => new Date(b.attended_at) - new Date(a.attended_at))[0]
    setActiveCheckIn(mostRecent)
  }, [student, attendanceData, assignedClasses, specialClasses])


  // Section header progress badge ("1/3") -- picks the athlete-specific
  // target for a section if one's been set, otherwise falls back to
  // the team-wide one; only shows a badge for frequency-style targets
  // ("N per day/week/month"), since free-text targets can't be counted
  // against. "Completed" counts distinct days within the current
  // period that have any activity logged in that section.
  const SECTION_FIELD_CHECK = {
    physical:  s => toEntries(s.running).length > 0 || toEntries(s.watt_bike).length > 0 || toEntries(s.bodyweight).length > 0 || !!s.stretch_flows || !!s.snc || !!s.other_session,
    technique: s => Array.isArray(s.techniques) ? s.techniques.length > 0 : !!s.techniques,
    tactical:  s => Array.isArray(s.tactical) ? s.tactical.length > 0 : !!s.tactical,
    mentality: s => MENTALITY_KEYS_FOR_CHECK.some(k => isMentalityQComplete(k, s.mentality_log)),
    wellbeing: s => WELLBEING_KEYS_FOR_CHECK.some(k => isWellbeingQComplete(k, s.wellbeing)),
    test:      s => !!(s.test && Object.values(s.test).some(v => v !== '' && v != null)),
  }
  function parseFrequencyTarget(targetValue) {
    const m = /^(\d+)\s*per\s*1?\s*(day|week|month|year)/i.exec(targetValue || '')
    if (!m) return null
    return { targetNum: parseInt(m[1]), period: m[2].toLowerCase() }
  }
  function periodStartFor(period) {
    const now = new Date()
    if (period === 'day') return new Date(now.getFullYear(), now.getMonth(), now.getDate())
    if (period === 'week') { const day = (now.getDay() + 6) % 7; return new Date(now.getFullYear(), now.getMonth(), now.getDate() - day) }
    if (period === 'year') return new Date(now.getFullYear(), 0, 1)
    return new Date(now.getFullYear(), now.getMonth(), 1)
  }
  const PERIOD_LETTER = { day: 'D', week: 'W', month: 'M', year: 'Y' }
  // Checks a specific question (by its label, matching what's stored on
  // the target) rather than "anything in the whole section" -- Wellbeing
  // and Mentality have full per-question metadata here so those are
  // exact; the others fall back to the whole-section check since this
  // file doesn't carry the same per-question match metadata the coach
  // dashboard does.
  // Matches the labels added to Physical's Running sub-categories in
  // AthleteProfiles.jsx's DASHBOARD_SECTIONS -- kept in sync manually
  // since this file doesn't share that same array.
  const RUN_CATEGORY_TARGET_LABELS = {
    'Running: Timed Sprints': 'Timed Sprints',
    'Running: Timed Distance Run': 'Timed Distance Run',
    'Running: Interval': 'Interval',
  }
  // Field-level Physical questions (the plain "Running"/"Watt Bike"/etc
  // targets, as opposed to the Running sub-category ones above) --
  // maps a question label to its exact underlying field, mirroring
  // DASHBOARD_SECTIONS' physical subItems in AthleteProfiles.jsx.
  const PHYSICAL_FIELD_TARGET_LABELS = {
    'Running': 'running', 'Watt Bike': 'watt_bike', 'Bodyweight': 'bodyweight',
    'Stretch flows': 'stretch_flows', 'SnC': 'snc', 'Other session': 'other_session',
  }
  // a physical entry counts once it holds a real result: a set with a value, an interval / routine, or a wearable
  // import -- an empty "quick log" (no data) doesn't count and scores nothing
  function physHasData(e) {
    if (e == null || e === '') return false
    if (typeof e === 'string') return e !== 'Quick logged'
    // every entry (quick log or not) needs a real result: picking an interval / effort on its own isn't data
    const filled = v => v !== '' && v != null && v !== false && !(typeof v === 'number' && isNaN(v))
    const setHas = (e.sets || []).some(x => x != null && (typeof x === 'object'
      ? Object.entries(x).some(([k, v]) => !/^(isRest|rest|rep|reps_index|index|id|n|num|type|label)$/.test(k) && filled(v))
      : filled(x)))
    return setHas || !!e.source || !!e.wearable_id || !!(e.routine && String(e.description || '').trim())
  }
  function questionLogged(sectionKey, questionLabel, s) {
    if (s?.custom_q && s.custom_q[`${sectionKey}::${questionLabel}`]) return true   // added questions
    if (/^video analysis$/i.test(questionLabel || '')) return !!(s?.mentality_log?.videoAnalysis?.entries?.length > 0)
    if (sectionKey === 'wellbeing') {
      const q = WELLBEING_QUESTIONS.find(q => q.label === questionLabel)
      return q ? isWellbeingQComplete(q.key, s.wellbeing) : false
    }
    if (sectionKey === 'mentality') {
      const q = MENTALITY_QUESTIONS.find(q => q.label === questionLabel)
      return q ? isMentalityQComplete(q.key, s.mentality_log) : false
    }
    if (sectionKey === 'technique') {
      return (s.techniques || []).some(t => t.style === questionLabel || (t.category && t.category !== 'Quick log' && sameQ(t.category, questionLabel))) // a style (Boxing/Kickboxing) or a technique question (Offensive punches)
    }
    if (sectionKey === 'tactical') {
      return (s.tactical || []).some(t => t.category === questionLabel) // label equals matchCategory exactly
    }
    if (sectionKey === 'test') {
      const cat = TEST_CATEGORIES.find(c => c.label === questionLabel)
      return cat ? cat.tests.some(t => s.test?.[t.name] != null && s.test[t.name] !== '') : false
    }
    if (sectionKey === 'physical' && RUN_CATEGORY_TARGET_LABELS[questionLabel]) {
      return toEntries(s.running).some(e => e.category === RUN_CATEGORY_TARGET_LABELS[questionLabel] && physHasData(e))
    }
    if (sectionKey === 'physical' && PHYSICAL_FIELD_TARGET_LABELS[questionLabel]) {
      const field = PHYSICAL_FIELD_TARGET_LABELS[questionLabel]
      const v = s[field]
      return Array.isArray(v) ? v.some(physHasData) : (v && typeof v === 'object' ? Object.keys(v).length > 0 : !!v)
    }
    return SECTION_FIELD_CHECK[sectionKey] ? SECTION_FIELD_CHECK[sectionKey](s) : false
  }
  // Counts how many separate qualifying entries a question has within
  // ONE session -- e.g. two different runs logged the same day both
  // count, rather than the whole day only counting once. Fields that
  // can only ever hold one value per day still just contribute 0 or 1.
  function questionLoggedCount(sectionKey, questionLabel, s) {
    if (sectionKey === 'technique') return (s.techniques || []).filter(t => t.style === questionLabel || (t.category && t.category !== 'Quick log' && sameQ(t.category, questionLabel))).length
    if (/^video analysis$/i.test(questionLabel || '')) return (s?.mentality_log?.videoAnalysis?.entries || []).length
    if (sectionKey === 'tactical') return (s.tactical || []).filter(t => t.category === questionLabel).length
    if (sectionKey === 'mentality') {
      const q = MENTALITY_QUESTIONS.find(x => sameQ(x.label, questionLabel)); const v = q ? s?.mentality_log?.[q.key] : null
      if (!v || !isMentalityQComplete(q.key, s.mentality_log)) return 0
      return Array.isArray(v.entries) ? v.entries.length : (Number(v.count) > 0 ? Math.ceil(Number(v.count)) : 1)
    }
    if (sectionKey === 'physical' && RUN_CATEGORY_TARGET_LABELS[questionLabel]) {
      return toEntries(s.running).filter(e => e.category === RUN_CATEGORY_TARGET_LABELS[questionLabel] && physHasData(e)).length
    }
    return questionLogged(sectionKey, questionLabel, s) ? 1 : 0
  }
  // 🧍 character fill (monthly): each section = this month's work against the coach's targets, counted in each
  // target's OWN period and capped there -- "2 a week" means up to 2 count in each week (part weeks at the
  // start / end of the month scaled to their days), "1 a day" up to 1 each day. So it can only be full by
  // keeping it up all month. Extra entries still score points, they just don't fill the figure.
  // null = no coach target in that section (the figure falls back to days logged).
  function monthlyTargetFill() {
    const now = new Date(), y = now.getFullYear(), mo = now.getMonth(), dim = new Date(y, mo + 1, 0).getDate()
    const ds = d => `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    const from = ds(1)
    const monthRows = (sessions || []).filter(s => s.session_date >= from && s.session_date <= ds(dim))
    // the month's periods: every day, every (Mon-start) week cut to the month with its share of 7 days, the month
    const weeks = []; for (let d = 1; d <= dim; d++) { const wd = (new Date(y, mo, d).getDay() + 6) % 7; if (d === 1 || wd === 0) weeks.push([]); weeks[weeks.length - 1].push(ds(d)) }
    const periodsOf = { day: Array.from({ length: dim }, (_, i) => ({ dates: [ds(i + 1)], share: 1 })), week: weeks.map(w => ({ dates: w, share: w.length / 7 })), month: [{ dates: null, share: 1 }], year: [{ dates: null, share: 1 / 12 }] }
    const out = {}
    for (const key of ['technique', 'mentality', 'tactical', 'wellbeing', 'physical']) {
      const byQuestion = {}
      sectionTargets.filter(t => t.section_key === key).forEach(t => { (byQuestion[t.question_label || ''] ||= []).push(t) })
      let done = 0, target = 0
      for (const [questionLabel, rows] of Object.entries(byQuestion)) {
        const resolved = {}
        rows.forEach(t => {
          const f = parseFrequencyTarget(t.target_value); if (!f || !periodsOf[f.period]) return
          if (resolved[f.period]?.student_id === student?.id) return
          if (t.student_id && t.student_id !== student?.id) return
          resolved[f.period] = t
        })
        // one question with a day AND a week target: use whichever asks for more over the month
        let best = null
        for (const t of Object.values(resolved)) { const f = parseFrequencyTarget(t.target_value); const tot = periodsOf[f.period].reduce((a, p) => a + f.targetNum * p.share, 0); if (!best || tot > best.tot) best = { f, tot } }
        if (!best || !best.tot) continue
        const countFor = s => { try { return questionLabel ? questionLoggedCount(key, questionLabel, s) : countSectionDoneForDay(key, s, false) } catch { return 0 } }
        const perDate = {}; monthRows.forEach(s => { perDate[s.session_date] = (perDate[s.session_date] || 0) + countFor(s) })
        for (const p of periodsOf[best.f.period]) {
          const cap = best.f.targetNum * p.share
          const n = p.dates ? p.dates.reduce((a, d) => a + (perDate[d] || 0), 0) : Object.values(perDate).reduce((a, v) => a + v, 0)
          done += Math.min(n, cap); target += cap
        }
      }
      out[key] = target > 0 ? { done: Math.round(done * 10) / 10, target: Math.round(target * 10) / 10 } : null
    }
    return out
  }
  function getSectionProgress(sectionKey) {
    // Group every target row for this section by question (blank key =
    // a whole-section target). A question can have more than one target
    // at once (e.g. daily AND weekly) -- each is resolved and counted
    // independently per period, same as the per-question functions,
    // otherwise a second target on the same question silently gets
    // dropped from this combined total instead of being added to it.
    const byQuestion = {}
    sectionTargets.filter(t => t.section_key === sectionKey).forEach(t => {
      const key = t.question_label || ''
      ;(byQuestion[key] ||= []).push(t)
    })
    if (Object.keys(byQuestion).length === 0) return null

    let totalDone = 0, totalTarget = 0
    const periodsUsed = new Set()
    for (const [questionLabel, targetsForQuestion] of Object.entries(byQuestion)) {
      const resolvedByPeriod = {}
      targetsForQuestion.forEach(t => {
        const freq = parseFrequencyTarget(t.target_value)
        if (!freq) return
        const existing = resolvedByPeriod[freq.period]
        if (existing && existing.student_id === student?.id) return
        if (t.student_id && t.student_id !== student?.id) return
        resolvedByPeriod[freq.period] = t
      })
      for (const target of Object.values(resolvedByPeriod)) {
        const freq = parseFrequencyTarget(target.target_value)
        const periodStartStr = periodStartFor(freq.period).toISOString().split('T')[0]
        const entryCount = questionLabel
          ? sessions.filter(s => s.session_date >= periodStartStr).reduce((sum, s) => sum + questionLoggedCount(sectionKey, questionLabel, s), 0)
          : sessions.filter(s => s.session_date >= periodStartStr && SECTION_FIELD_CHECK[sectionKey]?.(s)).length
        totalDone += entryCount
        totalTarget += freq.targetNum
        periodsUsed.add(freq.period)
      }
    }
    if (totalTarget === 0) return null
    // If every combined target shares the same period (the usual case),
    // show that single letter (D/W/M/Y). If they're genuinely mixed,
    // show all the letters involved rather than pick one arbitrarily.
    const periodLabel = [...periodsUsed].map(p => PERIOD_LETTER[p]).sort().join('/')
    return { done: totalDone, target: totalTarget, periodLabel }
  }
  // Same target-resolution logic as getSectionProgress, but kept
  // separate per period (day/week/month) instead of combined into one
  // number -- used to show 3 individual progress bars rather than a
  // single "X/Y" badge. Targets set for "year" aren't shown here since
  // there are only 3 bars (D/W/M).
  function getSectionProgressByPeriod(sectionKey) {
    const byPeriod = { day: { done: 0, target: 0 }, week: { done: 0, target: 0 }, month: { done: 0, target: 0 } }
    // Group every target row for this section by question (blank key =
    // a whole-section target). A single question can have more than one
    // target at once (e.g. a daily AND a separate weekly target) -- each
    // needs to be resolved and counted independently per period, the
    // same way the per-question progress function does, otherwise a
    // second target on the same question silently gets dropped from
    // the section total instead of being added to it.
    const byQuestion = {}
    sectionTargets.filter(t => t.section_key === sectionKey).forEach(t => {
      const key = t.question_label || ''
      ;(byQuestion[key] ||= []).push(t)
    })
    for (const [questionLabel, targetsForQuestion] of Object.entries(byQuestion)) {
      const resolvedByPeriod = {}
      targetsForQuestion.forEach(t => {
        const freq = parseFrequencyTarget(t.target_value)
        if (!freq || !byPeriod[freq.period]) return
        const existing = resolvedByPeriod[freq.period]
        if (existing && existing.student_id === student?.id) return // already have this athlete's own override for this period
        if (t.student_id && t.student_id !== student?.id) return // someone else's override -- not relevant
        resolvedByPeriod[freq.period] = t
      })
      for (const [period, target] of Object.entries(resolvedByPeriod)) {
        const freq = parseFrequencyTarget(target.target_value)
        const periodStartStr = periodStartFor(freq.period).toISOString().split('T')[0]
        const entryCount = questionLabel
          ? sessions.filter(s => s.session_date >= periodStartStr).reduce((sum, s) => sum + questionLoggedCount(sectionKey, questionLabel, s), 0)
          : sessions.filter(s => s.session_date >= periodStartStr && SECTION_FIELD_CHECK[sectionKey]?.(s)).length
        byPeriod[period].done += entryCount
        byPeriod[period].target += freq.targetNum
      }
    }
    // Periods with no target: still count what was completed so the ropes show progress
    const todayStrU = new Date().toISOString().split('T')[0]
    for (const period of ['day', 'week', 'month']) {
      if (byPeriod[period].target > 0) continue
      const startStr = periodStartFor(period).toISOString().split('T')[0]
      const list = (sessions || []).filter(s => s.session_date >= startStr && s.session_date !== todayStrU)
      const todaySaved = (sessions || []).find(s => s.session_date === todayStrU)
      byPeriod[period].done = list.reduce((n, s) => n + countSectionDoneForDay(sectionKey, s, false), 0) + countSectionDoneForDay(sectionKey, todaySaved || {}, true)
    }
    return byPeriod
  }
  // --- This week's completions for one pillar (M..S line graph) ----------
  // Shown when a pillar is opened: how many of that pillar's questions/
  // areas were completed on each day of the current week (Mon start).
  // Today uses the live on-screen state; other days use saved sessions.
  function countSectionDoneForDay(sectionKey, s, isToday) {
    const mLog = isToday ? todaysMentalityLog : (s?.mentality_log || {})
    if (sectionKey === 'mentality') return MENTALITY_QUESTIONS.filter(q => q.key !== 'alterEgo' && isMentalityQComplete(q.key, mLog)).length
    if (sectionKey === 'tactical') {
      const list = isToday ? todaysTactical : (Array.isArray(s?.tactical) ? s.tactical : [])
      return new Set(list.map(t => t.category)).size + (isMentalityQComplete('videoAnalysis', mLog) ? 1 : 0)
    }
    if (sectionKey === 'technique') {
      const list = isToday ? todaysTechniques : (Array.isArray(s?.techniques) ? s.techniques : [])
      return new Set(list.map(t => `${t.style}::${t.category}`)).size
    }
    if (sectionKey === 'physical') {
      if (!s) return 0
      return [toEntries(s.running).length > 0, toEntries(s.watt_bike).length > 0, toEntries(s.bodyweight).length > 0, !!s.stretch_flows && (!Array.isArray(s.stretch_flows) || s.stretch_flows.length > 0), !!s.snc, !!s.other_session, toEntries(s.test).length > 0].filter(Boolean).length   // Tests are in Physical too
    }
    if (sectionKey === 'wellbeing') {
      const wb = isToday ? todaysWellbeing : (s?.wellbeing || {})
      return WELLBEING_QUESTIONS.filter(q => isWellbeingQComplete(q.key, wb)).length
    }
    return 0
  }

  function WeekCompletionGraph({ sectionKey, colour, embedded = false }) {
    const now = new Date()
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7), 12)
    const todayStr = now.toISOString().split('T')[0]
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12)
      const dateStr = d.toISOString().split('T')[0]
      const future = dateStr > todayStr
      const isToday = dateStr === todayStr
      const s = sessions.find(x => x.session_date === dateStr)
      return { letter: 'MTWTFSS'[i], dateStr, future, isToday, count: future ? null : countSectionDoneForDay(sectionKey, s, isToday) }
    })
    const maxVal = Math.max(1, ...days.map(d => d.count || 0))
    const W = embedded ? 200 : 300, H = embedded ? 70 : 74, padX = embedded ? 10 : 16, top = 16, bottom = 22
    const x = i => padX + (i * (W - padX * 2)) / 6
    const y = v => top + (1 - v / maxVal) * (H - top - bottom)
    const pts = days.filter(d => !d.future).map((d, i) => [x(i), y(d.count)])
    const path = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ')
    const area = pts.length > 1 ? `${path} L${pts[pts.length - 1][0].toFixed(1)},${H - bottom} L${pts[0][0].toFixed(1)},${H - bottom} Z` : ''
    const weekTotal = days.reduce((n, d) => n + (d.count || 0), 0)
    return (
      <div className={embedded ? 'neon-week-graph neon-pillar-graph' : 'neon-week-graph'} role="img"
        aria-label={`${sectionKey} completed this week: ` + days.filter(d => !d.future).map(d => `${d.letter} ${d.count}`).join(', ')}
        style={embedded
          ? { boxSizing: 'border-box', pointerEvents: 'none' }
          : { width: '100%', boxSizing: 'border-box', margin: '0 0 10px', padding: '8px 10px 4px', borderRadius: 6, background: 'var(--neon-card, #1A1F24)', border: '1px solid #2A3138' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 }}>
          <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 9, letterSpacing: 2, color: '#9A9A9A' }}>THIS WEEK</span>
          <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 9, letterSpacing: 1, color: colour }}>{weekTotal} DONE</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible', maxHeight: 110 }}>
          <line x1={padX} x2={W - padX} y1={H - bottom} y2={H - bottom} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          {area && <path d={area} fill={colour} opacity="0.12" />}
          {pts.length > 1 && <path d={path} fill="none" stroke={colour} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 3px ${colour})` }} vectorEffect="non-scaling-stroke" />}
          {days.map((d, i) => (
            <g key={d.dateStr}>
              {!d.future && <circle cx={x(i)} cy={y(d.count)} r={d.isToday ? 4.5 : 3.2} fill={d.isToday ? colour : '#0B0F12'} stroke={colour} strokeWidth="2" vectorEffect="non-scaling-stroke" />}
              {!d.future && d.count > 0 && <text x={x(i)} y={y(d.count) - 8} textAnchor="middle" fontSize="10" fontFamily="Orbitron, sans-serif" fill="#FFFFFF">{d.count}</text>}
              <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fontFamily="Orbitron, sans-serif" fill={d.isToday ? colour : d.future ? '#444' : '#9A9A9A'}>{d.letter}</text>
            </g>
          ))}
        </svg>
      </div>
    )
  }

  // --- Wearable suggestions ("From Whoop · 12 min Meditation · Add / ✕") ------
  // Nothing is filled in automatically: a matching wearable workout / last
  // night's sleep shows as a suggestion inside the question; Add saves it
  // through the normal save (same entry shape, points and progress), ✕
  // dismisses it for good. The saved entry carries the wearable id, so the
  // same workout can never be added twice.
  const [wearableDismissed, setWearableDismissed] = useState([])
  useEffect(() => {
    const id = student?.id
    if (!id) { setWearableDismissed([]); return }
    supabase.from('wearable_suggestion_dismissals').select('suggestion_key').eq('student_id', id)
      .then(({ data, error }) => { if (!error) setWearableDismissed((data || []).map(r => r.suggestion_key)) })
  }, [student?.id])

  function wearableSportKind(name) {
    const n = (name || '').toLowerCase().replace(/[^a-z]/g, '')
    if (/breathwork|breathing/.test(n)) return 'breathwork'
    if (/meditat|mindful/.test(n)) return 'meditation'
    if (/icebath|coldplunge|coldwater|coldshower|cryo/.test(n)) return 'coldWater'
    return null
  }

  function wearableSuggestionsFor(q) {
    const todayStr = new Date().toISOString().split('T')[0]
    const out = []
    if (q === 'meditation' || q === 'coldWater') {
      const used = q === 'meditation'
        ? (todaysMentalityLog.meditation?.entries || []).map(e => e.wearable_id).filter(Boolean)
        : (todaysMentalityLog.coldWater?.wearableIds || [])
      ;(whoopSessions || []).forEach(w => {
        if (!w.start_time || new Date(w.start_time).toISOString().split('T')[0] !== todayStr) return
        const kind = wearableSportKind(w.sport_name)
        if (!kind || (q === 'meditation') !== (kind === 'meditation' || kind === 'breathwork')) return
        const key = `${w.provider}:${w.provider_workout_id || w.id}`
        if (used.includes(key) || wearableDismissed.includes(key)) return
        const secs = w.duration_seconds || (w.end_time ? (new Date(w.end_time) - new Date(w.start_time)) / 1000 : 0)
        const minutes = Math.max(1, Math.round(secs / 60))
        const time = new Date(w.start_time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
        if (q === 'meditation') {
          const type = kind === 'breathwork' ? 'Breath-focused meditation' : 'Meditation'
          out.push({ key, provider: w.provider, text: `${type} · ${minutes} min · ${time}`,
            apply: () => saveMentalityField('meditation', cur => ({ ...cur, entries: [...(cur.entries || []), { type, duration: String(minutes), wearable_id: key, source: w.provider }] })) })
        } else {
          out.push({ key, provider: w.provider, text: `${w.sport_name || 'Ice bath'} · ${minutes} min · ${time}`,
            apply: () => saveMentalityField('coldWater', cur => ({ ...cur, count: (cur.count || 0) + 1, wearableIds: [...(cur.wearableIds || []), key] })) })
        }
      })
    }
    if (q === 'sleep') {
      const sleepNow = todaysWellbeing.sleep || {}
      if (!sleepNow.hours && !sleepNow.efficiency) {
        const d = (wearableDaily || []).find(x => x.day === todayStr && (x.sleep_seconds || x.sleep_score != null))
        const key = d ? `sleep:${d.provider}:${d.day}` : null
        if (d && !wearableDismissed.includes(key)) {
          const hours = d.sleep_seconds ? String(+(d.sleep_seconds / 3600).toFixed(1)) : ''
          const efficiency = d.sleep_score != null ? String(Math.round(d.sleep_score)) : ''
          out.push({ key, provider: d.provider, text: `${hours ? `${hours}h sleep` : 'Sleep'}${efficiency ? ` · ${efficiency}% performance` : ''}`,
            apply: () => saveWellbeingField('sleep', cur => ({ ...cur, hours, efficiency, ...sleepExtras(d), source: d.provider, wearable_id: key })) })
        }
      }
    }
    return out
  }

  // ⌚ Sleep fills itself in from the wearable (marked 'unconfirmed'); it only counts (progress +
  // points) once the athlete taps Confirm or changes it. Once per day, and not if they dismissed it.
  const sleepAutoRef = useRef(null)
  useEffect(() => {
    if (!student || !sessionsLoaded) return
    const todayStr = new Date().toISOString().split('T')[0]
    const sleepNow = todaysWellbeing.sleep || {}
    if (sleepNow.hours || sleepNow.efficiency) return
    const d = (wearableDaily || []).find(x => x.day === todayStr && (x.sleep_seconds || x.sleep_score != null))
    if (!d) return
    const key = `sleep:${d.provider}:${d.day}`
    if (wearableDismissed.includes(key) || sleepAutoRef.current === key) return
    sleepAutoRef.current = key
    const hours = d.sleep_seconds ? String(+(d.sleep_seconds / 3600).toFixed(1)) : ''
    const efficiency = d.sleep_score != null ? String(Math.round(d.sleep_score)) : ''
    saveWellbeingField('sleep', cur => ({ ...cur, hours, efficiency, ...sleepExtras(d), source: d.provider, wearable_id: key, unconfirmed: true }),
      `⌚ Sleep filled in from ${providerLabel(d.provider)} — tap Confirm on Sleep`)
  }, [student, sessionsLoaded, wearableDaily, todaysWellbeing, wearableDismissed])

  // ⌚ Workouts fill themselves in (like sleep): a run from the wearable -> Physical · Running,
  // any other non-club activity (football, padel, cycling…) -> Physical · Other session.
  // Club sports (boxing, kickboxing, martial arts…) are left to the check-in suggestion.
  const workoutAutoRef = useRef(new Set())
  useEffect(() => {
    if (!student || !sessionsLoaded) return
    const todayStr = new Date().toISOString().split('T')[0]
    const todaySess = sessions.find(x => x.session_date === todayStr) || {}
    const runList = toEntries(todaySess.running), otherList = toEntries(todaySess.other_session)
    const have = new Set([...runList, ...otherList].map(e => e?.wearable_id).filter(Boolean))
    const CLUB = /box|kick|martial|mma|muay|jiu|judo|karate|taekwondo|wrestl|functional|power ?lift|weight|meditat|breath|ice ?bath|cold|plunge|yoga|stretch|mobility|spin|indoor cycl|stationary/i
    const add = { running: [], other_session: [] }
    for (const w of whoopSessions || []) {
      if (!w.start_time || workoutDate(w) !== todayStr) continue
      const key = `workout:${w.provider}:${w.provider_workout_id || w.id}`
      if (have.has(key) || wearableDismissed.includes(key) || workoutAutoRef.current.has(key)) continue
      const sport = String(w.sport_name || 'Workout'), { s, e } = workoutRange(w)
      const mins = Math.max(1, Math.round((e - s) / 60000))
      if (/run|jog|treadmill/i.test(sport)) add.running.push({ type: sport, sets: [`${mins} min`, ...(w.distance_m ? [`${(w.distance_m / 1000).toFixed(2)} km`] : []), ...(w.avg_heart_rate ? [`avg ${w.avg_heart_rate} bpm`] : [])], distance_km: w.distance_m ? Math.round(w.distance_m / 10) / 100 : undefined, avg_hr: w.avg_heart_rate || undefined, source: w.provider, wearable_id: key, unconfirmed: true })
      else if (!CLUB.test(sport)) add.other_session.push({ type: sport, sets: [`${mins} min`, `${fmtTime(s)}–${fmtTime(e)}`], source: w.provider, wearable_id: key, unconfirmed: true })
      else continue
      workoutAutoRef.current.add(key)
    }
    ;(async () => {   // one after the other, so today's session row isn't created twice
      if (add.running.length) await savePhysicalField('running', [...runList, ...add.running], setTodaysRunning)
      if (add.other_session.length) await savePhysicalField('other_session', [...otherList, ...add.other_session], () => {})
    })()
    if (add.running.length || add.other_session.length) flashSaved(`⌚ ${[...add.running, ...add.other_session].map(x => x.type).join(', ')} added from your wearable`)
  }, [student, sessionsLoaded, whoopSessions, wearableDismissed])

  // ⌚ Check-in from a wearable: a club-sport workout (boxing, kickboxing, functional, box fitness,
  // powerlifting…) overlapping one of the athlete's classes today or yesterday, with no attendance
  // for that class yet -> suggest checking in. Nothing happens unless they tap Check in.
  function wearableCheckInSuggestions() {
    const today = new Date(), yest = new Date(Date.now() - 86400000)
    const days = [today, yest].map(d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    const out = []
    ;(whoopSessions || []).forEach(w => {
      if (!w.start_time || !days.includes(workoutDate(w))) return
      const date = workoutDate(w)
      const cls = matchClass(w, currentAssignedClasses.filter(a => assignmentActiveOn(a, date)).map(a => a.classes).filter(Boolean))
      if (!cls) return
      if ((attendanceData || []).some(a => a.session_date === date && (!a.class_id || a.class_id === cls.id))) return
      const key = `checkin:${w.provider}:${w.provider_workout_id || w.id}`
      if (wearableDismissed.includes(key) || out.some(o => o.classId === cls.id && o.date === date)) return
      const { s, e } = workoutRange(w)
      out.push({ key, date, classId: cls.id, provider: w.provider, startedAt: s.toISOString(),
        text: `${w.sport_name || 'Workout'} ${fmtTime(s)}–${fmtTime(e)}${date === days[1] ? ' yesterday' : ''} matches ${cls.day_of_week} ${String(cls.start_time).slice(0, 5)}${cls.name ? ` ${cls.name}` : ''}` })
    })
    return out
  }
  async function checkInFromWearable(sg) {
    const { data, error } = await supabase.from('attendance').insert({
      student_id: student.id, present: true, late: false, attendance_type: 'attended', session_date: sg.date,
      attended_at: sg.startedAt, self_checked_in: true, class_id: sg.classId,
    }).select().single()
    if (error && error.code !== '23505') return alert('Could not check in: ' + error.message)
    if (data) setAttendanceData(prev => [data, ...(prev || [])])
    awardHousePoints('checkin', classLabelFor(sg.classId))
    dismissWearableSuggestion(sg.key)
  }

  async function dismissWearableSuggestion(key) {
    setWearableDismissed(prev => prev.includes(key) ? prev : [...prev, key])
    const id = student?.id
    if (!id) return
    const { error } = await supabase.from('wearable_suggestion_dismissals').upsert({ student_id: id, suggestion_key: key }, { onConflict: 'student_id,suggestion_key' })
    if (error) console.warn('Could not save dismissal (hidden on this device only):', error.message)
  }

  function WearableSuggestions({ q, colour = '#22B14C' }) {
    const list = wearableSuggestionsFor(q)
    if (!list.length) return null
    return (
      <div className="neon-wear-suggest" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
        {list.map(sg => (
          <div key={sg.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 6, background: colour + '14', border: `1px dashed ${colour}` }}>
            <span style={{ fontSize: 16 }} aria-hidden="true">⌚</span>
            <span style={{ flex: 1, minWidth: 0, fontSize: 12, lineHeight: 1.3 }}>
              <span style={{ display: 'block', fontFamily: 'Orbitron, sans-serif', fontSize: 8, letterSpacing: 1.5, color: colour }}>FROM {providerLabel(sg.provider).toUpperCase()}</span>
              {sg.text}
            </span>
            <button type="button" className="btn btn-sm neon-save" onClick={() => sg.apply()} style={{ minWidth: 0 }}>Add</button>
            <button type="button" aria-label="Dismiss suggestion" onClick={() => dismissWearableSuggestion(sg.key)}
              style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 16, padding: '0 4px' }}>✕</button>
          </div>
        ))}
      </div>
    )
  }

  // --- PDP links on question cards (gold) ----------------------------------
  // Links come from athlete_profiles.pdp_links (coach adds them with + PDP).
  // Athletes only see lines already visible to them in their PDP.
  const [pdpAddTarget, setPdpAddTarget] = useState(null) // coach: { pillar, pillarLabel, q, item, label }
  const [pdpPickMode, setPdpPickMode] = useState(null)   // coach: draftKey of the checklist in "+ PDP" pick mode
  function pdpInfo(pillar, q) {
    const links = pdpLinksFor(apData, pillar, q, { athleteView: true })
    return { links, items: new Set(links.filter(l => l.item).map(l => l.item)), questionLinked: links.some(l => !l.item) }
  }

  // Item-level PDP picking inside a panel (coach): "+ PDP item" toggles pick
  // mode for that panel; tapping an item then opens the Add-to-PDP pop-up.
  const PDP_COACH = false
  function pdpItemPick(pickKey, pillar, pillarLabel, q, label) {
    const info = pdpInfo(pillar, q)
    const picking = PDP_COACH && pdpPickMode === pickKey
    return {
      gold: info.items, picking,
      pick: item => setPdpAddTarget({ pillar, pillarLabel, q, item, label }),
      bar: null,   // '+ PDP item' removed -- type in the + PDP pop-up to find a preset instead
    }
  }
  const pdpGoldStyle = on => on ? { borderColor: PDP_GOLD, boxShadow: `0 0 0 1px ${PDP_GOLD}, 0 0 8px ${PDP_GOLD}66` } : {}

  // --- Pillar PDP card: [QUESTIONS] [PDP n] at the top of each open pillar --
  // PDP shows that area's PDP lines as cards (grouped Work on / To do /
  // Maintain / Notes). Athletes (and coaches) can mark a line done for today;
  // the count builds up. Only coaches mark a line complete.
  const [pillarView, setPillarView] = useState({}) // pillar -> 'questions' | 'pdp'
  // ── Monthly focus ──
  const focusMonth = new Date().toISOString().slice(0, 7)
  const myFocus = ((apData?.pdp_notes || {}).__focus || {})[focusMonth] || {}
  const [focusAlwaysOn, setFocusAlwaysOn] = useState(FOCUS_ALWAYS_ON_DEFAULT)
  useEffect(() => { supabase.from('settings').select('value').eq('key', 'focus_always_on').maybeSingle().then(({ data }) => { if (data?.value && typeof data.value === 'object') setFocusAlwaysOn({ ...FOCUS_ALWAYS_ON_DEFAULT, ...data.value }) }, () => {}) }, [])
  const sameQ = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
  const isAlwaysOn = (sec, label) => sec === 'wellbeing' || (focusAlwaysOn[sec] || []).some(x => sameQ(x, label))   // every Foundation question always counts
  const isGreyedQ = (sec, label) => sec !== 'physical' && !!myFocus[sec] && !sameQ(myFocus[sec], label) && !isAlwaysOn(sec, label)   // Physical: always on (points capped by target)
  // this month's focus question(s) go to the front of their list (ahead of the usual / alphabetical order)
  const physFocus = label => (myFocus.physical && sameQ(myFocus.physical, label)) ? { sub: myFocus.physical__sub || null } : null
  const focusFirst = (sec, labelOf) => (a, b) => (fq(sec, labelOf(b)).includes('is-focus') ? 1 : 0) - (fq(sec, labelOf(a)).includes('is-focus') ? 1 : 0)
  const fq = (sec, label) => sec === 'wellbeing' ? '' : isGreyedQ(sec, label) ? ' is-greyed' : (myFocus[sec] && sameQ(myFocus[sec], label) ? ' is-focus' : (isAlwaysOn(sec, label) && myFocus[sec] ? ' is-always' : ''))
  // 🎯 sub-option focus inside the focus question: only logging THAT option scores in the section
  const subChangesLeft = sec => Math.max(0, 1 - (myFocus[`${sec}__subChanges`] || 0))
  const mySub = (sec, label) => (myFocus[sec] && sameQ(myFocus[sec], label)) ? (myFocus[`${sec}__sub`] || null) : null
  async function setMySubFocus(sec, label, sub) {
    if (!student) return
    const cur = apData?.pdp_notes || {}
    const allF = { ...(cur.__focus || {}) }
    const m = { ...(allF[focusMonth] || {}) }
    if (!m[sec] || !sameQ(m[sec], label)) m[sec] = label   // choosing a sub-option also makes its question the focus
    if (m[`${sec}__sub`] && sub && m[`${sec}__sub`] !== sub) {
      if ((m[`${sec}__subChanges`] || 0) >= 1) { alert('Your focus can only be changed once a month.'); return }
      if (!confirm(`Change your focus to ${sub}? You can only change it once this month.`)) return
      m[`${sec}__subChanges`] = (m[`${sec}__subChanges`] || 0) + 1
    }
    if (!sub) return   // no 'stop focusing' -- a focus option stays until the month ends (or its one change)
    m[`${sec}__sub`] = sub
    allF[focusMonth] = m
    const updated = { ...cur, __focus: allF }
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    if (error) { alert('Could not save your focus: ' + error.message); return }
    setApData(prev => ({ ...(prev || {}), pdp_notes: updated }))
    flashSaved(sub ? `🎯 Focus: ${sub}` : '🎯 Focus on the whole question')
  }
  // was the focus sub-option logged in this day's data?
  function subLogged(sec, label, sub, s) {
    if (!s || !sub) return false
    const eq = v => String(v || '').trim().toLowerCase() === String(sub).trim().toLowerCase()
    if (sec === 'technique') return (s.techniques || []).some(t => sameQ(t.category, label) && eq(t.technique))
    if (/^video analysis$/i.test(label)) return (s.mentality_log?.videoAnalysis?.entries || []).some(e => eq(e.type) || eq(e.item))
    if (sec === 'tactical') return (s.tactical || []).some(t => sameQ(t.category, label) && eq(t.item))
    if (sec === 'mentality') {
      const q = MENTALITY_QUESTIONS.find(q => sameQ(q.label, label)); const v = q ? s.mentality_log?.[q.key] : null
      return !!(v?.entries || []).some(e => eq(e.category) || eq(e.type) || eq(e.item) || inMentalCat(q?.key, sub, e))
    }
    return false
  }

  // ── 🔔 Daily time slots (Morning / Day / Evening / Night): every question and section has a slot; the card on Home
  // shows what's still to do now (plus anything left from earlier slots). ✓ Do it opens the question, Not now hides it
  // for today, ⏰ moves that task to another slot for good. Times / slots on-off in Settings. Saved in pdp_notes.__notify.
  const notifyPrefs = { ...slotPrefs((apData?.pdp_notes || {}).__notify), push: ((apData?.pdp_notes || {}).__notify || {}).push }
  async function saveNotify(patch) {
    if (!student) return
    const cur = apData?.pdp_notes || {}
    const next = { ...(cur.__notify || {}), ...patch }
    const updated = { ...cur, __notify: next }
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    if (error) { alert('Could not save: ' + error.message); return }
    setApData(prev => ({ ...(prev || {}), pdp_notes: updated }))
  }
  saveNotifyRef.current = saveNotify
  const [phonePushOn, setPhonePushOn] = useState(() => devicePushPermission() === 'granted')
  const [slotDismissTick, setSlotDismissTick] = useState(0)
  const [slotMoveFor, setSlotMoveFor] = useState(null)
  const [slotShowAll, setSlotShowAll] = useState(false)
  const [slotOpenSec, setSlotOpenSec] = useState(null)
  // ✓ Do it: open the section the same way its side button does, then open the question itself and bring it on screen
  function openSlotTask(t) {
    const o = t.open || {}
    if (o.tests) { setTestSessionOpen(true); return }
    if (o.mtp) {   // one discipline: straight to that form; both: the MTP card to choose Kickboxing / Boxing
      const kb = !!student?.is_kr, bx = isKrbaToo(student)
      if (kb !== bx || (!kb && !bx)) { window.location.href = bx ? '/boxing-tpt?self=1' : '/kickboxing-tpt?self=1'; return }
      setTab('fit2fight'); setTimeout(() => { const c = [...document.querySelectorAll('.card h3')].find(h => /MTP/.test(h.textContent)); c?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, 400); return
    }
    if (o.tab) { setTab(o.tab); return }
    setTab('home')
    window.__kcNavAt = Date.now()
    // fold the to-do card, keeping everything below it exactly where it was on screen (folding it made the page
    // jump before the scroll even started)
    {
      const anchor = document.querySelector('.kc-bh-rail') || document.querySelector('.neon-home')
      const before = anchor?.getBoundingClientRect().top
      flushSync(() => { setSlotShowAll(false); setSlotOpenSec(null) })
      const after = anchor?.getBoundingClientRect().top
      if (before != null && after != null && Math.abs(after - before) > 1) window.scrollTo({ top: window.scrollY + (after - before), behavior: 'instant' })
    }
    const secLabel = o.wb ? 'Foundation' : o.mental ? 'Mentality' : o.tech ? 'Technical' : o.tac ? 'Tactical' : o.phys ? 'Physical' : null
    if (!secLabel) return
    const norm = x => String(x || '').replace(/\s+/g, ' ').trim().toLowerCase()
    const findQ = () => {
      const want = norm(o.q)
      const cards = [...document.querySelectorAll('.neon-home .neon-q, .neon-home .neon-module')].filter(el => !el.closest('.kc-bh-rail'))
      return cards.find(el => norm(el.querySelector('.neon-title-text, .neon-q-title, b, span')?.textContent) === want)
        || cards.find(el => norm(el.textContent).startsWith(want)) || cards.find(el => want && norm(el.textContent).includes(want))
    }
    const goQ = (tries = 0) => {
      const el = findQ()
      if (!el) { if (tries < 12) setTimeout(() => goQ(tries + 1), 150); return }
      const sw = el.closest('.q-swipe'); if (sw && !el.offsetParent) sw.classList.add('kc-show-all')   // a folded (non-focus) question
      if (!el.classList.contains('is-active')) (el.querySelector('.neon-module-main, button') && el.classList.contains('neon-module') ? el.querySelector('.neon-module-main, button') : el).click()
      const toPanel = () => {
        const vis = x => x && x.offsetParent && x.getBoundingClientRect().height > 0
        // the card that was opened (its top, so the title and what opened under it show); if the card itself is hidden
        // (Foundation shows the question page instead), the open question page
        const live = el.isConnected ? el : findQ()   // re-rendered: find it again
        const tgt = (live && vis(live) ? live : null) || [...document.querySelectorAll('.neon-home .neon-q.is-active')].find(vis) || [...document.querySelectorAll('.neon-home .neon-qpanel')].find(vis) || el
        const top = window.scrollY + tgt.getBoundingClientRect().top - 70
        window.__kcNavAt = Date.now()   // keep the other auto-scrolls quiet while this one runs
        if (Math.abs(top - window.scrollY) > 20) window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
      }
      setTimeout(toPanel, 420)   // one smooth scroll once everything has opened (two overlapping scrolls stutter)
    }
    const sq = document.querySelector(`.kc-bh-rail .kc-bh-sq[aria-label="${secLabel}"]`)
    const isOpen = sq?.classList.contains('on')
    if (sq && !isOpen) sq.click()
    setTimeout(() => goQ(), isOpen ? 0 : 500)
  }
  function buildSlotTasks() {
    const out = [], today = new Date().toISOString().split('T')[0], monthName = new Date().toLocaleDateString('en-GB', { month: 'long' })
    const add = (id, slotKey, icon, text, open, prio = 5) => out.push({ id, slot: notifyPrefs.moved[id] || SLOT_OF[slotKey] || 'day', icon, text, open, prio })
    // Physical targets left this week + the physical focus
    const PANEL = { 'running': 'running', 'watt bike': 'watt_bike', 'stretch flows': 'stretch', 'snc': 'snc' }
    try {
      const labels = [...new Set((sectionTargets || []).filter(t => t.section_key === 'physical' && t.question_label).map(t => t.question_label))]
      for (const l of labels) { const r = getQuestionProgressByPeriod('physical', l); const left = r?.week?.target > r?.week?.done ? r.week.target - r.week.done : 0
        if (left && !((sessions || []).find(x => x.session_date === today) && questionLogged('physical', l, (sessions || []).find(x => x.session_date === today))))
          add(`phys:${l}`, 'physical', '🏃', `${left} ${l} left this week -- do one today?`, { phys: PANEL[l.toLowerCase()] || 'bodyweight', q: l }, 2) }
    } catch { /* */ }
    if (myFocus.physical) { const todayS = (sessions || []).find(x => x.session_date === today); if (!(todayS && questionLogged('physical', myFocus.physical, todayS))) add('focus:physical', 'physical', '🎯', `${myFocus.physical__sub || myFocus.physical} -- your ${monthName} focus`, { phys: PANEL[String(myFocus.physical).toLowerCase()] || 'bodyweight', q: myFocus.physical }, 1) }
    try { const t2 = getSectionProgressByPeriod('test'); if (t2?.month?.target > t2?.month?.done) add('tests', 'tests', '📋', `${t2.month.target - t2.month.done} test${t2.month.target - t2.month.done > 1 ? 's' : ''} left this month`, { tests: true }, 4) } catch { /* */ }
    // Foundation -- every question not done today
    for (const q of WELLBEING_QUESTIONS) {
      if (qHidden(qcfg, 'wellbeing', q.label)) continue
      const unconf = q.key === 'sleep' && todaysWellbeing?.sleep?.unconfirmed
      if (isWellbeingQComplete(q.key, todaysWellbeing) && !unconf) continue
      add(`wb:${q.key}`, `wellbeing:${q.key}`, q.icon || '🌱', unconf ? 'Confirm last night’s sleep' : q.key === 'sleep' ? 'Log last night’s sleep' : `Log today’s ${q.label.toLowerCase()}`, { wb: q.key, q: q.label }, unconf ? 1 : 5)
    }
    // Mentality -- the focus first, then every other question not done today
    const mOpen = MENTALITY_QUESTIONS.filter(q => !qHidden(qcfg, 'mentality', q.label))
    // the focus + the day's pick (same as the phone notification) + PDP-linked questions, 3 at most
    const mFocusKey = mOpen.find(q => myFocus.mentality && sameQ(myFocus.mentality, q.label))?.key
    const mPick = new Set([mFocusKey, dailyMentalPick(today, student?.id, mFocusKey)].filter(Boolean))
    for (const q of mOpen) if (mPick.size < 3 && pdpInfo('mentality', q.key).links.length > 0) mPick.add(q.key)
    for (const q of MENTALITY_QUESTIONS) {
      if (!mPick.has(q.key) || isMentalityQComplete(q.key, todaysMentalityLog)) continue
      const isF = myFocus.mentality && sameQ(myFocus.mentality, q.label)
      add(`m:${q.key}`, `mentality:${q.key}`, isF ? '🎯' : (q.icon || '🧠'), isF ? `Got 3 minutes? ${mySub('mentality', q.label) || q.label} -- your focus` : q.label, { mental: q.key, q: q.label }, isF ? 1 : 6)
    }
    // Technical / Tactical focus (from the focus and its option) -- in the day
    if (myFocus.technique && !(todaysTechniques || []).some(t => sameQ(t.category, myFocus.technique)))
      add('focus:technique', 'technique', '🎯', `Got 3 minutes? ${mySub('technique', myFocus.technique) || myFocus.technique} (${myFocus.technique})`, { tech: myFocus.technique, q: myFocus.technique }, 1)
    if (myFocus.tactical) {
      const va = /^video analysis$/i.test(myFocus.tactical)
      const done = va ? isMentalityQComplete('videoAnalysis', todaysMentalityLog) : (todaysTactical || []).some(t => sameQ(t.category, myFocus.tactical))
      if (!done) add('focus:tactical', 'tactical', '🎯', `Got 3 minutes on tactics? ${mySub('tactical', myFocus.tactical) || myFocus.tactical}`, { tac: va ? '__videoAnalysis__' : myFocus.tactical, q: va ? 'Video analysis' : myFocus.tactical }, 1)
    }
    // PDP set for today, MTP this month
    try { const dayName = new Date().toLocaleDateString('en-GB', { weekday: 'long' }); for (const it of getScheduledItemsForDay(dayName).filter(x => !x.completed).slice(0, 3)) add(`pdp:${it.item || it.text}`, 'pdp', '📝', `PDP: ${it.text || it.note_text || it.label || ''}`, { tab: 'pdp' }, 2) } catch { /* */ }
    try { const all = [...(tptData.kickboxing || []), ...(tptData.boxing || [])]; if (!all.some(r => String(r.assessed_at || '').slice(0, 7) === today.slice(0, 7))) add('mtp', 'mtp', '📋', 'Fill in your MTP form this month', { mtp: true }, 4) } catch { /* */ }
    if (activeCheckIn?.attended_at && (Date.now() - new Date(activeCheckIn.attended_at)) > 150 * 60000) add('checkout', 'checkout', '⚖️', 'Check out of your class (weigh-out points)', {}, 1)
    return out
  }
  const SLOT_SECS = [
    { key: 'foundation', label: 'Foundation', colour: '#C93BFF' }, { key: 'mentality', label: 'Mentality', colour: '#22B14C' },
    { key: 'technical', label: 'Technical', colour: '#2F6BFF' }, { key: 'tactical', label: 'Tactical', colour: '#FF2A2A' },
    { key: 'physical', label: 'Physical', colour: '#E6B800' }, { key: 'pdp', label: 'PDP & MTP', colour: '#F5C542' }, { key: 'other', label: 'Class', colour: '#C9CED6' },
  ]
  const slotSecOf = id => /^wb:/.test(id) ? 'foundation' : /^m:/.test(id) ? 'mentality' : id === 'focus:technique' ? 'technical' : id === 'focus:tactical' ? 'tactical'
    : /^phys:|^focus:physical$|^tests$/.test(id) ? 'physical' : /^pdp:|^mtp$/.test(id) ? 'pdp' : 'other'
  function SlotTasksCard() {
    if (!remindersOn || !student) return null
    const cur = currentSlot(notifyPrefs); if (!cur) return null
    const today = new Date().toISOString().split('T')[0]
    let gone = []; try { gone = JSON.parse(localStorage.getItem('kc-slot-dismiss') || '{}')[today] || [] } catch { /* */ }
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
    const reached = new Set(SLOTS.filter(s => !notifyPrefs.off[s.key] && toMin(notifyPrefs.times[s.key]) <= nowMin).map(s => s.key))
    const tasks = buildSlotTasks().filter(t => reached.has(t.slot) && !gone.includes(t.id))
      .sort((a, b) => (a.slot === cur ? 0 : 1) - (b.slot === cur ? 0 : 1) || a.prio - b.prio)
    if (!tasks.length) return null
    const S = SLOTS.find(s => s.key === cur)
    const dismiss = id => { try { const all = JSON.parse(localStorage.getItem('kc-slot-dismiss') || '{}'); localStorage.setItem('kc-slot-dismiss', JSON.stringify({ [today]: [...(all[today] || []), id] })) } catch { /* */ } setSlotDismissTick(x => x + 1) }
    const row = (t, first) => (
      <div key={t.id} style={{ padding: first ? 0 : '8px 0 0', borderTop: first ? 'none' : '1px solid #2A3138', marginTop: first ? 0 : 8 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: first ? 15 : 13 }}>
          <span style={{ fontSize: first ? 20 : 16 }}><AppEmoji e={t.icon} /></span>
          <span style={{ flex: 1 }}>{t.text}{t.slot !== cur && <small style={{ display: 'block', fontSize: 10, color: '#9A9A9A' }}>from {SLOTS.find(s => s.key === t.slot)?.label.toLowerCase()}</small>}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
          <button type="button" className="btn btn-sm neon-save" style={{ flex: 1, justifyContent: 'center' }} onClick={() => openSlotTask(t)}>✓ DO IT</button>
          <button type="button" className="btn btn-sm neon-opt" style={{ flex: 1, justifyContent: 'center' }} onClick={() => dismiss(t.id)}>NOT NOW</button>
          <button type="button" className="btn btn-sm neon-opt" aria-label="Move to another time" onClick={() => setSlotMoveFor(m => m === t.id ? null : t.id)}>⏰</button>
        </div>
        {slotMoveFor === t.id && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {SLOTS.map(sl => <button key={sl.key} type="button" className="btn btn-sm" style={{ borderColor: sl.key === t.slot ? '#F5C542' : undefined }}
              onClick={async () => { await saveNotify({ moved: { ...notifyPrefs.moved, [t.id]: sl.key } }); setSlotMoveFor(null); flashSaved(`⏰ Moved to ${sl.label.toLowerCase()} (${notifyPrefs.times[sl.key]})`) }}><AppEmoji e={sl.icon} /> {sl.label} {notifyPrefs.times[sl.key]}</button>)}
          </div>
        )}
      </div>
    )
    return (
      <div className="card" style={{ marginBottom: 12, padding: 14, border: '1.5px solid #F5C542', boxShadow: '0 0 12px #F5C54233', background: '#14181C' }} data-tick={slotDismissTick}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: slotShowAll ? 10 : 0 }}>
          <b role="button" tabIndex={0} onClick={() => setSlotShowAll(v => !v)} style={{ cursor: 'pointer', flex: 1, fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 18, letterSpacing: 1, textTransform: 'uppercase', color: '#F5C542' }}><AppEmoji e={S.icon} /> {S.label} · {tasks.length} to do <span style={{ fontSize: 12, color: '#9A9A9A', fontStyle: 'normal' }}>{slotShowAll ? '▲' : '▼'}</span></b>
          <button type="button" className="btn btn-sm neon-opt" aria-label="Reminder times" onClick={() => { setAppSettingsOpen(true); setTimeout(() => document.querySelector('.kc-app-settings')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150) }}>⚙</button>
        </div>
        {/* starts folded: tap the title for the sections, tap a section for its tasks (one open at a time) */}
        {slotShowAll && SLOT_SECS.map(sec => {
          const list = tasks.filter(t => slotSecOf(t.id) === sec.key); if (!list.length) return null
          const open = slotOpenSec === sec.key
          return (
            <div key={sec.key} style={{ borderTop: '1px solid #2A3138', padding: '10px 0 0', marginTop: 10 }}>
              <button type="button" onClick={() => setSlotOpenSec(o => o === sec.key ? null : sec.key)}
                style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, width: '100%', fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 16, letterSpacing: 1, textTransform: 'uppercase', color: sec.colour }}>
                <span style={{ flex: 1 }}>{sec.label} · {list.length}</span>
                <span style={{ fontSize: 12, color: '#9A9A9A', fontStyle: 'normal' }}>{open ? '▲' : '▼'}</span>
              </button>
              {open && <div style={{ marginTop: 10 }}>{list.map((t, i) => row(t, i === 0))}</div>}
            </div>
          )
        })}
      </div>
    )
  }
  async function setMyFocus(sec, label) {
    if (!student) return
    const cur = apData?.pdp_notes || {}
    const allF = { ...(cur.__focus || {}) }
    allF[focusMonth] = { ...(allF[focusMonth] || {}), [sec]: label }
    if (allF[focusMonth][`${sec}__sub`] && !sameQ(cur.__focus?.[focusMonth]?.[sec] || '', label)) delete allF[focusMonth][`${sec}__sub`]
    const updated = { ...cur, __focus: allF }
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    if (error) { alert('Could not save your focus: ' + error.message); return }
    setApData(prev => ({ ...(prev || {}), pdp_notes: updated }))
    awardHousePoints('f2f_question', `Monthly focus set: ${label}`)
  }

  // Added questions (Settings -> Questions / ➕ Create question from a PDP note): tap to log 'done today' -- act like preset ones
  function AddedQuestions({ sec }) {
    const list = qCustom(qcfg, sec)
    if (!list.length) return null
    const today = new Date().toISOString().split('T')[0]
    const todaySess = sessions.find(x => x.session_date === today) || {}
    const cls = { physical: 'physical', technique: 'technical', tactical: 'tactical', mentality: 'mentality', wellbeing: 'foundation' }[sec]
    return (
      <div className="neon-qgrid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 10 }}>
        {list.map(q => {
          const label = q.label, k = `${sec}::${label}`, done = !!(todaySess.custom_q || {})[k]
          const linked = pdpInfo(sec, `custom:${q.key}`).links.length > 0
          return (
            <button key={q.key} type="button" className={`neon-q neon-q-${cls}${done ? ' is-done' : ''}${fq(sec, label)}`}
              onClick={async () => {
                const next = { ...(todaySess.custom_q || {}) }
                if (done) delete next[k]; else next[k] = true
                await savePhysicalField('custom_q', next)
                if (!done && (sec === 'physical' ? physicalWithinTarget(label) : !isGreyedQ(sec, label))) awardHousePoints('f2f_question', label)
              }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', textAlign: 'center', lineHeight: 1.2 }}>{label}{done ? ' ✓' : ''}</span>
              <QuestionProgressBarsVertical sectionKey={sec} questionLabel={label} />
              {linked && <em className="neon-pdp-chip" aria-label="Linked to PDP">PDP</em>}
            </button>
          )
        })}
      </div>
    )
  }
  function FocusPicker({ sec, options, colour }) {
    const opts = options.filter(o => !isAlwaysOn(sec, o))
    if (!opts.length) return null
    const cur = myFocus[sec]
    const monthName = new Date().toLocaleDateString('en-GB', { month: 'long' })
    if (cur) return null   // once locked in, the question card's 🎯 FOCUS tag shows it -- no message box
    if (sec === 'physical') {
      const open = expandedStretchFlow != null && STRETCH_FLOWS[expandedStretchFlow] ? { label: 'Stretch flows', sub: STRETCH_FLOWS[expandedStretchFlow].label }
        : activePhysicalCategory === 'running' ? { label: 'Running', sub: expandedHomeRun && expandedHomeRun !== '__bleep__' ? expandedHomeRun : null }
        : activePhysicalCategory === 'watt_bike' ? { label: 'Watt Bike' }
        : activePhysicalCategory === 'snc' ? { label: 'SnC' }
        : activePhysicalCategory === 'stretch' ? { label: 'Stretch flows' }
        : null
      if (open) return (
        <div role="button" tabIndex={0} className="kc-focus kc-focus-ask" style={{ '--c': colour }}
          onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}
          onClick={async e => { e.stopPropagation(); if (open.sub) await setMySubFocus('physical', open.label, open.sub); else await setMyFocus('physical', open.label); flashSaved(`🎯 ${open.sub || open.label} is your ${monthName} focus`) }}>
          <span>🎯 Set <b>{open.sub || open.label}</b> as your {monthName} focus? <b className="kc-setfocus-tap">Tap to set</b></span>
        </div>
      )
      return <div className="kc-focus" style={{ '--c': colour }}><span>🎯 Pick your <b>{monthName} focus</b> -- open a card to choose it.</span></div>
    }
    return (
      <div className="kc-focus" style={{ '--c': colour }}>
        <span>🎯 Pick your <b>{monthName} focus</b> -- open a question to choose it.</span>
      </div>
    )
  }
  const [ptsAllTime, setPtsAllTime] = useState(false)   // name card: points chip shows this month or all time
  // points earned this month per section (from the points log: the question each award was for)
  useEffect(() => {
    if (!student?.id) return
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
    const lab = {}
    const add = (sec, l) => { if (l) lab[String(l).toLowerCase()] = sec }
    // tactical first so the Mentality question 'Visualisation' (same name as a tactical category) counts as Mentality
    Object.keys(TACTICAL_CATEGORIES).forEach(l => add('tactical', l)); add('tactical', 'Video analysis')
    WELLBEING_QUESTIONS.forEach(q => add('wellbeing', q.label)); MENTALITY_QUESTIONS.forEach(q => add('mentality', q.label))
    TECHNIQUE_STYLES.forEach(st => Object.keys(st.categories || {}).forEach(l => add('technique', l)))
    BODYWEIGHT_GROUPS.forEach(g => add('physical', g.label)); ['Watt bike', 'Running', 'Stretch', 'Stretch flows', 'Bodyweight', 'S&C', 'SnC', 'Other session', 'Tests'].forEach(l => add('physical', l))
    supabase.from('points_log').select('point_type, points_awarded').eq('student_id', student.id).gte('awarded_at', monthStart).then(({ data }) => {
      const out = {}
      for (const r of data || []) {
        const t = String(r.point_type || ''), detail = (t.split(': ').slice(1).join(': ') || '').toLowerCase().replace(/\s#\d+$/, '').replace(/^monthly focus set: /, '')
        let sec = lab[detail] || null
        if (!sec) { const lt = t.toLowerCase(); sec = /mentalit/.test(lt) ? 'mentality' : /tactic/.test(lt) ? 'tactical' : /techni/.test(lt) ? 'technique' : /physical|watt|run|bodyweight|stretch/.test(lt) ? 'physical' : /foundation|wellbeing|sleep|hydration|nutrition/.test(lt) ? 'wellbeing' : null }
        if (sec) out[sec] = (out[sec] || 0) + (r.points_awarded || 0)
      }
      setSectionPts(out)
    }, () => {})
  }, [student?.id, monthHousePoints, student?.individual_points, ptsTick, showTechniqueSection, showTacticalSection, showMentalitySection, showPhysicalSection, showWellbeingSection])   // refresh after each award and when a section opens
  const SectionPoints = ({ sec }) => (
    <span className="neon-sec-pts" title="Points earned in this section this month">{sectionPts[sec] ? `${sectionPts[sec]} PTS` : '0 PTS'}</span>
  )
  // themed pop-up (in place of the browser's confirm box): { title, body, ok, onOk, input?: { placeholder } , info? }
  const [showMyReport, setShowMyReport] = useState(false)   // 📊 my report (shared sections)
  const [kcAsk, setKcAsk] = useState(null)
  const [kcAskText, setKcAskText] = useState('')
  const askKc = a => { setKcAskText(''); setKcAsk(a) }
  const [pdpOpenCol, setPdpOpenCol] = useState({})   // section PDP: which list (Work on / Maintain …) is open
  const qcfg = useQuestionConfig()   // Settings -> Questions (rename / hide / order / added questions)
  const MENTALITY_KEYSET = new Set(MENTALITY_QUESTIONS.map(q => q.key))
  const PDP_COL_ORDER = [['work_on', 'Work on', '#EF9F27'], ['what_to_do', 'To do', '#E24B4A'], ['maintain', 'Maintain', '#1D9E75'], ['notes', 'Notes', '#9A9A9A']]
  function pillarPdpLines(pillar) {
    const area = PDP_AREA_FOR_PILLAR[pillar]
    const notes = pdpForAthlete(apData?.pdp_notes)
    return PDP_COL_ORDER.flatMap(([col, colLabel, colColour]) => (notes[`${area}_${col}`] || [])
      .filter(t => pdpVisibleToAthlete(apData, `${area}_${col}`, t))
      .map(t => ({ sectionKey: `${area}_${col}`, col, colLabel, colColour, text: t, link: pdpLinkForLine(apData, `${area}_${col}`, t), coachOnly: !pdpVisibleToAthlete(apData, `${area}_${col}`, t) })))
  }
  // 🎯 PDP focus: one action per PDP area, chosen for the month and locked in (like the monthly question focus)
  const pdpMonth = () => new Date().toISOString().slice(0, 7)
  const pdpAreaOf = k => String(k).split('::')[0]
  const pdpFocusFor = (doneMap, area) => { const f = (doneMap || {}).__focus__; return f && !f.date ? (f[pdpMonth()] || {})[area] || null : null }
  const pdpDoneKey = (sectionKey, text) => `${sectionKey.replace(/_(notes|maintain|work_on|what_to_do)$/, '')}::${text}`
  async function togglePdpDone(sectionKey, text, note) {
    if (!student) return
    const today = new Date().toISOString().split('T')[0]
    const cur = apData?.pdp_done || {}
    const k = pdpDoneKey(sectionKey, text)
    const dates = cur[k] || []
    const notesAll = { ...(cur.__notes__ || {}) }
    if (dates.includes(today)) notesAll[k] = (notesAll[k] || []).filter(n => n.d !== today)
    else if (note) notesAll[k] = [...(notesAll[k] || []).filter(n => n.d !== today), { d: today, t: note }].slice(-60)
    const updated = { ...cur, [k]: dates.includes(today) ? dates.filter(d => d !== today) : [...dates, today], __notes__: notesAll }
    setApData(a => ({ ...(a || {}), pdp_done: updated }))
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_done: updated }, { onConflict: 'student_id' })
    if (error) { setApData(a => ({ ...(a || {}), pdp_done: cur })); alert('Could not save: ' + error.message + (/pdp_done/.test(error.message) ? ' (run supabase_pdp_links.sql first)' : '')); return }
    // points only for this month's 🎯 focus action (once a day); other PDP actions tick with no points
    if (pdpFocusFor(cur, pdpAreaOf(k)) === k) {
      const detail = pdpAreaOf(k)
      if (dates.includes(today)) revokeHousePoints('pdp_focus', detail)
      else awardHousePoints('pdp_focus', detail)
    }
  }
  // 🎯 Choose this month's PDP focus for an area -- locked in until the end of the month
  async function setPdpFocus(sectionKey, text) {
    if (!student) return
    const today = new Date().toISOString().split('T')[0]
    const cur = apData?.pdp_done || {}
    const k = pdpDoneKey(sectionKey, text)
    const area = pdpAreaOf(k), month = pdpMonth()
    if (pdpFocusFor(cur, area)) return   // locked for the month (a coach can change it)
    const monthName = new Date().toLocaleDateString('en-GB', { month: 'long' })
    const ok = await new Promise(res => askKc({ title: `🎯 ${monthName} PDP focus`, body: <>Make <b style={{ color: PDP_GOLD }}>{text}</b> your {monthName} PDP focus? It's locked in until the end of the month.</>, ok: 'Lock it in', onOk: () => res(true), onCancel: () => res(false) }))
    if (!ok) return
    const all = cur.__focus__ && !cur.__focus__.date ? { ...cur.__focus__ } : {}
    all[month] = { ...(all[month] || {}), [area]: k }
    const updated = { ...cur, __focus__: all }
    setApData(a => ({ ...(a || {}), pdp_done: updated }))
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_done: updated }, { onConflict: 'student_id' })
    if (error) { setApData(a => ({ ...(a || {}), pdp_done: cur })); alert('Could not save: ' + error.message); return }
    if ((cur[k] || []).includes(today)) awardHousePoints('pdp_focus', area)   // already done today -> scores now
  }
  // ✓ PDP done for today: one tick a day, scores a set amount
  async function togglePdpDay() {
    if (!student) return
    const today = new Date().toISOString().split('T')[0]
    const cur = apData?.pdp_done || {}
    const days = Array.isArray(cur.__day__) ? cur.__day__ : []
    const on = days.includes(today)
    // counts only once today's 🎯 focus action has an actual entry (logged with what was done, or its linked question)
    if (!on) {
      const month = pdpMonth(), foci = Object.values(((cur.__focus__ && !cur.__focus__.date) ? cur.__focus__[month] : null) || {})
      if (!foci.length) { askKc({ title: 'Pick your PDP focus first', body: 'Press 🎯 FOCUS on one action -- it locks in for the month. Log it each day with what you did, then PDP done for today counts.', info: true }); return }
      if (!foci.some(fk => (cur[fk] || []).includes(today))) { askKc({ title: 'Log your focus action first', body: <>Tick <b style={{ color: PDP_GOLD }}>{foci[0].split('::').slice(1).join('::')}</b> done today with what you did -- then PDP done for today counts.</>, info: true }); return }
    }
    const updated = { ...cur, __day__: on ? days.filter(d => d !== today) : [...days, today].slice(-120) }
    setApData(a => ({ ...(a || {}), pdp_done: updated }))
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_done: updated }, { onConflict: 'student_id' })
    if (error) { setApData(a => ({ ...(a || {}), pdp_done: cur })); alert('Could not save: ' + error.message); return }
    // points once a day: the first tick earns them; unticking doesn't take them back, and re-ticking can't earn them again
    if (!on) awardHousePoints('pdp_day')
  }
  function openLinkedQuestion(pillar, link) {
    setPillarView(v => ({ ...v, [pillar]: 'questions' }))
    if (!link) return
    if (pillar === 'mentality') setExpandedHomeMentality(link.q)
    if (pillar === 'tactical') setExpandedTacticalCategory(link.q)
    if (pillar === 'technique') setExpandedTechniqueCategory(link.q)
  }
  // A PDP action linked to a question ticks itself done once that question is logged today
  // (DONE TODAY on a linked action takes you to the question to do it)
  useEffect(() => {
    if (!student || !apData) return
    const today = new Date().toISOString().split('T')[0]
    const s = (sessions || []).find(x => x.session_date === today); if (!s) return
    const doneMap = apData?.pdp_done || {}
    for (const pillar of ['mentality', 'tactical', 'technique', 'physical']) {
      for (const l of pillarPdpLines(pillar)) {
        if ((doneMap[pdpDoneKey(l.sectionKey, l.text)] || []).includes(today)) continue
        // 🔗 linked questions: logging any of them ticks it, with that entry as the PDP entry
        const hit = (l.link?.ticks || []).find(t => { try { return questionLogged(t.sec, t.label, s) } catch { return false } })
        if (hit) { togglePdpDone(l.sectionKey, l.text, `Logged ${hit.label}`); return }
        if (!l.link?.q || pillar === 'physical') continue
        const label = pillar === 'mentality' ? (MENTALITY_QUESTIONS.find(q => q.key === l.link.q)?.label || l.link.q)
          : pillar === 'technique' ? String(l.link.q).split('::').pop() : l.link.q === '__videoAnalysis__' ? 'Video analysis' : l.link.q
        const sec = pillar === 'tactical' && l.link.q === '__videoAnalysis__' ? 'mentality' : pillar
        let logged = false; try { logged = questionLogged(sec, label, s) } catch { /* */ }
        if (logged) { togglePdpDone(l.sectionKey, l.text); return }   // one at a time; the next runs after this saves
      }
    }
  }, [sessions, apData?.pdp_done]) // eslint-disable-line react-hooks/exhaustive-deps
  function PillarTabs({ pillar, label, colour }) {
    return null // PDP items now sit in the same list as the questions (gold)
    const n = pillarPdpLines(pillar).length
    const view = pillarView[pillar] || 'questions'
    const tab = (key, text) => (
      <button type="button" aria-pressed={view === key} onClick={() => {
          // pressing the card that's already showing closes the section (PDP goes back to the questions next time)
          if (view === key) {
            const close = { mentality: setShowMentalitySection, tactical: setShowTacticalSection, technique: setShowTechniqueSection, physical: setShowPhysicalSection }[pillar]
            close?.(false); setPillarView(v => ({ ...v, [pillar]: 'questions' })); return
          }
          setPillarView(v => ({ ...v, [pillar]: key }))
        }}
        style={{ flex: 1, height: 40, border: 'none', cursor: 'pointer', clipPath: 'polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)',
          background: view === key ? (key === 'pdp' ? PDP_GOLD : colour) : '#1A1F24', color: view === key ? '#0A0A0A' : '#F2F2F2',
          boxShadow: view === key ? `0 0 12px ${key === 'pdp' ? PDP_GOLD : colour}88` : 'none',
          fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 17, letterSpacing: 1 }}>{text}</button>
    )
    return (
      <div className="neon-pillar-tabs" style={{ display: 'flex', gap: 8, margin: '0 0 10px' }}>
        {tab('questions', label.toUpperCase())}
        {tab('pdp', `PDP${n ? ` ${n}` : ''}`)}
      </div>
    )
  }
  // 🔗 PDP action -> the questions that do it (ticks it when they're logged)
  const [tickLink, setTickLink] = useState(null)   // { sectionKey, text }
  const pdpTickOptions = [
    { sec: 'physical', labels: ['Running', 'Running: Timed Sprints', 'Running: Timed Distance Run', 'Running: Interval', 'Watt Bike', 'Bodyweight', 'SnC', 'Stretch flows', 'Other session'] },
    { sec: 'technique', labels: ['Boxing', 'Kickboxing'] },
    { sec: 'tactical', labels: ['Video analysis', ...Object.keys(TACTICAL_CATEGORIES)] },
    { sec: 'mentality', labels: MENTALITY_QUESTIONS.map(q => q.label).filter(l => !/^video analysis$/i.test(l)) },
    { sec: 'wellbeing', labels: WELLBEING_QUESTIONS.map(q => q.label) },
    { sec: 'test', labels: TEST_CATEGORIES.map(c => c.label) },
  ]
  async function savePdpTicks(sectionKey, text, ticks) {
    const sid = student?.id; if (!sid) return
    const area = sectionKey.replace(/_(notes|maintain|work_on|what_to_do)$/, '')
    const links = { ...(apData?.pdp_links || {}) }
    const k = Object.keys(links).find(kk => kk.startsWith(area + '_') && kk.slice(kk.indexOf('::') + 2) === text) || pdpLinkKey(sectionKey, text)
    const next = { ...(links[k] || {}), ticks }
    if (!ticks.length) delete next.ticks
    if (Object.keys(next).length) links[k] = next; else delete links[k]
    const prev = apData?.pdp_links
    setApData(a => ({ ...(a || {}), pdp_links: links }))
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: sid, pdp_links: links }, { onConflict: 'student_id' })
    if (error) { setApData(a => ({ ...(a || {}), pdp_links: prev })); alert('Could not save the link: ' + error.message) }
  }
  function PillarPdpList({ pillar, pillarLabel, focus = null }) {
    const lines = pillarPdpLines(pillar)
    // the 🎯 focus sits on the same line as the Work on / Maintain blocks (Dec 2026)
    if (!lines.length) return focus ? <div className="kc-focus-inline" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>{focus}</div> : null
    // compact blocks (one per list: Work on / To do / Maintain …) -- press one to see its notes
    const COLS = [['work_on', 'Work on', '#EF9F27'], ['what_to_do', 'To do', '#E24B4A'], ['maintain', 'Maintain', '#1D9E75'], ['notes', 'Notes', '#9A9A9A']]
    const colOf = sk => (COLS.find(([k]) => String(sk).endsWith(k)) || ['other', 'Other', '#666'])
    const groups = []
    for (const l of lines) { const [k, label, colour] = colOf(l.sectionKey); let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, label, colour, n: 0 }); g.n++ }
    groups.sort((a, b) => COLS.findIndex(c => c[0] === a.k) - COLS.findIndex(c => c[0] === b.k))
    const openK = pdpOpenCol[pillar] || null
    const shownLines = lines.filter(l => colOf(l.sectionKey)[0] === openK)
    const blocks = (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {groups.map(g => (
          <button key={g.k} type="button" onClick={() => setPdpOpenCol(o => ({ ...o, [pillar]: o[pillar] === g.k ? null : g.k }))}
            style={{ minWidth: 64, padding: '6px 10px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'center',
              border: `1px solid ${g.colour}`, background: openK === g.k ? g.colour : g.colour + '1f', color: openK === g.k ? '#000' : g.colour }}>
            <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 18, fontWeight: 800, lineHeight: 1 }}>{g.n}</div>
            <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 1, marginTop: 2 }}>{g.label.toUpperCase()} {openK === g.k ? '▲' : '▼'}</div>
          </button>
        ))}
      </div>
    )
    const today = new Date().toISOString().split('T')[0]
    return (
      <div className="neon-pdp-list" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
        {tickLink && lines.some(x => x.sectionKey === tickLink.sectionKey && x.text === tickLink.text) && <PdpTickLinker text={tickLink.text} options={pdpTickOptions}
          current={(lines.find(x => x.sectionKey === tickLink.sectionKey && x.text === tickLink.text)?.link?.ticks) || []}
          onClose={() => setTickLink(null)} onSave={t => { const tl = tickLink; setTickLink(null); savePdpTicks(tl.sectionKey, tl.text, t) }} />}
        {(() => {
          const dayDone = (apData?.pdp_done?.__day__ || []).includes(today)
          const areaKey = lines[0] ? pdpAreaOf(pdpDoneKey(lines[0].sectionKey, lines[0].text)) : null
          const focusKey = areaKey ? pdpFocusFor(apData?.pdp_done, areaKey) : null
          const focusText = focusKey ? focusKey.split('::').slice(1).join('::') : null
          const monthName = new Date().toLocaleDateString('en-GB', { month: 'long' })
          // the PDP done button only shows in a section that HAS its 🎯 focus action set (Dec 2026) -- otherwise just how to pick one
          if (!focusText) return (
            <div style={{ fontSize: 11, color: '#9A9A9A', lineHeight: 1.35, padding: '2px 2px 0' }}>
              🎯 No {pillarLabel} PDP focus set for {monthName} -- open a list below and press 🎯 FOCUS on one action to lock it in (+{athleteHousePoints.pdp_focus ?? 5} a day when ticked).
            </div>
          )
          return (
            <div style={{ padding: '10px 12px', borderRadius: 6, background: '#14181C', border: `1px solid ${dayDone ? '#22B14C' : PDP_GOLD}` }}>
              <button type="button" onClick={togglePdpDay}
                style={{ width: '100%', height: 40, border: 'none', cursor: 'pointer', clipPath: 'polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%)', background: dayDone ? '#22B14C' : PDP_GOLD, color: '#0A0A0A', fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 16, letterSpacing: 1 }}>
                {dayDone ? `✓ PDP DONE FOR TODAY (+${athleteHousePoints.pdp_day ?? 5})` : `PDP DONE FOR TODAY · +${athleteHousePoints.pdp_day ?? 5}`}
              </button>
              <div style={{ fontSize: 11, color: '#9A9A9A', marginTop: 6, lineHeight: 1.35 }}>
                {focusText
                  ? <>🎯 <b style={{ color: PDP_GOLD }}>{monthName} focus: {focusText}</b> — locked for the month. Tick it done for +{athleteHousePoints.pdp_focus ?? 5} each day. Other actions still tick, without points.</>
                  : <>🎯 Pick your <b style={{ color: PDP_GOLD }}>{monthName} PDP focus</b> — press 🎯 FOCUS on one action. It locks in for the month; ticking it done scores +{athleteHousePoints.pdp_focus ?? 5} a day.</>}
              </div>
            </div>
          )
        })()}
        <div className="kc-focus-inline" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {blocks}
          {focus}
        </div>
        {shownLines.map(l => {
          const dates = (apData?.pdp_done || {})[pdpDoneKey(l.sectionKey, l.text)] || []
          const doneToday = dates.includes(today)
          const myKey = pdpDoneKey(l.sectionKey, l.text)
          const areaFocus = pdpFocusFor(apData?.pdp_done, pdpAreaOf(myKey))
          const isFocus = areaFocus === myKey
          const linkName = l.link?.pillar ? (l.link.item || (l.link.q || '').split('::').pop().replace(/^(run|watt|bw):/, '')) : null
          return (
            <div key={l.sectionKey + l.text} style={{ padding: '10px 12px', borderRadius: 6, background: '#1A1F24',
              border: `${isFocus ? 2 : 1}px solid ${doneToday ? '#22B14C' : (isFocus || linkName ? PDP_GOLD : '#2A3138')}`, boxShadow: doneToday ? '0 0 8px rgba(34,177,76,0.45)' : (linkName ? `0 0 8px ${PDP_GOLD}44` : 'none') }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 8, letterSpacing: 1.5, color: l.colColour }}>{l.colLabel.toUpperCase()}</span>
                {l.coachOnly && <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 7, letterSpacing: 1, color: '#9A9A9A' }}>COACH ONLY</span>}
                {linkName && <button type="button" onClick={() => openLinkedQuestion(pillar, l.link)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: PDP_GOLD, fontSize: 11, cursor: 'pointer', padding: 0 }}>★ {linkName} ›</button>}
                <button type="button" onClick={() => setTickLink({ sectionKey: l.sectionKey, text: l.text })} title="Link to the questions that do this"
                  style={{ marginLeft: linkName ? 6 : 'auto', background: 'none', border: `1px solid ${l.link?.ticks?.length ? PDP_GOLD : '#3A4148'}`, borderRadius: 10, color: l.link?.ticks?.length ? PDP_GOLD : '#9A9A9A', fontSize: 11, cursor: 'pointer', padding: '1px 8px' }}>🔗 {l.link?.ticks?.length ? 'Linked' : 'Link'}</button>
              </div>
              <div style={{ fontSize: 14, lineHeight: 1.35, color: '#F2F2F2', marginBottom: 8 }}>{l.text}</div>
              <PdpTickChips ticks={l.link?.ticks} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => {
                    // linked to a question: go and do it there (this ticks itself when it's logged)
                    if (linkName && !doneToday) { openLinkedQuestion(pillar, l.link); setTimeout(() => document.querySelector('.neon-home .neon-q.is-active, .neon-home .neon-qpanel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400); return }
                    if (doneToday) { togglePdpDone(l.sectionKey, l.text); return }
                    askKc({ title: `✓ ${l.text}`, body: 'What did you do today for this? It only counts with an entry.', ok: isFocus ? `Save · +${athleteHousePoints.pdp_focus ?? 5}` : 'Save', input: { placeholder: 'e.g. 20 min steady run, HR 150' },
                      onOk: note => togglePdpDone(l.sectionKey, l.text, note) })
                  }}
                  style={{ height: 32, padding: '0 14px', border: 'none', cursor: 'pointer', clipPath: 'polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%)', background: doneToday ? '#22B14C' : '#2A3138', color: doneToday ? '#0A0A0A' : '#F2F2F2', fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 14, letterSpacing: 1 }}>
                  {doneToday ? '✓ DONE TODAY' : linkName ? 'DO IT ›' : 'DONE TODAY'}{isFocus ? ` · +${athleteHousePoints.pdp_focus ?? 5}` : ''}
                </button>
                {(isFocus || !areaFocus) && <button type="button" onClick={() => setPdpFocus(l.sectionKey, l.text)} disabled={isFocus}
                  style={{ height: 32, padding: '0 12px', border: `1px solid ${PDP_GOLD}`, cursor: isFocus ? 'default' : 'pointer', clipPath: 'polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%)', background: isFocus ? PDP_GOLD : 'transparent', color: isFocus ? '#0A0A0A' : PDP_GOLD, fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 13, letterSpacing: 1 }}>
                  {isFocus ? '🎯 MONTH FOCUS' : '🎯 FOCUS'}
                </button>}
                <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 10, color: dates.length ? '#22B14C' : '#666' }}>{dates.length}× done</span>
                
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  // --- Undo after a clear / remove ------------------------------------------
  // Any save that takes something away (Clear, ✕ Remove, Remove effort, × on
  // an entry, Reset) shows "Cleared … · UNDO" for 8 seconds. Undo saves back
  // exactly what was there (through the normal save, so progress and house
  // points follow).
  const [undoOffer, setUndoOffer] = useState(null)
  const undoTimerRef = useRef(null)
  function offerUndo(label, restore) {
    clearTimeout(undoTimerRef.current)
    setUndoOffer({ id: Date.now(), label, restore })
    undoTimerRef.current = setTimeout(() => setUndoOffer(null), 8000)
  }
  function undoWeight(v) {
    if (v == null || v === '' || v === false || v === 0 || v === '0') return 0
    if (Array.isArray(v)) return v.filter(x => undoWeight(x) > 0).length
    if (typeof v === 'object') return Object.entries(v).filter(([k]) => k !== 'source' && k !== 'wearable_id' && k !== 'targetPreset').reduce((n, [, x]) => n + (undoWeight(x) > 0 ? 1 : 0), 0) + (Array.isArray(v.entries) ? Math.max(0, v.entries.length - 1) : 0)
    return 1
  }
  const UNDO_FIELD_LABELS = { running: 'Running', watt_bike: 'Watt bike', bodyweight: 'Bodyweight', snc: 'S&C', stretch_flows: 'Stretch flow', tactical: 'Tactical', techniques: 'Techniques', other_session: 'Other session' }
  function UndoBar() {
    if (!undoOffer) return null
    return (
      <div role="status" style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', zIndex: 450, maxWidth: 520, margin: '0 auto',
        display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px 10px 16px', borderRadius: 8, background: '#111518', border: '1px solid #2A3138', boxShadow: '0 6px 20px rgba(0,0,0,0.5)', color: '#F2F2F2' }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14 }}>Cleared {undoOffer.label}</span>
        <button type="button" onClick={() => { const r = undoOffer.restore; clearTimeout(undoTimerRef.current); setUndoOffer(null); r() }}
          style={{ height: 36, padding: '0 16px', border: 'none', cursor: 'pointer', borderRadius: 4, background: '#F5C542', color: '#0A0A0A', fontFamily: 'Orbitron, sans-serif', fontWeight: 700, fontSize: 12, letterSpacing: 2 }}>UNDO</button>
        <button type="button" aria-label="Dismiss" onClick={() => { clearTimeout(undoTimerRef.current); setUndoOffer(null) }}
          style={{ background: 'none', border: 'none', color: '#9A9A9A', fontSize: 18, cursor: 'pointer', padding: '0 4px' }}>✕</button>
      </div>
    )
  }

  // --- VIEW: history graph + entries for a section or one question -------
  // Read-only: builds everything from saved sessions (today = live state),
  // never writes anything.
  const [historyView, setHistoryView] = useState(null) // { sectionKey, q, label, colour }
  const [historyRange, setHistoryRange] = useState('month')
  const [historyOpenDay, setHistoryOpenDay] = useState(null)

  // press a day in VIEW -> exactly what was done: each entry, its option, note and time
  function historyDetailForSession(view, s) {
    const { sectionKey, q } = view
    const out = []
    const tm = e => { const t = e?.at || e?.logged_at || e?.time; if (!t) return ''; const d = new Date(t); return isNaN(d) ? '' : ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }
    const ql = e => e?.quickLogged && !String(e?.note || '').trim() ? ' · quick log' : ''
    const push = (title, sub, note) => out.push({ title, sub, note })
    if (sectionKey === 'technique') {
      const [style, cat] = q ? q.split('::') : []
      for (const t of (Array.isArray(s.techniques) ? s.techniques : [])) if (!q || (t.style === style && t.category === cat)) push(t.technique || 'Logged', `${t.style || ''}${t.category ? ` · ${t.category}` : ''}${tm(t)}${ql(t)}`, t.note)
    } else if (sectionKey === 'tactical' && q !== '__videoAnalysis__') {
      for (const t of (Array.isArray(s.tactical) ? s.tactical : [])) if (!q || t.category === q) push(t.item || 'Logged', `${t.category || ''}${tm(t)}${ql(t)}`, t.note)
      if (!q) for (const e of (s.mentality_log?.videoAnalysis?.entries || [])) push(e.type || 'Video analysis', `Video analysis${e.duration ? ` · ${e.duration} min` : ''}${tm(e)}${ql(e)}`, e.note)
    } else if (sectionKey === 'mentality' || (sectionKey === 'tactical' && q === '__videoAnalysis__')) {
      const keys = q ? [q === '__videoAnalysis__' ? 'videoAnalysis' : q] : MENTALITY_QUESTIONS.map(x => x.key)
      for (const k of keys) {
        const d = s.mentality_log?.[k]; if (!d) continue
        const label = MENTALITY_QUESTIONS.find(x => x.key === k)?.label || 'Video analysis'
        if (Array.isArray(d.entries)) d.entries.forEach(e => push(e.type || e.item || label, `${label}${e.duration ? ` · ${e.duration} min` : ''}${tm(e)}${ql(e)}`, e.note))
        else if (k === 'coachability') { const yes = Object.values(d).filter(v => v === true).length, no = Object.values(d).filter(v => v === false).length; if (yes + no) push(label, `${yes} yes · ${no} no`) }
        else if (d.count) push(label, `${d.count}×${d.quick ? ` (${d.quick} quick log)` : ''}`, d.notes)
      }
    } else if (sectionKey === 'wellbeing') {
      for (const wq of WELLBEING_QUESTIONS) {
        if (q && wq.key !== q) continue
        const r = historyForSession({ sectionKey: 'wellbeing', q: wq.key }, s)
        if (r.value) push(wq.label, `${r.lines.filter(l => l !== (s.wellbeing?.[wq.key]?.notes)).join(' · ')}${s.wellbeing?.[wq.key]?.quickLogged ? ' · quick log' : ''}`, s.wellbeing?.[wq.key]?.privateJournal ? '' : s.wellbeing?.[wq.key]?.notes)
      }
    } else if (sectionKey === 'physical') {
      for (const e of toEntries(s.running)) push(`Run · ${e.category || ''}`, [e.distance && `${e.distance}${/km|m$/.test(e.distance) ? '' : ' km'}`, e.time, e.rounds && `${e.rounds} rounds`, e.hrr && `HRR ${e.hrr}`].filter(Boolean).join(' · ') + tm(e), e.note)
      for (const e of toEntries(s.watt_bike)) push(`Watt bike${e.type ? ` · ${e.type}` : ''}`, [e.watts && `${e.watts} W`, e.distance, e.time].filter(Boolean).join(' · ') + tm(e), e.note)
      for (const e of toEntries(s.bodyweight)) push(e.exercise || e.group || 'Bodyweight', [e.reps && `${e.reps} reps`, e.sets && `${Array.isArray(e.sets) ? e.sets.length : e.sets} sets`, e.time].filter(Boolean).join(' · ') + tm(e), e.note)
      for (const f of (Array.isArray(s.stretch_flows) ? s.stretch_flows : [s.stretch_flows]).filter(Boolean)) push('Stretch flow', typeof f === 'string' ? f : (f.label || f.name || ''))
      for (const e of toEntries(s.snc)) push(`SnC${e.routine ? ` · ${e.routine}` : ''}`, Array.isArray(e.sets) ? `${e.sets.length} sets` : '', e.description)
      if (s.other_session) push('Other session', typeof s.other_session === 'string' ? s.other_session : (s.other_session.type || s.other_session.name || ''), s.other_session.notes)
    }
    return out
  }

  function historySessions() {
    const todayStr = new Date().toISOString().split('T')[0]
    const list = (sessions || []).filter(s => s.session_date !== todayStr)
    const saved = (sessions || []).find(s => s.session_date === todayStr) || {}
    list.push({ ...saved, session_date: todayStr, mentality_log: todaysMentalityLog, wellbeing: todaysWellbeing, tactical: todaysTactical, techniques: todaysTechniques })
    return list
  }

  const HISTORY_WB_METRIC = { hydration: ['total', 'L'], outdoors: ['totalMinutes', 'min'], talk: ['count', ''], sleep: ['hours', 'h'], creative: ['count', ''], productivity: ['count', ''], journal: ['count', ''] }

  // -> { value, lines[] } for one session; value 0 = nothing logged that day
  function historyForSession(view, s) {
    const { sectionKey, q } = view
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
    if (!q) {
      const value = sectionKey === 'physical' ? countSectionDoneForDay('physical', s, false) : countSectionDoneForDay(sectionKey, s, false)
      const lines = []
      if (sectionKey === 'mentality') MENTALITY_QUESTIONS.forEach(mq => { if (mq.key !== 'alterEgo' && isMentalityQComplete(mq.key, s.mentality_log)) lines.push(mq.label) })
      if (sectionKey === 'wellbeing') WELLBEING_QUESTIONS.forEach(wq => { if (isWellbeingQComplete(wq.key, s.wellbeing || {})) lines.push(wq.label) })
      if (sectionKey === 'tactical') {
        if (isMentalityQComplete('videoAnalysis', s.mentality_log)) lines.push('Video Analysis')
        const by = {}; (Array.isArray(s.tactical) ? s.tactical : []).forEach(t => { by[t.category] = (by[t.category] || 0) + 1 })
        Object.entries(by).forEach(([c, n]) => lines.push(`${c} (${n})`))
      }
      if (sectionKey === 'technique') {
        const by = {}; (Array.isArray(s.techniques) ? s.techniques : []).forEach(t => { const k = `${t.style} · ${t.category}`; by[k] = (by[k] || 0) + 1 })
        Object.entries(by).forEach(([c, n]) => lines.push(`${c} (${n})`))
      }
      if (sectionKey === 'physical') {
        const add = (label, n) => { if (n) lines.push(`${label}${n > 1 ? ` ×${n}` : ''}`) }
        add('Running', toEntries(s.running).length); add('Watt bike', toEntries(s.watt_bike).length); add('Bodyweight', toEntries(s.bodyweight).length)
        if (Array.isArray(s.stretch_flows) ? s.stretch_flows.some(Boolean) : !!s.stretch_flows) lines.push('Stretch flows')
        add('S&C', s.snc ? toEntries(s.snc).length || 1 : 0); add('Other session', s.other_session ? toEntries(s.other_session).length || 1 : 0)
      }
      return { value, lines }
    }
    if (sectionKey === 'mentality') {
      const d = s.mentality_log?.[q]
      if (!d) return { value: 0, lines: [] }
      if (Array.isArray(d.entries)) return { value: d.entries.length, lines: d.entries.map(e => `${e.type}${e.duration ? ` · ${e.duration} min` : ''}`) }
      if (q === 'coachability') {
        const yes = Object.values(d).filter(v => v === true).length, no = Object.values(d).filter(v => v === false).length
        return { value: yes + no ? 1 : 0, lines: yes + no ? [`${yes} yes · ${no} no`] : [] }
      }
      const n = d.count || 0
      return { value: n, lines: n ? [plural(n, 'time'), ...(d.notes ? [d.notes] : [])] : [] }
    }
    if (sectionKey === 'wellbeing') {
      const d = (s.wellbeing || {})[q]
      if (!d || !isWellbeingQComplete(q, s.wellbeing || {})) return { value: 0, lines: [] }
      const m = HISTORY_WB_METRIC[q]
      const value = m ? (parseFloat(d[m[0]]) || 0) : 1
      const lines = []
      if (m && value) lines.push(`${value}${m[1] ? ` ${m[1]}` : ''}`)
      if (q === 'sleep' && d.efficiency) lines.push(`Efficiency ${d.efficiency}`)
      if (q === 'nutrition') { if (d.quality) lines.push(`Quality: ${d.quality}`); if (d.coffee) lines.push(`Coffee ×${d.coffee}`) }
      if (q === 'screenFree') lines.push((d.hours || d.custom || 'Logged') + (d.screenTime ? ` · 📱 ${d.screenTime} screen time` : ''))
      if (d.notes && !(q === 'journal' && (d.privateJournal || false))) lines.push(d.notes)
      return { value: value || 1, lines: lines.length ? lines : ['Logged'] }
    }
    if (sectionKey === 'tactical') {
      const items = (Array.isArray(s.tactical) ? s.tactical : []).filter(t => t.category === q)
      return { value: items.length, lines: items.map(t => t.note ? `${t.item} — ${t.note}` : t.item) }
    }
    if (sectionKey === 'technique') {
      const [style, cat] = q.split('::')
      const items = (Array.isArray(s.techniques) ? s.techniques : []).filter(t => t.style === style && t.category === cat)
      return { value: items.length, lines: items.map(t => t.note ? `${t.technique} — ${t.note}` : t.technique) }
    }
    return { value: 0, lines: [] }
  }

  // Small VIEW pill that sits inside an OPEN pillar's header, beside the title.
  // A <span role="button"> (the header itself is a <button>), so tapping it
  // opens the history sheet without closing the section.
  function HeaderViewPill({ view }) {
    const open = e => { e.stopPropagation(); e.preventDefault(); setHistoryRange('month'); setHistoryView(view) }
    return (
      <span role="button" tabIndex={0} className="neon-view-pill" aria-label={`View ${view.label} history`}
        onClick={open} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') open(e) }}
        style={{ '--pill': view.colour }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 20h18M5 16l4-5 4 3 6-8" /></svg>
        VIEW
      </span>
    )
  }

  function HistoryViewButton({ view, style }) {
    return (
      <button type="button" className="btn btn-sm neon-view-btn" onClick={e => { e.stopPropagation(); setHistoryRange('month'); setHistoryView(view) }}
        style={{ fontSize: 11, ...style }}>📈 View</button>
    )
  }

  function HistoryViewModal() {
    if (!historyView) return null
    const colour = historyView.colour || '#22B14C'
    const now = new Date()
    const todayStr = now.toISOString().split('T')[0]
    const days = { week: 7, month: 30, quarter: 91, year: 365 }[historyRange] || 30
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1), 12)
    const startStr = startDate.toISOString().split('T')[0]
    const rows = historySessions().filter(s => s.session_date >= startStr && s.session_date <= todayStr)
      .map(s => ({ date: s.session_date, ...historyForSession(historyView, s) }))
    const byDate = Object.fromEntries(rows.map(r => [r.date, r]))
    // daily buckets for <= 1 month, weekly buckets beyond
    const weekly = days > 31
    const buckets = []
    for (let i = 0; i < days; i++) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i, 12)
      const ds = d.toISOString().split('T')[0]
      const v = byDate[ds]?.value || 0
      if (!weekly || i % 7 === 0) buckets.push({ date: ds, value: v })
      else buckets[buckets.length - 1].value += v
    }
    const max = Math.max(1, ...buckets.map(b => b.value))
    const total = rows.reduce((n, r) => n + (r.value || 0), 0)
    const activeDays = rows.filter(r => r.value > 0).length
    const entries = rows.filter(r => r.value > 0).sort((a, b) => b.date.localeCompare(a.date))
    const W = 320, H = 120, bw = W / buckets.length
    const fmtD = ds => new Date(ds + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    return (
      <div role="dialog" aria-modal="true" aria-label={`${historyView.label} history`} onClick={() => setHistoryView(null)}
        style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
        <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 640, maxHeight: 'calc(var(--kc-vh, 1vh) * 80)', overflowY: 'auto', boxSizing: 'border-box',
          padding: '16px 16px 20px', borderRadius: 14, background: '#111518', border: `1px solid ${colour}`, boxShadow: `0 -6px 24px ${colour}55`, color: '#F2F2F2' }}>
          {/* the whole title bar closes the card too, not just the ✕ */}
          <div role="button" tabIndex={0} title="Close" onClick={() => setHistoryView(null)} onKeyDown={e => { if (e.key === 'Enter') setHistoryView(null) }}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10, cursor: 'pointer', minHeight: 44 }}>
            <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 24, letterSpacing: 1, lineHeight: 1, color: colour, textTransform: 'uppercase' }}>{historyView.label}</div>
            <button type="button" aria-label="Close" onClick={() => setHistoryView(null)} style={{ background: 'none', border: 'none', color: '#9A9A9A', fontSize: 22, cursor: 'pointer', padding: '4px 8px' }}>✕</button>
          </div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {[['week', '7 days'], ['month', '30 days'], ['quarter', '3 months'], ['year', '12 months']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setHistoryRange(k)} aria-pressed={historyRange === k}
                style={{ flex: 1, height: 32, border: 'none', cursor: 'pointer', clipPath: 'polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%)',
                  background: historyRange === k ? colour : '#2A3138', color: historyRange === k ? '#0A0A0A' : '#F2F2F2', fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 14, letterSpacing: 1 }}>{l.toUpperCase()}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 16, marginBottom: 8, fontFamily: 'Orbitron, sans-serif', fontSize: 10, letterSpacing: 1, color: '#9A9A9A' }}>
            <span>TOTAL <b style={{ color: colour, fontSize: 14 }}>{Math.round(total * 100) / 100}</b></span>
            <span>ACTIVE DAYS <b style={{ color: colour, fontSize: 14 }}>{activeDays}</b></span>
          </div>
          <svg viewBox={`0 0 ${W} ${H + 18}`} width="100%" style={{ display: 'block', marginBottom: 14 }} role="img" aria-label={`${historyView.label}: ${total} over ${days} days`}>
            <line x1="0" x2={W} y1={H} y2={H} stroke="rgba(255,255,255,0.15)" />
            <text x="0" y="10" fontSize="9" fill="#9A9A9A" fontFamily="Orbitron, sans-serif">{Math.round(max * 100) / 100}</text>
            {buckets.map((b, i) => {
              const h = (b.value / max) * (H - 16)
              return <rect key={b.date} x={i * bw + bw * 0.15} y={H - h} width={Math.max(1, bw * 0.7)} height={h} rx={Math.min(3, bw * 0.3)} fill={colour} opacity={b.date === todayStr ? 1 : 0.8}><title>{`${weekly ? 'Week of ' : ''}${fmtD(b.date)}: ${b.value}`}</title></rect>
            })}
            <text x="0" y={H + 14} fontSize="9" fill="#9A9A9A" fontFamily="Orbitron, sans-serif">{fmtD(startStr)}</text>
            <text x={W} y={H + 14} fontSize="9" fill="#9A9A9A" fontFamily="Orbitron, sans-serif" textAnchor="end">TODAY</text>
          </svg>
          <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 9, letterSpacing: 2, color: '#9A9A9A', marginBottom: 8 }}>ENTRIES ({entries.length})</div>
          {entries.length === 0 ? (
            <p style={{ fontSize: 13, color: '#9A9A9A' }}>Nothing logged in this period.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {entries.map(r => {
                const open = historyOpenDay === r.date
                const detail = open ? historyDetailForSession(historyView, historySessions().find(x => x.session_date === r.date) || {}) : []
                return (
                  <div key={r.date} role="button" tabIndex={0} onClick={() => setHistoryOpenDay(d => d === r.date ? null : r.date)}
                    style={{ padding: '8px 10px', borderRadius: 6, background: '#1A1F24', borderLeft: `3px solid ${colour}`, cursor: 'pointer' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>{new Date(r.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 11, color: colour }}>{Math.round(r.value * 100) / 100} <span style={{ color: '#9A9A9A' }}>{open ? '▲' : '▼'}</span></span>
                    </div>
                    {!open && r.lines.map((l, i) => <div key={i} style={{ fontSize: 12, color: '#CFCFCF', lineHeight: 1.4 }}>{l}</div>)}
                    {open && (detail.length ? detail.map((d, i) => (
                      <div key={i} style={{ padding: '6px 0', borderTop: i ? '1px solid #2A3138' : 'none' }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#F2F2F2' }}>{d.title}</div>
                        {d.sub && <div style={{ fontSize: 11, color: '#9A9A9A' }}>{d.sub}</div>}
                        {d.note && <div style={{ fontSize: 12, color: '#CFCFCF', whiteSpace: 'pre-wrap', marginTop: 2 }}>📝 {d.note}</div>}
                      </div>
                    )) : r.lines.map((l, i) => <div key={i} style={{ fontSize: 12, color: '#CFCFCF', lineHeight: 1.4 }}>{l}</div>))}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    )
  }

  // Three small progress bars (Daily/Weekly/Monthly) for a section
  // header -- fills as tasks are completed against whatever targets
  // exist for that period; greyed out/empty if no target is set for
  // that particular period.
  function SectionProgressBars({ sectionKey, compact = false, vertical = false, ropes = null }) {
    const byPeriod = getSectionProgressByPeriod(sectionKey)
    const accent = SECTION_ACCENT_COLOURS[sectionKey] || '#1D9E75'
    if (ropes) return <SectionRopes byPeriod={byPeriod} accent={accent} corner={ropes} />
    const periods = [['day', 'D'], ['week', 'W'], ['month', 'M']]
    if (vertical) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
          {periods.map(([key, letter]) => {
            const { done, target } = byPeriod[key]
            const hasTarget = target > 0
            const pct = hasTarget ? Math.min(100, Math.round((done / target) * 100)) : 0
            const hit = hasTarget && done >= target
            return (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, width: 34, flexShrink: 0, textAlign: 'left', color: hasTarget ? accent : 'var(--border)' }}>
                  {letter} {hasTarget ? `${done}/${target}` : ''}
                </span>
                <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--border)', overflow: 'hidden' }}>
                  {hasTarget && <div style={{ width: `${pct}%`, height: '100%', background: accent, opacity: hit ? 1 : 0.55, borderRadius: 3 }} />}
                </div>
              </div>
            )
          })}
        </div>
      )
    }
    return (
      <div style={{ display: 'flex', gap: compact ? 4 : 6, width: '100%', marginBottom: compact ? 4 : 6 }}>
        {periods.map(([key, letter]) => {
          const { done, target } = byPeriod[key]
          const hasTarget = target > 0
          const pct = hasTarget ? Math.min(100, Math.round((done / target) * 100)) : 0
          const hit = hasTarget && done >= target
          return (
            <div key={key} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
              <div style={{ width: '100%', height: compact ? 4 : 5, borderRadius: 3, background: 'var(--border)', overflow: 'hidden' }}>
                {hasTarget && <div style={{ width: `${pct}%`, height: '100%', background: accent, opacity: hit ? 1 : 0.55, borderRadius: 3, transition: 'width 0.3s' }} />}
              </div>
              <span style={{ fontSize: 8, fontWeight: 700, color: hasTarget ? accent : 'var(--border)' }}>
                {letter}{(hasTarget && !compact) ? ` ${done}/${target}` : ''}
              </span>
            </div>
          )
        })}
      </div>
    )
  }

  function getQuestionProgress(sectionKey, questionLabel) {
    const own = sectionTargets.find(t => t.section_key === sectionKey && t.question_label === questionLabel && t.student_id === student?.id)
    const target = own || sectionTargets.find(t => t.section_key === sectionKey && t.question_label === questionLabel && !t.student_id)
    if (!target) return null
    const freq = parseFrequencyTarget(target.target_value)
    if (!freq) return null
    const periodStartStr = periodStartFor(freq.period).toISOString().split('T')[0]
    const entryCount = sessions
      .filter(s => s.session_date >= periodStartStr)
      .reduce((sum, s) => sum + questionLoggedCount(sectionKey, questionLabel, s), 0)
    return { done: entryCount, target: freq.targetNum, periodLabel: PERIOD_LETTER[freq.period] }
  }
  // Same as getQuestionProgress, but always returns all 3 periods (day/
  // week/month) so a question tile can show 3 stacked bars -- a single
  // question only ever has one target though, so at most one of the 3
  // will actually have a non-zero target; the other two just render
  // empty/greyed out.
  function getQuestionProgressByPeriod(sectionKey, questionLabel) {
    const byPeriod = { day: { done: 0, target: 0 }, week: { done: 0, target: 0 }, month: { done: 0, target: 0 } }
    // A question can have more than one target set against it at once
    // (e.g. a daily target AND a separate weekly target) -- each is its
    // own row in sectionTargets, so all matching rows need checking,
    // not just the first one found. For a given period, the athlete's
    // own override (if any) takes priority over the team-wide default.
    const matching = sectionTargets.filter(t => t.section_key === sectionKey && t.question_label === questionLabel)
    const resolvedByPeriod = {}
    matching.forEach(t => {
      const freq = parseFrequencyTarget(t.target_value)
      if (!freq || !byPeriod[freq.period]) return
      const existing = resolvedByPeriod[freq.period]
      if (existing && existing.student_id === student?.id) return // already have this athlete's own override for this period
      if (t.student_id && t.student_id !== student?.id) return // someone else's override -- not relevant
      resolvedByPeriod[freq.period] = t
    })
    for (const [period, target] of Object.entries(resolvedByPeriod)) {
      const freq = parseFrequencyTarget(target.target_value)
      const periodStartStr = periodStartFor(freq.period).toISOString().split('T')[0]
      const entryCount = sessions
        .filter(s => s.session_date >= periodStartStr)
        .reduce((sum, s) => sum + questionLoggedCount(sectionKey, questionLabel, s), 0)
      byPeriod[period] = { done: entryCount, target: freq.targetNum }
    }
    // Periods with no target: still count completions so the bars show progress
    for (const period of ['day', 'week', 'month']) {
      if (byPeriod[period].target > 0) continue
      const startStr = periodStartFor(period).toISOString().split('T')[0]
      byPeriod[period].done = sessions.filter(s => s.session_date >= startStr).reduce((n, s) => n + questionLoggedCount(sectionKey, questionLabel, s), 0)
    }
    return byPeriod
  }
  // Compact vertical version (3 bars stacked, not side by side) for
  // individual question tiles -- section headers use the horizontal
  // SectionProgressBars instead.
  // D / W / M charge lines are switched off for now (Nov 2026) but kept -- set SHOW_DWM back to true to bring them
  // back, or reuse getQuestionProgressByPeriod for another display. In their place: a quick ✓ DONE and the 🎯.
  async function saveDoneNote({ sec, label, text }) {
    const note = String(text || '').trim(); if (!note) return
    const lastIdx = (arr, pred) => { for (let i = arr.length - 1; i >= 0; i--) if (pred(arr[i])) return i; return -1 }
    if (/^video analysis$/i.test(label)) {
      await saveMentalityField('videoAnalysis', m => { const e = [...(m?.entries || [])]; if (e.length) e[e.length - 1] = { ...e[e.length - 1], note }; return { ...m, entries: e } })
    } else if (sec === 'technique') {
      const i = lastIdx(todaysTechniques, t => sameQ(t.category, label) || t.style === label); if (i < 0) return
      await savePhysicalField('techniques', todaysTechniques.map((t, k) => k === i ? { ...t, note } : t), setTodaysTechniques)
    } else if (sec === 'tactical') {
      const i = lastIdx(todaysTactical, t => sameQ(t.category, label)); if (i < 0) return
      await savePhysicalField('tactical', todaysTactical.map((t, k) => k === i ? { ...t, note } : t), setTodaysTactical)
    } else if (sec === 'mentality') {
      const q = MENTALITY_QUESTIONS.find(q => sameQ(q.label, label)); if (!q) return
      await saveMentalityField(q.key, m => { const e = [...(m?.entries || [])]; if (e.length) e[e.length - 1] = { ...e[e.length - 1], note }; return { ...m, entries: e } })
    }
    flashSaved('✓ Note saved')
  }
  async function quickDoneQuestion(sectionKey, questionLabel, doneStyle) {
    if (/^video analysis$/i.test(questionLabel) && mySub('tactical', 'Video analysis')) {
      await saveMentalityField('videoAnalysis', m => ({ ...m, entries: [...(m?.entries || []), { type: mySub('tactical', 'Video analysis'), quickLogged: true }] })); return
    }
    const sub = mySub(sectionKey, questionLabel)
    if (sub && sectionKey === 'technique') {
      const prev = todaysTechniques
      await savePhysicalField('techniques', [...todaysTechniques, { style: doneStyle || questionLabel, category: questionLabel, technique: sub, note: '', quickLogged: true, at: new Date().toISOString() }], setTodaysTechniques)
      offerUndo(sub, () => savePhysicalField('techniques', prev, setTodaysTechniques)); return
    }
    if (sub && sectionKey === 'tactical') {
      const prev = todaysTactical
      await savePhysicalField('tactical', [...todaysTactical, { category: questionLabel, item: sub, note: '', quickLogged: true, at: new Date().toISOString() }], setTodaysTactical)
      offerUndo(sub, () => savePhysicalField('tactical', prev, setTodaysTactical)); return
    }
    if (sub && sectionKey === 'mentality') {
      const q = MENTALITY_QUESTIONS.find(q => sameQ(q.label, questionLabel))
      if (q) { await saveMentalityField(q.key, m => ({ ...m, entries: [...(m?.entries || []), { category: String(sub).toLowerCase(), type: sub, quickLogged: true }] })); return }
    }
    if (sectionKey === 'technique') {
      const prev = todaysTechniques
      await savePhysicalField('techniques', [...todaysTechniques, { style: doneStyle || questionLabel, category: questionLabel, technique: 'Quick log', note: '', quickLogged: true, at: new Date().toISOString() }], setTodaysTechniques)
      offerUndo('Quick log', () => savePhysicalField('techniques', prev, setTodaysTechniques))
    } else await quickLogTargetQuestion(sectionKey, questionLabel)
  }
  function QuestionProgressBarsVertical({ sectionKey, questionLabel, focusSec, doneStyle }) {
    const byPeriod = getQuestionProgressByPeriod(sectionKey, questionLabel)
    const periods = [['day', 'D'], ['week', 'W'], ['month', 'M']]
    const NEON_Q = { mentality: '#22B14C', tactical: '#FF2A2A', technique: '#2F6BFF', physical: '#E6B800', test: '#E6B800', wellbeing: '#C93BFF' }
    const accent = NEON_Q[sectionKey] || '#22B14C'
    return (
      <div className="neon-qbars" style={{ display: 'flex', flexDirection: 'column', gap: 3, width: '100%', flexShrink: 0 }}>
        <span role="button" tabIndex={0} className="kc-q-viewpill" style={{ '--qa': accent }} aria-label="View history"
          onClick={e => { e.stopPropagation(); const w = e.currentTarget.closest('.kc-bh-openwrap, .neon-pillar-quad > div, .neon-foundation-wrap') || document; w.querySelector('.neon-qpanel .neon-view-btn')?.click() }}>📈 VIEW</span>
        {/* 🎯 this is one of your monthly focus points -- tap for the note */}
        <span className="neon-q-focus-row">
        {fq(focusSec || sectionKey, questionLabel).includes('is-focus') && (
          <span role="button" tabIndex={0} className="neon-q-focus" aria-label="Monthly focus"
            onClick={e => {   // the note shows once only -- after that the 🎯 opens the question like the rest of the card
              let seen = false; try { seen = localStorage.getItem('kc-focus-tip-seen') === '1' } catch { /* */ }
              if (seen) return
              e.stopPropagation(); try { localStorage.setItem('kc-focus-tip-seen', '1') } catch { /* */ }
              setFocusTip(t => t === `${sectionKey}::${questionLabel}` ? null : `${sectionKey}::${questionLabel}`)
            }}>🎯</span>
        )}
        {mySub(focusSec || sectionKey, questionLabel) && <span className="neon-q-focus-sub">{mySub(focusSec || sectionKey, questionLabel)}</span>}
        </span>
        {focusTip === `${sectionKey}::${questionLabel}` && (
          <span className="neon-q-focus-tip" onClick={e => { e.stopPropagation(); setFocusTip(null) }}>🎯 This is one of your monthly focus points -- it scores every day you log it.</span>
        )}
        {!SHOW_DWM && fq(focusSec || sectionKey, questionLabel).includes('is-focus') && !(sectionKey === 'physical' && !/stretch/i.test(questionLabel)) && (
          <span role="button" tabIndex={0} className="neon-q-done" style={{ '--qa': accent }}
            onClick={async e => { e.stopPropagation(); await quickDoneQuestion(sectionKey, questionLabel, doneStyle); if (['technique', 'tactical', 'mentality'].includes(sectionKey)) setDoneNote({ sec: sectionKey, label: questionLabel, stage: 'ask', text: '' }) }}>
            ✓ DONE{byPeriod.day.done > 0 ? ` · ${byPeriod.day.done}` : ''}
          </span>
        )}
        {SHOW_DWM && periods.map(([key, letter]) => {
          const { done, target } = byPeriod[key]
          const hasTarget = target > 0
          const pct = hasTarget ? Math.min(100, Math.round((done / target) * 100)) : (done > 0 ? 100 : 0) // no target: completed still shows
          return (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 8, width: 8, color: '#9A9A9A' }}>{letter}</span>
              <div style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.08)' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: accent, boxShadow: pct ? `0 0 3px ${accent}` : 'none', borderRadius: 2, transition: 'width 0.3s' }} />
              </div>
              <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 8, minWidth: 22, textAlign: 'right', color: (hasTarget || done > 0) ? accent : '#666' }}>{hasTarget ? `${done}/${target}` : (done > 0 ? done : '0/0')}</span>
            </div>
          )
        })}
        {/* 🎯 Set as this month's focus -- under the charge lines, shown when the question is open (no focus yet) */}
        {(() => {
          const sec = focusSec || sectionKey
          if (!['mentality', 'tactical', 'technique', 'physical'].includes(sec) || myFocus[sec]) return null   // no focus in Foundation (all always on)   // always-on questions can be the focus too
          const monthName = new Date().toLocaleDateString('en-GB', { month: 'long' })
          // questions with options inside (techniques, tactical areas, meditation areas): pick an option as the focus instead
          if (sec === 'technique' || sec === 'tactical' || (sec === 'mentality' && /^(meditation|visualisation)$/i.test(questionLabel))) {
            // the option picked below (one) -> this box becomes 'Set X as your focus?' -- tap it to set
            const one = arr => (Array.isArray(arr) && arr.length === 1 ? arr[0] : null)
            const pick = /^video analysis$/i.test(questionLabel) ? mentalityDraftDurations['videoAnalysis::__type']
              : /^visualisation$/i.test(questionLabel) ? mentalityDraftDurations['visualisation::__type']
              : /^meditation$/i.test(questionLabel) ? MEDITATION_CATEGORIES.find(c => c.key === expandedLoggerCategory?.meditation)?.label
              : sec === 'technique' ? one(pickDraft[`tec:${doneStyle}::${questionLabel}`]?.sel)
              : one(pickDraft[`tac:${questionLabel}`]?.sel)
            if (pick) return (
              <span role="button" tabIndex={0} className="kc-setfocus kc-setfocus-note kc-setfocus-ask" style={{ '--c': accent }}
                onClick={e => { e.stopPropagation(); setMySubFocus(sec, questionLabel, pick) }}>
                🎯 Set <b>{pick}</b> as your {monthName} focus? <b className="kc-setfocus-tap">Tap to set</b>
              </span>
            )
            return <span className="kc-setfocus kc-setfocus-note" style={{ '--c': accent, cursor: 'default' }}>🎯 Pick your <b>{monthName} focus</b> -- tap an option below to choose it.</span>
          }
          return (
            <span role="button" tabIndex={0} className="kc-setfocus" style={{ '--c': accent }}
              onClick={e => { e.stopPropagation(); askKc({ title: `🎯 ${monthName} focus`, body: <>Make <b>{questionLabel}</b> your {monthName} focus? It's locked in until the end of the month.</>, ok: 'Lock it in', onOk: () => setMyFocus(sec, questionLabel) }) }}>
              🎯 Set as my {monthName} focus
            </span>
          )
        })()}
      </div>
    )
  }
  function QuestionProgressBadge({ sectionKey, questionLabel }) {
    const progress = getQuestionProgress(sectionKey, questionLabel)
    if (!progress) return null
    const hit = progress.done >= progress.target
    return (
      <span style={{ fontSize: 8, fontWeight: 700, color: hit ? '#0E9F6E' : 'var(--text-tertiary)' }}>
        {progress.done}/{progress.target} {progress.periodLabel}
      </span>
    )
  }
  // Reusable "log multiple sessions of a type per day" UI -- used by
  // Meditation, Video Analysis, Visualisation, and Active Recovery. Shows
  // what's already been saved today at the top (with a way to remove any
  // entry), then a list of every type with its own duration input and
  // Save button underneath, so several different types (or the same type
  // more than once) can all be logged the same day rather than one
  // selection overwriting the last.
  // NOTE: these loggers are called as plain functions ({Logger({...})}), not
  // <Logger/> elements, so the minutes box keeps focus while typing.
  // "Logged today" list shared by both session loggers (unchanged behaviour:
  // each saved entry can still be removed with x).
  function LoggedTodayList({ field, colour }) {
    const entries = todaysMentalityLog[field]?.entries || []
    if (!entries.length) return null
    return (
      <div style={{ marginBottom: 12 }}>
        <label>Logged today</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {entries.map((e, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', background: colour + '12', borderRadius: 'var(--radius)' }}>
              <span style={{ fontSize: 13 }}>{e.type}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {e.duration ? <span style={{ fontSize: 12, fontWeight: 600, color: colour }}>{e.duration} min</span> : <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>no time</span>}
                <button type="button" aria-label={`Remove ${e.type}`} onClick={() => saveMentalityField(field, cur => ({ entries: (cur.entries || []).filter((_, idx) => idx !== i) }))}
                  style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 16, padding: '0 4px' }}>×</button>
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Pick ONE option, enter the time once, press ONE Save. Saves exactly the
  // same { type, duration } entry the old per-row inputs did, so existing
  // logs, targets and progress are untouched. Selecting an option shows its
  // how-to details underneath. Draft state reuses mentalityDraftDurations
  // (keys field::__type / field::__min) so no new state is needed.
  function SessionPicker({ field, types, colour }) {
    const selKey = `${field}::__type`, minKey = `${field}::__min`
    const selected = mentalityDraftDurations[selKey] || null
    const minutes = mentalityDraftDurations[minKey] ?? ''
    const sel = types.find(t => t.name === selected) || null
    const canSave = !!sel // minutes are optional -- an entry can be saved without a time
    const save = () => {
      if (!canSave) return
      saveMentalityField(field, cur => ({ entries: [...(cur.entries || []), { type: sel.name, duration: Number(minutes) > 0 ? minutes : '' }] }))
      setMentalityDraftDurations(prev => ({ ...prev, [selKey]: null, [minKey]: '' }))
    }
    // 🎯 focus option (Video analysis -> Tactical, Visualisation -> Mentality): set once, change once, then locked
    const fSec = field === 'videoAnalysis' ? 'tactical' : field === 'visualisation' ? 'mentality' : null
    const fLabel = field === 'videoAnalysis' ? 'Video analysis' : (MENTALITY_QUESTIONS.find(q => q.key === field)?.label || field)
    const fSub = fSec ? mySub(fSec, fLabel) : null
    const showOthers = !!mentalityDraftDurations[`${field}::__others`]
    const shownTypes = fSub && !showOthers ? types.filter(t => t.name === fSub) : [...types].sort((a, b) => (b.name === fSub) - (a.name === fSub))
    const pk = field === 'videoAnalysis' ? pdpItemPick(`sp:${field}`, 'tactical', 'Tactical', '__videoAnalysis__', 'Video Analysis') : pdpItemPick(`sp:${field}`, 'mentality', 'Mentality', field, MENTALITY_QUESTIONS.find(q => q.key === field)?.label || field)
    return (
      <div className="neon-picker" style={{ width: '100%', minWidth: 0 }}>
        {pk.bar}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {shownTypes.map(t => {
            const on = selected === t.name
            return (
              <button key={t.name} type="button" className="btn btn-sm neon-opt" aria-pressed={on}
                onClick={() => pk.picking ? pk.pick(t.name) : setMentalityDraftDurations(prev => ({ ...prev, [selKey]: on ? null : t.name }))}
                style={{ background: on ? colour + '20' : undefined, borderColor: on ? colour : undefined, whiteSpace: 'normal', textAlign: 'left', height: 'auto', ...(pk.gold.has(t.name) && !on ? pdpGoldStyle(true) : {}) }}>
                {t.name === fSub ? '🎯 ' : ''}{t.name}
              </button>
            )
          })}
          {fSub && types.length > 1 && (
            <button type="button" className="btn btn-sm kc-others-btn" onClick={() => setMentalityDraftDurations(p => ({ ...p, [`${field}::__others`]: !showOthers }))}>{showOthers ? '▲ Focus only' : `▼ Others (${types.length - 1})`}</button>
          )}
        </div>
        {fSec && sel && sel.name !== fSub && myFocus[fSec] && (fSub && subChangesLeft(fSec) === 0
          ? <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '0 0 10px' }}>🔒 Your focus is locked for this month (already changed once).</p>
          : <button type="button" className="btn btn-sm" style={{ marginBottom: 10, borderColor: '#E24B4A', color: '#FF8A8A' }} onClick={() => setMySubFocus(fSec, fLabel, sel.name)}>{fSub ? `🎯 Change my focus to ${sel.name} (1 change left)` : `🎯 Make ${sel.name} my focus`}</button>)}
        {sel?.howTo && <p className="neon-howto" style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 10px', lineHeight: 1.45 }}>{sel.howTo}</p>}
        <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
          <input type="number" inputMode="numeric" min="1" placeholder="Minutes (optional)" aria-label="Minutes (optional)" value={minutes}
            onChange={e => setMentalityDraftDurations(prev => ({ ...prev, [minKey]: e.target.value }))}
            onKeyDown={e => { if (e.key === 'Enter') save() }}
            className="neon-min"
            style={{ flex: 1, minWidth: 0, padding: '8px 10px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 15, background: 'var(--bg-primary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }} />
          <button type="button" className="btn btn-sm neon-save" disabled={!canSave} onClick={save}>Save</button>
        </div>
        {sel && (field === 'meditation' || field === 'visualisation') && (
          <button type="button" className="btn btn-sm neon-guided" onClick={() => setGuidedFor({ field, type: sel.name })}
            style={{ marginTop: 10, width: '100%', justifyContent: 'center', borderColor: colour, color: colour }}>
            ▶ Start guided session · {sel.name}
          </button>
        )}
      </div>
    )
  }

  // 🔎 Glycemic index (low <= 55, medium 56-69, high 70+), by food group, with a search
  function GiIndexList() {
    const q = String(pickDraft['nutri:giq'] || '').trim().toLowerCase()
    const col = n => n <= 55 ? '#22B14C' : n < 70 ? '#F5C542' : '#E24B4A'
    const openCat = pickDraft['nutri:gicat']
    return (
      <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: 'var(--bg-secondary)', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', gap: 10, fontSize: 11, marginBottom: 8, flexWrap: 'wrap' }}>
          <span style={{ color: '#22B14C' }}>● Low 55 or less</span><span style={{ color: '#F5C542' }}>● Medium 56-69</span><span style={{ color: '#E24B4A' }}>● High 70+</span>
        </div>
        <input type="search" placeholder="Search a food…" value={pickDraft['nutri:giq'] || ''} onChange={e => setPickDraft(d => ({ ...d, 'nutri:giq': e.target.value }))}
          style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--bg-primary)', color: 'var(--text)', fontSize: 14, marginBottom: 8, boxSizing: 'border-box' }} />
        {GI_INDEX.map(c => {
          const foods = c.foods.filter(([n]) => !q || n.toLowerCase().includes(q))
          if (!foods.length) return null
          const open = !!q || openCat === c.name
          return (
            <div key={c.name} style={{ borderTop: '1px solid var(--border)', padding: '6px 0' }}>
              <button type="button" onClick={() => setPickDraft(d => ({ ...d, 'nutri:gicat': d['nutri:gicat'] === c.name ? null : c.name }))}
                style={{ all: 'unset', cursor: 'pointer', display: 'flex', width: '100%', fontSize: 13, fontWeight: 700 }}>
                <span style={{ flex: 1 }}>{c.name} <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}>· {foods.length}</span></span><span style={{ color: 'var(--text-tertiary)' }}>{open ? '▲' : '▼'}</span>
              </button>
              {open && [...foods].sort((a, b) => a[1] - b[1]).map(([n, gi]) => (
                <div key={n} style={{ display: 'flex', fontSize: 12, padding: '3px 0' }}>
                  <span style={{ flex: 1 }}>{n}</span><b style={{ color: col(gi), fontFamily: 'Orbitron, sans-serif', fontSize: 11 }}>{gi}</b>
                </div>
              ))}
            </div>
          )
        })}
      </div>
    )
  }

  // − total + (tap the number to type it): hydration, outdoors, screen free
  function TotalStepper({ id, value = 0, unit = '', step = 1, max = Infinity, decimals = 0, onSet, colour = '#C93BFF' }) {
    const editing = pickDraft[`step:${id}`] != null
    const fmt = v => Number(v || 0).toFixed(decimals)
    const set = v => { const n = Math.max(0, Math.min(max, Math.round((Number(v) || 0) * 100) / 100)); onSet(n) }
    const done = () => { const raw = pickDraft[`step:${id}`]; setPickDraft(p => { const n = { ...p }; delete n[`step:${id}`]; return n }); if (raw !== '' && raw != null && !isNaN(parseFloat(raw))) set(parseFloat(raw)) }
    const big = { width: 64, height: 56, fontSize: 30, fontWeight: 800, justifyContent: 'center', borderColor: colour, color: colour, flexShrink: 0 }
    return (
      <div className="kc-stepper" data-noscroll style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, overflowAnchor: 'none' }}>
        <button type="button" className="btn" style={big} aria-label="Less" onClick={() => set(value - step)}>−</button>
        {editing ? (
          <input type="number" inputMode={decimals ? 'decimal' : 'numeric'} autoFocus min="0" step={step} value={pickDraft[`step:${id}`]}
            onChange={e => setPickDraft(p => ({ ...p, [`step:${id}`]: e.target.value }))} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
            style={{ flex: 1, minWidth: 0, height: 56, textAlign: 'center', fontSize: 26, fontWeight: 800, borderRadius: 8, border: `1px solid ${colour}`, background: 'var(--bg-primary)', color: 'var(--text)' }} />
        ) : (
          <button type="button" className="kc-stepper-val" aria-label="Type an amount" onClick={() => setPickDraft(p => ({ ...p, [`step:${id}`]: value ? fmt(value) : '' }))}
            style={{ all: 'unset', cursor: 'pointer', flex: 1, textAlign: 'center', fontSize: 30, fontWeight: 800, color: 'var(--text)', fontFamily: 'Orbitron, sans-serif' }}>
            {fmt(value)}{unit && <small style={{ fontSize: 14, marginLeft: 4 }}>{unit}</small>}
            <small style={{ display: 'block', fontSize: 10, fontWeight: 400, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)' }}>today · tap to type</small>
          </button>
        )}
        <button type="button" className="btn" style={big} aria-label="More" onClick={() => set(value + step)}>+</button>
      </div>
    )
  }

  // Amount questions (games, sessions, drills, litres, minutes, conversations,
  // tasks): tap a quick amount OR type one -- ONE box, ONE Add. Adds exactly
  // what the old +N buttons / custom-add box added, so totals are unchanged.
  function AmountPicker({ draftKey, presets = [1, 2, 3], unit = '', suffix = '', step = 1, onAdd, colour = '#22B14C', saveLabel = 'Add' }) {
    const raw = pickDraft[draftKey] ?? ''
    const n = step < 1 ? parseFloat(raw) : parseInt(raw, 10)
    const ok = Number.isFinite(n) && n > 0
    const save = () => { if (!ok) return; onAdd(n); setPickDraft(p => ({ ...p, [draftKey]: '' })) }
    return (
      <div className="neon-picker field" style={{ width: '100%', minWidth: 0, marginBottom: 8 }}>
        {/* counts (no unit): one ✓ DONE button -- each press adds 1 and saves straight away, press again for more */}
        {!unit && step >= 1 ? (
          <button type="button" className="btn neon-save" style={{ width: '100%', justifyContent: 'center', height: 46, fontSize: 16, marginBottom: 8 }} onClick={() => onAdd(1)}>✓ DONE <small style={{ opacity: 0.7, marginLeft: 6 }}>+1 each press</small></button>
        ) : <label>Add</label>}
        {presets.length > 0 && (unit || step < 1) && (
          <div className="kc-preset-row" style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(presets.length, 4)}, minmax(0, 1fr))`, gap: 6, marginBottom: 8 }}>
            {presets.map(v => {
              const on = false // the + buttons add to the amount box
              return (
                <button key={v} type="button" className="btn btn-sm neon-opt" aria-pressed={false}
                  onClick={() => setPickDraft(p => { const cur = parseFloat(p[draftKey]) || 0; const next = Math.round((cur + v) * 100) / 100; return { ...p, [draftKey]: String(next) } })}
                  style={{ background: on ? colour + '20' : undefined, borderColor: on ? colour : undefined }}>
                  +{v}{unit ? ` ${unit}` : ''}
                </button>
              )
            })}
            {suffix && <span style={{ alignSelf: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>{suffix}</span>}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
          <input type="number" min="0" step={step} inputMode={step < 1 ? 'decimal' : 'numeric'} className="neon-min"
            placeholder={unit ? `Amount (${unit})` : 'Amount'} aria-label={unit ? `Amount in ${unit}` : 'Amount'} value={raw}
            onChange={e => setPickDraft(p => ({ ...p, [draftKey]: e.target.value }))}
            onKeyDown={e => { if (e.key === 'Enter') save() }}
            style={{ flex: 1, minWidth: 0, padding: '8px 10px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 15, background: 'var(--bg-primary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }} />
          <button type="button" className="btn btn-sm neon-save" disabled={!ok} onClick={save}>{saveLabel}</button>
        </div>
      </div>
    )
  }

  // Checklist questions (Tactical areas, Technique groups): tap any number of
  // options, add ONE optional note, press ONE Save -- each saved item is the
  // same entry the old tick-box made. Saved items list above; tap one to
  // edit its note (same box, same Save) or x to remove it.
  function ChecklistPicker({ draftKey, items, logged, onAdd, onRemove, onUpdateNote, colour = '#22B14C', pdp = null, pdpTarget = null, isFocus = false, subFocus = null, onSetSub = null }) {
    const pdpItems = pdp?.items || new Set()
    const picking = pdpTarget && pdpPickMode === draftKey
    const blank = { sel: [], note: '', edit: null, others: false, showLog: false }
    const d = { ...blank, ...(pickDraft[draftKey] || {}) }
    const set = patch => setPickDraft(p => ({ ...p, [draftKey]: { ...blank, ...(p[draftKey] || {}), ...patch } }))
    const loggedNames = logged.map(l => l.item)
    const occ = {}; const loggedK = logged.map(l => ({ ...l, n: (occ[l.item] = (occ[l.item] ?? -1) + 1), k: `${l.item}#${occ[l.item]}` }))   // same name logged twice = two entries
    const editKey = d.edit && loggedK.some(l => l.k === d.edit) ? d.edit : null
    const editing = editKey ? loggedK.find(l => l.k === editKey).item : null
    const availAll = items.filter(i => !loggedNames.includes(i)).sort((a, b) => (b === subFocus) - (a === subFocus))   // focus option first
    const avail = subFocus && !d.others ? availAll.filter(i => i === subFocus) : availAll   // focus option only, unless '▼ Other options'
    const sel = d.sel.filter(i => avail.includes(i))
    const canSave = editing ? true : sel.length > 0
    const save = () => {
      if (!canSave) return
      if (editing) onUpdateNote(editing, d.note, loggedK.find(l => l.k === editKey).n)
      else onAdd(sel, d.note)
      setPickDraft(p => ({ ...p, [draftKey]: blank }))
    }
    return (
      <div className="neon-picker field" style={{ width: '100%', minWidth: 0, marginBottom: 0 }}>
        {pdp && PdpNotes({ links: pdp.links })}
        {pdpTarget && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <button type="button" className="btn btn-sm neon-pdp-btn" aria-pressed={!!picking} onClick={() => setPdpPickMode(picking ? null : draftKey)} style={{ fontSize: 11 }}>{picking ? 'Cancel' : '+ PDP'}</button>
          </div>
        )}
        {picking && <p style={{ fontSize: 11, color: PDP_GOLD, margin: '0 0 8px' }}>Tap an item to add it to the PDP (or add the whole area).</p>}
        {picking && <button type="button" className="btn btn-sm neon-pdp-btn" style={{ fontSize: 11, marginBottom: 8 }} onClick={() => setPdpAddTarget({ ...pdpTarget, item: null })}>+ Whole area: {pdpTarget.label}</button>}
        {logged.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <button type="button" onClick={() => set({ showLog: !d.showLog })} style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, fontSize: 11, letterSpacing: 2, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Logged today ({loggedK.length}) {d.showLog ? '▲' : '▼'}</button>
            {d.showLog && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {loggedK.map(l => (
                <div key={l.k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, padding: '6px 10px', background: colour + '12', borderRadius: 'var(--radius)', border: editKey === l.k ? `1px solid ${colour}` : (pdpItems.has(l.item) ? `1px solid ${PDP_GOLD}` : '1px solid transparent') }}>
                  <button type="button" onClick={() => picking ? setPdpAddTarget({ ...pdpTarget, item: l.item }) : set({ edit: editKey === l.k ? null : l.k, note: editKey === l.k ? '' : (l.note || ''), sel: [] })}
                    style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text)', fontFamily: 'var(--font-sans)', fontSize: 13 }}>
                    {l.item}{(subFocus ? l.item === subFocus : isFocus) && <span title="Monthly focus" style={{ marginLeft: 6 }}>🎯</span>}{l.at && <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 400 }}>{new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>}
                    <span style={{ display: 'block', fontSize: 11, color: l.note ? 'var(--text-secondary)' : 'var(--text-tertiary)', marginTop: 2 }}>{l.note || 'Tap to add a note'}</span>
                  </button>
                  <button type="button" aria-label={`Remove ${l.item}`} onClick={() => { onRemove(l.item, l.n); if (editKey === l.k) set(blank) }}
                    style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 16, padding: '0 4px' }}>×</button>
                </div>
              ))}
            </div>}
          </div>
        )}
        {!editing && avail.length > 0 && (
          <>
            {/* one option at a time -- swipe left / right (snaps); every option still there */}
            <div className={avail.length > 1 ? 'opt-swipe' : undefined} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {avail.map(i => {
                const on = sel.includes(i)
                return (
                  <button key={i} type="button" className="btn btn-sm neon-opt" aria-pressed={on}
                    onClick={() => picking ? setPdpAddTarget({ ...pdpTarget, item: i }) : set({ sel: on ? sel.filter(x => x !== i) : [...sel, i] })}
                    data-pdp={pdpItems.has(i) ? 'gold' : undefined} data-focus={i === subFocus ? '1' : undefined}
                    style={{ background: on ? colour + '20' : undefined, borderColor: on ? colour : (pdpItems.has(i) ? PDP_GOLD : undefined), boxShadow: pdpItems.has(i) ? `0 0 0 1px ${PDP_GOLD}, 0 0 8px ${PDP_GOLD}66` : undefined, whiteSpace: 'normal', textAlign: 'left', height: 'auto' }}>
                    {i === subFocus ? '🎯 ' : ''}{i}
                  </button>
                )
              })}
              {subFocus && availAll.length > 1 && (
                <button type="button" className="btn btn-sm kc-others-btn" onClick={() => set({ others: !d.others })}>{d.others ? '▲ Focus only' : `▼ Others (${availAll.length - 1})`}</button>
              )}
            </div>
            {onSetSub && sel.length === 1 && sel[0] !== subFocus && myFocus[draftKey.startsWith('tac:') ? 'tactical' : 'technique'] && (!subFocus || subChangesLeft(draftKey.startsWith('tac:') ? 'tactical' : 'technique') > 0) && (
              <button type="button" className="btn btn-sm" style={{ marginBottom: 10, borderColor: '#E24B4A', color: '#FF8A8A' }}
                onClick={() => onSetSub(sel[0])}>{subFocus ? `🎯 Change my focus to ${sel[0]} (1 change left)` : `🎯 Make ${sel[0]} my focus`}</button>
            )}
            {onSetSub && subFocus && sel.length === 1 && sel[0] !== subFocus && subChangesLeft(draftKey.startsWith('tac:') ? 'tactical' : 'technique') === 0 && (
              <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '0 0 10px' }}>🔒 Your focus is locked for this month (already changed once).</p>
            )}
          </>
        )}
        {(editing || avail.length > 0) && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
            <textarea rows={2} className="neon-min neon-note" value={d.note} onChange={e => set({ note: e.target.value })} enterKeyHint="enter"
              onInput={e => { e.target.style.height = 'auto'; e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px' }}
              placeholder={editing ? `Note for “${editing}”` : 'Note (optional)'} aria-label="Note"
              style={{ resize: 'none', lineHeight: 1.35, flex: 1, minWidth: 0, padding: '8px 10px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 14, background: 'var(--bg-primary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }} />
            <button type="button" className="btn btn-sm neon-save" disabled={!canSave} onClick={save}>{editing ? 'Save note' : sel.length > 1 ? `Save ${sel.length}` : 'Save'}</button>
          </div>
        )}
      </div>
    )
  }

  function MultiSessionTypeLogger({ field, options, colour = '#6D28D9' }) {
    return (
      <div className="field" style={{ marginBottom: 0 }}>
        {LoggedTodayList({ field, colour })}
        <label>Add a session</label>
        {SessionPicker({ field, types: options.map(v => ({ name: v })), colour })}
      </div>
    )
  }

  // Two-level version: pick a performance area first (e.g. "Calm"), which
  // reveals that area's options as one pick-list with a single time box
  // and a single Save.
  function CategorizedSessionLogger({ field, categories, colour = '#6D28D9' }) {
    const expandedCategory = expandedLoggerCategory[field] || null
    const cat = expandedCategory ? categories.find(c => c.key === expandedCategory) : null
    return (
      <div className="field" style={{ marginBottom: 0, width: '100%', minWidth: 0 }}>
        {LoggedTodayList({ field, colour })}
        <label>Choose a performance area</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {categories.filter(c => { const ql = MENTALITY_QUESTIONS.find(q => q.key === field)?.label; const sub = ql ? mySub('mentality', ql) : null; return !sub || mentalityDraftDurations[`${field}::__others`] || String(c.label).toLowerCase() === String(sub).toLowerCase() }).map(c => (
            <button key={c.key} type="button"
              onClick={() => {
                setExpandedLoggerCategory(prev => ({ ...prev, [field]: prev[field] === c.key ? null : c.key }))
                setMentalityDraftDurations(prev => ({ ...prev, [`${field}::__type`]: null }))
              }}
              className="btn btn-sm" style={{ background: expandedCategory === c.key ? colour + '20' : undefined, borderColor: expandedCategory === c.key ? colour : undefined }}>
              {mySub('mentality', MENTALITY_QUESTIONS.find(q => q.key === field)?.label || '') && String(mySub('mentality', MENTALITY_QUESTIONS.find(q => q.key === field)?.label || '')).toLowerCase() === String(c.label).toLowerCase() ? '🎯 ' : ''}{c.label}
            </button>
          ))}
          {(() => { const ql = MENTALITY_QUESTIONS.find(q => q.key === field)?.label; const sub = ql ? mySub('mentality', ql) : null; return sub && categories.length > 1 ? (
            <button type="button" className="btn btn-sm kc-others-btn" onClick={() => setMentalityDraftDurations(p => ({ ...p, [`${field}::__others`]: !p[`${field}::__others`] }))}>{mentalityDraftDurations[`${field}::__others`] ? '▲ Focus only' : `▼ Others (${categories.length - 1})`}</button>
          ) : null })()}
        </div>
        {expandedCategory && (() => {
          const ql = MENTALITY_QUESTIONS.find(q => q.key === field)?.label; const c = categories.find(x => x.key === expandedCategory)
          if (!ql || !c) return null
          const cur = mySub('mentality', ql), on = String(cur || '').toLowerCase() === String(c.label).toLowerCase()
          if (on || !myFocus.mentality) return null   // first pick: the box at the top of the question
          if (cur && subChangesLeft('mentality') === 0) return <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '0 0 10px' }}>🔒 Your focus is locked for this month (already changed once).</p>
          return <button type="button" className="btn btn-sm" style={{ marginBottom: 10, borderColor: '#E24B4A', color: '#FF8A8A' }} onClick={() => setMySubFocus('mentality', ql, c.label)}>{cur ? `🎯 Change my focus to ${c.label} (1 change left)` : `🎯 Make ${c.label} my focus`}</button>
        })()}
        {cat && (
          <div style={{ width: '100%', minWidth: 0 }}>
            {cat.description && <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 8, fontStyle: 'italic' }}>{cat.description}</p>}
            <label>{field === "meditation" ? "Use in app meditation" : "Choose one"}</label>
            {SessionPicker({ field, types: cat.types, colour })}
          </div>
        )}
      </div>
    )
  }

  function SectionProgressBadge({ sectionKey }) {
    const progress = getSectionProgress(sectionKey)
    if (!progress) return <span style={{ width: 28 }} />
    const hit = progress.done >= progress.target
    return (
      <span style={{ fontSize: 11, fontWeight: 700, color: hit ? '#1D9E75' : 'var(--text-tertiary)', minWidth: 28, textAlign: 'left' }}>
        {progress.done}/{progress.target}
        <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}> {progress.periodLabel}</span>
      </span>
    )
  }

  useEffect(() => { if (showWeightCheckPrompt) setScaleMsg('') }, [showWeightCheckPrompt])
  // ⏱ close any check-ins left open (forgot to check out) -- once per app open
  useEffect(() => { if (student?.id) supabase.rpc('kc_auto_checkout').then(() => {}, () => {}) }, [student?.id])

  // ❤️ Strap connected during one of their classes but not checked in -> suggest checking in (once per class a day)
  const [suggestCheckIn, setSuggestCheckIn] = useState(null)   // { classId, name }
  useEffect(() => {
    if (!student || !live.connected || activeCheckIn) { setSuggestCheckIn(null); return }
    const check = () => {
      const now = new Date(), todayStr = now.toISOString().split('T')[0], mins = now.getHours() * 60 + now.getMinutes()
      const toMin = t => { const [h, m] = String(t || '').split(':').map(Number); return isNaN(h) ? null : h * 60 + (m || 0) }
      const c = (assignedClasses || []).map(a => a.classes).find(c => c && (DAY_TO_JS_DAYS[c.day_of_week] || []).includes(now.getDay()) && !specialFlagOf(c)
        && toMin(c.start_time) != null && mins >= toMin(c.start_time) - 15 && mins <= (toMin(c.end_time) ?? toMin(c.start_time) + 60))
      if (!c || attendanceData.some(a => a.session_date === todayStr && a.class_id === c.id)) { setSuggestCheckIn(null); return }
      let dismissed = false; try { dismissed = localStorage.getItem('kc_suggest_ci') === `${todayStr}:${c.id}` } catch { /* */ }
      setSuggestCheckIn(dismissed ? null : { classId: c.id, name: c.name, time: String(c.start_time).slice(0, 5) })
    }
    check(); const t = setInterval(check, 60000)
    return () => clearInterval(t)
  }, [student, live.connected, activeCheckIn, assignedClasses, attendanceData])

  const myCheckInIds = useRef(new Set()) // check-ins made from this device (Check out stays available)
  async function checkInNow(attendanceType, explicitClassId = null) {
    const remember = id => { myCheckInIds.current.add(id); try { localStorage.setItem('kc_my_checkins', JSON.stringify([...myCheckInIds.current].slice(-20))) } catch { /* */ } }
    if (!student) return
    setCheckingIn(true)
    let matchedClassId = explicitClassId
    if (!matchedClassId) {
      // Self check-in never knew which specific class it was for, so it
      // could never show up on a register filtered to one class (which
      // only ever matches an exact class_id) -- this works out the best
      // match from the athlete's own schedule: if only one of their
      // classes runs today, use that; if more than one does (a
      // double-session day), pick whichever is closest to the current
      // time, since that's almost certainly the one they're walking into.
      const todayJsDay = new Date().getDay()
      const todaysClasses = assignedClasses.filter(a => assignmentActiveOn(a, todayISO()) && (DAY_TO_JS_DAYS[a.classes?.day_of_week] || []).includes(todayJsDay) && a.classes?.id && !specialFlagOf(a.classes))
      if (todaysClasses.length === 1) {
        matchedClassId = todaysClasses[0].classes.id
      } else if (todaysClasses.length > 1) {
        const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes()
        matchedClassId = [...todaysClasses].sort((a, b) => {
          const diffFor = c => {
            const [h, m] = (c.classes?.start_time || '00:00').split(':').map(Number)
            return Math.abs((h * 60 + m) - nowMinutes)
          }
          return diffFor(a) - diffFor(b)
        })[0].classes.id
      }
    }
    // Checking back in after checking out today (same class): re-open that session instead of
    // trying to add a second attendance for it (which the register doesn't allow)
    const todayStr = new Date().toISOString().split('T')[0]
    const reopen = async row => {
      // also mark it as their own check-in (a session the coach already marked on the register wasn't), so Check out shows
      const { data: updRows, error: updErr } = await updateMyAttendance(row.id, { checked_out_at: null, present: true, self_checked_in: true, ...(row.self_checked_in ? {} : { attended_at: new Date().toISOString() }) })
      const upd = updRows?.[0]
      if (!updErr && !upd) { alert("Couldn't re-open that session — ask a coach to mark you in."); return }
      if (updErr) { alert('Error checking in: ' + updErr.message); return }
      remember(upd.id)
      setAttendanceData(prev => prev.map(a => a.id === upd.id ? { ...upd, self_checked_in: true } : a))
      setActiveCheckIn(upd)
      setShowWeightCheckPrompt('in'); setWeightCheckValue('')
    }
    const earlier = attendanceData.find(a => a.session_date === todayStr && a.student_id === student.id && a.checked_out_at && (a.class_id || null) === (matchedClassId || null))
    if (earlier) { await reopen(earlier); setCheckingIn(false); return }
    const { data, error } = await supabase.from('attendance').insert({
      student_id: student.id,
      present: true,
      late: false,
      attendance_type: attendanceType,
      session_date: todayStr,
      attended_at: new Date().toISOString(),
      self_checked_in: true,
      class_id: matchedClassId,
    }).select().single()
    if (error && error.code === '23505') {
      // already an attendance for this session today (e.g. marked on the register) -- re-open it
      const { data: rows } = await supabase.from('attendance').select('*').eq('student_id', student.id).eq('session_date', todayStr)
      const row = (rows || []).find(a => (a.class_id || null) === (matchedClassId || null)) || (rows || [])[0]
      if (row) { await reopen(row) } else alert('Error checking in: ' + error.message)
    } else if (error) {
      alert('Error checking in: ' + error.message)
    } else {
      remember(data.id)
      setAttendanceData(prev => [data, ...prev])
      setActiveCheckIn(data)
      setShowWeightCheckPrompt('in')
      setWeightCheckValue('')
      awardHousePoints('checkin', classLabelFor(matchedClassId))
      // Android app: start background heart rate recording for the class
      if (NativeHr.isNativeHr() && NativeHr.autoRecord() && NativeHr.savedStrap()) NativeHr.start(120).catch(() => {})
      // Web app: if they use a wearable, remind / connect live heart rate for the class
      else offerLiveHr(data)
    }
    setCheckingIn(false)
  }

  // Heart rate session -> today's Other session (live reader, or the Android app's background recorder)
  // a class on the timetable happening now (start-15 min .. end+15 min) -> its id + today's attendance
  function classNow() {
    const now = new Date(), today = now.toISOString().split('T')[0]
    const dow = now.toLocaleDateString('en-GB', { weekday: 'long' }).toLowerCase(), mins = now.getHours() * 60 + now.getMinutes()
    const m = t => { const [h, mi] = String(t || '').split(':').map(Number); return isNaN(h) ? null : h * 60 + (mi || 0) }
    const a = (assignedClasses || []).find(x => x.classes && (x.classes.day_of_week || '').toLowerCase() === dow && m(x.classes.start_time) != null
      && mins >= m(x.classes.start_time) - 15 && mins <= (m(x.classes.end_time) ?? m(x.classes.start_time) + 60) + 15)
    if (!a) return null
    const att = attendanceData.find(r => r.class_id === a.class_id && r.session_date === today)
    return { classId: a.class_id, attendanceId: att?.id || null, name: a.classes.name }
  }
  // Heart rate sessions: during a class -> stay with that class session (timetable / calendar),
  // otherwise -> today's Other sessions. Always listed in Wearables (hr_sessions).
  async function saveHrSession(hr) {
    if (hr.classId) { loadAppHrSessions(); return }
    const today = new Date().toISOString().split('T')[0]
    const cur = (sessions.find(x => x.session_date === today) || {}).other_session
    const list = Array.isArray(cur) ? cur : (cur ? [cur] : [])
    const entry = { type: `Heart rate session (${/whoop/i.test(hr.device || '') ? 'Whoop' : /polar/i.test(hr.device || '') ? 'Polar H10' : hr.device || 'strap'})`, sets: [`${hr.minutes} min`, `avg ${hr.avg} bpm`, `max ${hr.max} bpm`], heart_rate: hr }
    await savePhysicalField('other_session', [...list, entry], () => {})
    loadAppHrSessions()
  }
  const athleteMaxHr = () => { const d = student?.members?.date_of_birth; if (!d) return 190; const b = new Date(d), n = new Date(); const age = n.getFullYear() - b.getFullYear() - ((n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) ? 1 : 0); return Math.max(150, 220 - age) }

  // Check in / undo for a PTs or Leader register today (no points -- recorded separately)
  async function toggleSpecialCheckIn(c) {
    if (!student) return
    const todayStr = new Date().toISOString().split('T')[0]
    const existing = attendanceData.find(a => a.session_date === todayStr && a.class_id === c.id)
    const what = specialFlagOf(c) === 'is_leader' ? 'Leadership' : 'PT'
    if (existing) {
      if (!confirm(`Undo your ${what} check-in for today?`)) return
      const { error } = await supabase.from('attendance').delete().eq('id', existing.id)
      if (error) { alert('Could not undo: ' + error.message); return }
      setAttendanceData(prev => prev.filter(a => a.id !== existing.id))
      return
    }
    const nowIso = new Date().toISOString()
    const { data, error } = await supabase.from('attendance').insert({
      student_id: student.id, class_id: c.id, session_date: todayStr, attended_at: nowIso,
      attendance_type: 'attended', present: true, self_checked_in: true, checked_out_at: nowIso,
    }).select().single()
    if (error) { alert(`Could not check in for ${what}: ` + error.message); return }
    setAttendanceData(prev => [data, ...(prev || [])])
    setCheckedInMsg(`✓ Checked in for ${what}`)
    setTimeout(() => setCheckedInMsg(null), 3000)
  }

  // ❤️ checked in (any way): record heart rate for the class -- starts straight away if the strap is
  // connected, otherwise the 'Connect your strap' pop-up (for anyone who's used a strap / wearable before)
  function offerLiveHr(att) {
    if (NativeHr.isNativeHr() || live.recording) return
    // iPhone: Safari can't connect to straps -- point them at the free Bluefy browser (testing, Nov 2026).
    // Shown once a day at most, and never again after "Don't show again".
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    if (!live.supported && isIOS) {
      let off = false, today = new Date().toISOString().split('T')[0]
      try { off = localStorage.getItem('kc_bluefy_off') === '1' || localStorage.getItem('kc_bluefy_shown') === today } catch { /* ignore */ }
      if (!off && (wearableConnections || []).length) { try { localStorage.setItem('kc_bluefy_shown', today) } catch { /* */ } setLiveHrPrompt({ ios: true }) }
      return
    }
    if (!live.supported) return
    // only ask when a Whoop / Polar is connected (any check in -- scheduled class, open gym or PT)
    const hasStrapWearable = (wearableConnections || []).some(c => c.provider === 'whoop' || c.provider === 'polar')
    if (!live.connected && !hasStrapWearable) return
    if (live.connected) { live.start({ classId: att?.class_id || null, attendanceId: att?.id || null }); setLiveHrPrompt({ already: true }); setTimeout(() => setLiveHrPrompt(p => p?.already ? null : p), isIosBluefy() ? 6000 : 2500) }
    else setPendingLiveHr({ classId: att?.class_id || null, attendanceId: att?.id || null, whoop: (wearableConnections || []).some(c => c.provider === 'whoop') })
  }
  // the live heart rate question waits until the weigh-in after check in has been saved or skipped
  useEffect(() => {
    if (pendingLiveHr && !showWeightCheckPrompt) { setLiveHrPrompt(pendingLiveHr); setPendingLiveHr(null) }
  }, [pendingLiveHr, showWeightCheckPrompt])

  // athlete adds / removes their OWN winning ways, techniques or losing ways (saved in their PDP notes,
  // remembered as theirs so the coach sees 👤 and the athlete can't change the coach's ones)
  async function saveWw(key, text, add) {
    const t = String(text || '').trim(); if (!t || !student?.id) return
    const cur = apData?.pdp_notes || {}
    const list = cur[key] || [], added = { ...(cur.__athlete_added || {}) }
    if (add && list.includes(t)) return
    const nextList = add ? [...list, t] : list.filter(x => x !== t)
    added[key] = add ? [...(added[key] || []), t] : (added[key] || []).filter(x => x !== t)
    const updated = { ...cur, [key]: nextList, __athlete_added: added }
    setApData(a => ({ ...(a || {}), pdp_notes: updated }))   // shows straight away
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, pdp_notes: updated }, { onConflict: 'student_id' })
    if (error) { alert('Could not save: ' + error.message); setApData(a => ({ ...(a || {}), pdp_notes: cur })) }
  }

  async function checkOutNow() {
    setShowWeightCheckPrompt('out')
    setWeightCheckValue('')
  }

  // Save a note tied to one specific session (a specific class on a
  // specific date) -- reuses the same attendance.note field the
  // coach's own session notes already use, so a note written here
  // shows up there too. Works even if the athlete never checks in for
  // that session -- if no attendance row exists yet, one is created
  // purely to hold the note, marked "excused" (present: false) so it's
  // never counted as an actual attendance anywhere else in the app.
  // Takes explicit params rather than reading from one specific popup's
  // state, so both the calendar's day-detail popup and the Weekly
  // Timetable's own session popup can share this same function.
  async function saveSessionNote({ attendanceId, dateStr, classId, noteText, onSaved }) {
    setSavingSessionNote(true)
    if (attendanceId) {
      const { error } = await supabase.from('attendance').update({ note: noteText }).eq('id', attendanceId)
      setSavingSessionNote(false)
      if (error) { alert('Error saving note: ' + error.message); return }
      setAttendanceData(prev => prev.map(a => a.id === attendanceId ? { ...a, note: noteText } : a))
      onSaved?.(attendanceId)
    } else {
      const { data, error } = await supabase.from('attendance').insert({
        student_id: student.id, present: false, attendance_type: 'excused',
        session_date: dateStr, attended_at: new Date().toISOString(),
        class_id: classId, note: noteText,
      }).select().single()
      setSavingSessionNote(false)
      if (error) { alert('Error saving note: ' + error.message); return }
      setAttendanceData(prev => [...prev, data])
      onSaved?.(data.id)
    }
  }

  async function saveSessionNoteForModal() {
    if (!sessionNoteModal) return
    saveSessionNote({
      attendanceId: sessionNoteModal.attendanceId, dateStr: sessionNoteModal.dateStr, classId: sessionNoteModal.classId,
      noteText: sessionNoteDraft,
      onSaved: id => setSessionNoteModal(m => ({ ...m, attendanceId: id })),
    })
  }

  // Checking in directly from the day-detail/session-note panel --
  // this is for a SPECIFIC known class (picked from that day's
  // schedule), so it doesn't need the auto-detection checkInNow()
  // uses for the generic "Check in" button. If a note-only row already
  // exists for this session (saved before checking in), that same row
  // is upgraded into a real check-in rather than inserting a second
  // row, which the database wouldn't allow for the same class+date anyway.
  async function checkInForSessionModal() {
    if (!sessionNoteModal || !student) return
    const nowIso = new Date().toISOString()
    if (sessionNoteModal.attendanceId) {
      const { error } = await supabase.from('attendance')
        .update({ present: true, attendance_type: 'attended', self_checked_in: true, attended_at: nowIso })
        .eq('id', sessionNoteModal.attendanceId)
      if (error) { alert('Error checking in: ' + error.message); return }
      setAttendanceData(prev => prev.map(a => a.id === sessionNoteModal.attendanceId ? { ...a, present: true, attendance_type: 'attended', self_checked_in: true, attended_at: nowIso } : a))
      setSessionNoteModal(m => ({ ...m, selfCheckedIn: true, checkedOutAt: null, attendedAt: nowIso, attendanceType: 'attended' }))
      if (sessionNoteModal.dateStr === new Date().toISOString().split('T')[0]) { awardHousePoints('checkin', classLabelFor(sessionNoteModal.classId)); offerLiveHr({ id: sessionNoteModal.attendanceId, class_id: sessionNoteModal.classId }) }
      return
    }
    const { data, error } = await supabase.from('attendance').insert({
      student_id: student.id, present: true, attendance_type: 'attended',
      session_date: sessionNoteModal.dateStr, attended_at: nowIso,
      self_checked_in: true, class_id: sessionNoteModal.classId, note: sessionNoteDraft || null,
    }).select().single()
    if (error) { alert('Error checking in: ' + error.message); return }
    setAttendanceData(prev => [...prev, data])
    setSessionNoteModal(m => ({ ...m, attendanceId: data.id, checkedOutAt: null, selfCheckedIn: true, attendedAt: nowIso, attendanceType: 'attended' }))
    if (sessionNoteModal.dateStr === new Date().toISOString().split('T')[0]) { awardHousePoints('checkin', classLabelFor(sessionNoteModal.classId)); offerLiveHr(data) }
  }

  async function checkOutForSessionModal() {
    if (!sessionNoteModal?.attendanceId) return
    const { error } = await updateMyAttendance(sessionNoteModal.attendanceId, { checked_out_at: new Date().toISOString() })
    if (error) { alert('Error checking out: ' + error.message); return }
    setAttendanceData(prev => prev.map(a => a.id === sessionNoteModal.attendanceId ? { ...a, checked_out_at: new Date().toISOString() } : a))
    setSessionNoteModal(m => ({ ...m, checkedOutAt: new Date().toISOString() }))
    if (sessionNoteModal.dateStr === new Date().toISOString().split('T')[0]) awardHousePoints('checkout', classLabelFor(sessionNoteModal.classId))
    // checking out ends the class heart rate recording and saves it
    if (live.recording) live.stop().then(sum => { if (sum) saveHrSession(sum) }).catch(() => {})
  }

  // Register-marked attendance (a coach ticking someone present rather
  // than the athlete self-checking-in) stamps attended_at as a
  // placeholder noon timestamp, not a real check-in time -- for hours/
  // duration purposes, the class's own scheduled start time is a far
  // more meaningful stand-in. A genuine self check-in's real timestamp
  // is always used as-is.
  function getEffectiveCheckin(attendance, classInfo) {
    if (!attendance?.attended_at) return null
    if (attendance.self_checked_in) return new Date(attendance.attended_at)
    if (classInfo?.start_time) return new Date(attendance.session_date + 'T' + classInfo.start_time)
    return new Date(attendance.attended_at)
  }
  // Effective check-out: the real one if they checked out, or -- if the
  // session's scheduled end time has already passed and nobody checked
  // them out (forgot) -- the session's end time as a stand-in, purely
  // for duration/hours calculations. This is computed on read, never
  // written to the database, so it never overrides a genuine manual
  // check-out (e.g. someone leaving early stays exactly as they
  // recorded it). Per-date coach overrides (a session running over)
  // take priority over the class's normal scheduled end time.
  function getEffectiveCheckout(attendance, classInfo) {
    if (!attendance?.attended_at) return null
    if (attendance.checked_out_at) return new Date(attendance.checked_out_at)
    const override = classInfo?.session_end_overrides?.[attendance.session_date]
    const endTimeStr = override || classInfo?.end_time
    if (!endTimeStr) return null // nothing to fall back on -- still counts as in progress
    const sessionEnd = new Date(attendance.session_date + 'T' + endTimeStr)
    if (sessionEnd > new Date()) return null // session hasn't ended yet
    return sessionEnd
  }
  // Hours trained for one attendance record -- null if the session is
  // still in progress (no effective check-out yet), not zero, so
  // callers can tell "not finished" apart from "zero duration".
  function getSessionHours(attendance, classInfo) {
    const start = getEffectiveCheckin(attendance, classInfo)
    const end = getEffectiveCheckout(attendance, classInfo)
    if (!start || !end) return null
    return Math.max(0, (end - start) / (1000 * 60 * 60))
  }

  // Uploads a photo/video attached to a specific question's entry for
  // today -- tagged with section/question/date so it's tied to that
  // entry, but stored in the same media_files array the athlete's own
  // "Media" gallery tab already reads from, so it shows up there too
  // alongside everything else they've uploaded.
  const mediaFileRef = useRef(null)
  const mediaDocsRef = useRef(null) // 📁 Files / Dropbox picker for question photos / videos
  const mediaCameraRef = useRef(null)
  const mediaTargetRef = useRef(null)
  const [mediaViewer, setMediaViewer] = useState(null) // { items, index }
  // Background uploads: files upload while the athlete carries on using the app (other
  // questions, tabs, pages). A small tracker shows progress; several can run at once.
  // Saving the list of files is done one at a time so parallel uploads never overwrite each other.
  const [bgUploads, setBgUploads] = useState([]) // { id, name, status: 'up'|'done'|'fail', error, retry }
  const mediaSaveChain = useRef(Promise.resolve())
  useEffect(() => {
    const busy = bgUploads.some(u => u.status === 'up')
    if (!busy) return
    const warn = e => { e.preventDefault(); e.returnValue = '' } // leaving the app mid-upload would cancel it
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [bgUploads])
  function uploadQuestionMedia(sectionKey, questionLabel, file) {
    if (!student || !file) return
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const run = async () => {
      setBgUploads(u => [...u.filter(x => x.id !== id), { id, name: file.name || 'file', status: 'up' }])
      // storage keys don't like spaces / brackets / emoji in phone file names
      const safeName = (file.name || 'upload').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80)
      const path = `athletes/${student.id}/${Date.now()}-${safeName}`
      const { error } = await supabase.storage.from('athlete-media').upload(path, file, { contentType: file.type || undefined })
      if (error) {
        const msg = error.message + (/size|large|exceed/i.test(error.message) ? ' -- the file is too big; trim the video or send a shorter clip.' : '')
        setBgUploads(u => u.map(x => x.id === id ? { ...x, status: 'fail', error: msg, retry: run } : x)); return
      }
      const { data: urlData } = supabase.storage.from('athlete-media').getPublicUrl(path)
      const entry = { name: file.name, url: urlData.publicUrl, type: file.type, uploaded_at: new Date().toISOString(),
        section_key: sectionKey, question_label: questionLabel, session_date: new Date().toISOString().split('T')[0] }
      // add to the athlete's file list (queued so parallel uploads don't clash)
      mediaSaveChain.current = mediaSaveChain.current.then(async () => {
        const { data: cur } = await supabase.from('athlete_profiles').select('media_files').eq('student_id', student.id).maybeSingle()
        const updated = [...(cur?.media_files || []), entry]
        const { error: saveError } = await supabase.from('athlete_profiles').upsert({ student_id: student.id, media_files: updated }, { onConflict: 'student_id' })
        if (saveError) { setBgUploads(u => u.map(x => x.id === id ? { ...x, status: 'fail', error: saveError.message, retry: run } : x)); return }
        setApData(p => ({ ...(p || {}), media_files: updated }))
        setBgUploads(u => u.map(x => x.id === id ? { ...x, status: 'done' } : x))
        setTimeout(() => setBgUploads(u => u.filter(x => x.id !== id)), 4000)
      }).catch(() => {})
    }
    run()
  }
  // Reusable "attach photo/video" block for a question's expanded detail
  // view -- separate Upload file / Take photo-video buttons (the second
  // uses capture="environment" to open the camera directly on mobile),
  // plus thumbnails of anything already attached to today's entry for
  // this exact question.
  // Photo / video / file uploads are off for athletes under 18 -- and when no date of
  // birth is recorded, to be safe. Covers question uploads, notes (scan / photo / video)
  // and the Media tab. Nothing already uploaded is removed.
  const uploadsBlocked = (() => {
    const dob = student?.members?.date_of_birth
    if (!dob) return true
    const b = new Date(String(dob).slice(0, 10) + 'T12:00:00'), n = new Date()
    let a = n.getFullYear() - b.getFullYear()
    if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--
    return a < 18
  })()
  function openMediaPicker(sectionKey, questionLabel, camera) {
    mediaTargetRef.current = { sectionKey, questionLabel }
    ;(camera === 'files' ? mediaDocsRef : camera ? mediaCameraRef : mediaFileRef).current?.click()
  }
  // Question cards: "📅 Add to timetable" -- pick the day(s), attach to one of your sessions
  // on that day (goes into that session's notes) or set a time; repeats every week.
  function QuestionToTimetable({ questionLabel }) {
    const active = athleteTimetableModal?.fromQuestion && athleteTimetableModal.item === questionLabel
    const already = !!timetableEntry('what_to_do', questionLabel)
    return (
      <div>
        <button type="button" className="btn btn-sm neon-media-btn" title={already ? 'On your timetable -- change' : 'Add to timetable'} aria-label="Add to timetable" onClick={() => {
          setSchedWizardStep('days'); setSchedWizardDays([]); setSchedWizardTime('')
          setAthleteTimetableModal(active ? null : { sectionKey: 'what_to_do', item: questionLabel, fromQuestion: true })
        }}>📅{already ? ' ✓' : ''}</button>
        {active && <div style={{ marginTop: 8 }}>{ScheduleWizardPanel()}</div>}
      </div>
    )
  }
  // photo / video attach + Add to timetable as small icon buttons only (no text)
  function QuestionMediaUpload(props) {
    // one line: ⬆ 📷 📅 on the left, ← Back on the right (wraps only while the timetable picker is open)
    return <div className="kc-q-tools" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: athleteTimetableModal?.fromQuestion ? 'wrap' : 'nowrap', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>{QuestionMediaUploadInner(props)}<QuestionToTimetable questionLabel={props.questionLabel} />
      {/* ✓ Save: saves anything typed but not saved yet, says so, and closes the question (stays in the section, not home).
          Everything already auto-saves -- this just makes it clear. */}
      <button type="button" className="btn btn-sm kc-q-save" style={{ marginLeft: 'auto', alignSelf: 'center', flexShrink: 0, whiteSpace: 'nowrap', background: 'var(--kc-sec, #22B14C)', borderColor: 'var(--kc-sec, #22B14C)', color: '#0A0A0A', fontWeight: 900 }} aria-label="Save and close"
        onClick={e => {
          const sec = e.currentTarget.closest('.kc-bh-openwrap, .neon-pillar-quad > div, .neon-foundation-wrap') || document
          const q = e.currentTarget.closest('.neon-qpanel, .card') || sec
          q.querySelectorAll('[data-kc-savable][data-dirty="1"]').forEach(f => { if (String(f.value || '').trim()) f.parentElement?.querySelector('[data-kc-save]')?.click() })
          try { document.activeElement?.blur?.() } catch { /* */ }
          flashSaved('✓ Saved')
          setTimeout(() => { (sec.querySelector('.neon-q.is-active') || document.querySelector('.neon-q.is-active'))?.click() }, 350)
        }}>✓ SAVE</button>
      {/* ← Back: close this question and go back to the section's questions */}
      <button type="button" className="btn btn-sm" style={{  alignSelf: 'center', flexShrink: 0, whiteSpace: 'nowrap' }} aria-label="Back to the questions"
        onClick={e => { const sec = e.currentTarget.closest('.kc-bh-openwrap, .neon-pillar-quad > div, .neon-foundation-wrap') || document; (sec.querySelector('.neon-q.is-active') || document.querySelector('.neon-q.is-active'))?.click() }}>← Back</button>
    </div>
  }
  function QuestionMediaUploadInner({ sectionKey, questionLabel }) {
    if (uploadsBlocked) return null // under 18 (or no date of birth): no photo / video uploads
    const todayStr = new Date().toISOString().split('T')[0]
    const busy = false // uploads run in the background -- buttons stay usable
    const attached = (apData?.media_files || []).filter(f => f.section_key === sectionKey && f.question_label === questionLabel && f.session_date === todayStr)
    return (
      <div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm neon-media-btn" disabled={busy} title="Photos, Files, Dropbox, Drive…" onClick={() => openMediaPicker(sectionKey, questionLabel, 'files')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
          </button>
          <button type="button" className="btn btn-sm neon-media-btn" disabled={busy} onClick={() => openMediaPicker(sectionKey, questionLabel, true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>
          </button>

        </div>
        {attached.length > 0 && (
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {attached.map((f, i) => (
              <a key={i} href={f.url} onClick={e => { e.preventDefault(); setMediaViewer({ items: attached, index: i }) }}>
                {f.type?.startsWith('image') ? (
                  <img src={f.url} alt={f.name} style={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }} />
                ) : (
                  <div style={{ width: 50, height: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, background: 'var(--bg-secondary)', borderRadius: 6, border: '1px solid var(--border)' }}>
                    {f.type?.includes('video') ? '🎥' : '📄'}
                  </div>
                )}
              </a>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Backs out of whatever the weight-check prompt was for. For a check-in,
  // that means actually undoing it -- the attendance row was already
  // created the moment "Check in"/"Full Kit" was pressed, so cancelling
  // here deletes it rather than leaving a stray record behind. For a
  // check-out, nothing has been written yet at this point, so cancelling
  // just closes the prompt and leaves the athlete still checked in.
  async function cancelCheckInPrompt() {
    if (showWeightCheckPrompt === 'in' && activeCheckIn) {
      // .select() so we can tell a genuine delete apart from a delete
      // that silently matched zero rows (e.g. an RLS policy blocking it,
      // or the row having already been removed) -- both look identical
      // otherwise, since neither raises an error.
      const { data, error } = await supabase.from('attendance').delete().eq('id', activeCheckIn.id).select()
      if (error) { alert('Error cancelling check-in: ' + error.message); return }
      if (!data?.length) {
        alert("Couldn't cancel this check-in — it may be too old to cancel yourself. Ask a coach to remove it if needed.")
        return
      }
      setAttendanceData(prev => prev.filter(a => a.id !== activeCheckIn.id))
      setActiveCheckIn(null)
    }
    setShowWeightCheckPrompt(null)
    setWeightCheckValue('')
    setFullKitChecked(false)
  }

  // Own check-in changes go through kc_my_attendance_update (own entries, today/yesterday, a few
  // fields only) -- direct updates are blocked for entries a coach marked. Falls back to the old
  // direct update if that function isn't installed yet. Returns { data: [rows], error }.
  async function updateMyAttendance(id, changes) {
    const r = await supabase.rpc('kc_my_attendance_update', { p_id: id, p_changes: changes })
    if (!r.error) return { data: r.data || [], error: null }
    if (r.error.code === 'PGRST202' || /could not find the function/i.test(r.error.message || '')) {
      const d = await supabase.from('attendance').update(changes).eq('id', id).select()
      return { data: d.data || [], error: d.error }
    }
    return { data: [], error: r.error }
  }

  // ── 📱 Screen free from a screenshot: Digital Wellbeing / Screen Time total read by the AI reader,
  // turned into screen-free hours (24 - screen time). Typing it in still works as before.
  const [stBusy, setStBusy] = useState(false), [stMsg, setStMsg] = useState('')
  async function readScreenTime(file) {
    if (!file) return
    setStBusy(true); setStMsg('Reading your screen time…')
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file) })
      const sc = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas')
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      const dataUrl = c.toDataURL('image/jpeg', 0.85)
      const r = await fetch('/.netlify/functions/read-screen-time', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: dataUrl.split(',')[1] }) })
      const out = await r.json().catch(() => ({}))
      if (out.mins != null) {
        const st = `${Math.floor(out.mins / 60)}h ${out.mins % 60}m`
        const free = Math.max(0, Math.round((24 - out.mins / 60) * 2) / 2)
        saveWellbeingField('screenFree', () => ({ hours: '', custom: `${free} hours`, screenTime: st, source: 'screenshot' }))
        setStMsg(`📱 Read ${st} screen time${out.period === 'avg' ? ' (daily average)' : ''} → ${free} hrs screen free. Change it below if it's not right.`)
      } else setStMsg(out.error || 'Couldn\u2019t read a total -- make sure the screenshot shows the screen time total, or type it in below.')
    } catch { setStMsg('Could not read the screenshot -- try again or type it in.') }
    setStBusy(false)
  }

  // ── 📷 Scan the scales: photo -> weight read by the AI reader (Netlify function), photo kept as proof ──
  const scaleCamRef = useRef(null)
  const [scalePhoto, setScalePhoto] = useState(null)   // { blob, preview, readKg }
  async function scanScales(file) {
    setScaleBusy(true); setScaleMsg('Reading the scales…')
    try {
      // shrink to ~1024px so it's quick to send (and cheap to read)
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file) })
      const sc = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas')
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      const dataUrl = c.toDataURL('image/jpeg', 0.8)
      const blob = await (await fetch(dataUrl)).blob()
      const r = await fetch('/.netlify/functions/read-scale', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: dataUrl.split(',')[1] }) })
      const out = await r.json().catch(() => ({}))
      setScalePhoto({ blob, preview: dataUrl, readKg: out.kg ?? null })
      if (out.kg) { setWeightCheckValue(String(out.kg)); setScaleMsg(`⚖️ Read ${out.kg} kg -- check it matches, then Save.`) }
      else setScaleMsg(out.error || 'Couldn\u2019t read the number -- try again a bit closer, or type it in (the photo is kept).')
    } catch (e) { setScaleMsg('Could not read the photo -- try again.') }
    setScaleBusy(false)
  }
  async function saveScalePhoto() {
    const p = scalePhoto; if (!p || !student) return
    const kind = showWeightCheckPrompt === 'out' ? 'out' : 'in', date = new Date().toISOString().split('T')[0]
    const path = `${student.id}/${date}-${kind}-${Date.now()}.jpg`
    const { error } = await supabase.storage.from('weigh-ins').upload(path, p.blob, { contentType: 'image/jpeg' })
    if (!error) supabase.from('weigh_in_photos').insert({ student_id: student.id, session_date: date, kind, path, kg: parseFloat(weightCheckValue) || null, read_kg: p.readKg }).then(() => {}, () => {})
    setScalePhoto(null); setScaleMsg('')
  }
  async function submitWeightCheck(skip = false) {
    if (!activeCheckIn) { setShowWeightCheckPrompt(null); return }
    setCheckingIn(true)
    const field = showWeightCheckPrompt === 'in' ? 'weight_before' : 'weight_after'
    const updates = { [field]: skip || !weightCheckValue.trim() ? null : parseFloat(weightCheckValue) }
    if (updates[field] != null && !confirmWeight(updates[field], activeCheckIn?.weight_before ?? student?.weight_kg)) { setCheckingIn(false); return }   // typo check
    if (showWeightCheckPrompt === 'out') updates.checked_out_at = new Date().toISOString()
    // Full kit is decided here via the checkbox rather than a separate
    // button pressed before checking in -- only applies at check-in.
    if (showWeightCheckPrompt === 'in') updates.attendance_type = fullKitChecked ? 'full_kit' : 'attended'

    // .select() so a silently-blocked update (e.g. an RLS policy not
    // matching, or the row no longer existing) can be told apart from
    // a genuine success -- both look identical otherwise, since
    // neither raises an error, and the checkout would otherwise just
    // quietly revert once the UI re-syncs with the real, unchanged row.
    const { data, error } = await updateMyAttendance(activeCheckIn.id, updates)
    // Android app: check-out ends the class heart rate recording and saves it to today
    if (!error && showWeightCheckPrompt === 'out' && live.recording) {
      live.stop().then(sum => { if (sum) saveHrSession(sum) }).catch(() => {})
    }
    if (!error && showWeightCheckPrompt === 'out' && NativeHr.isNativeHr()) {
      NativeHr.status().then(async st => {
        if (!st.recording) return
        const hr = await NativeHr.stop(athleteMaxHr())
        if ((hr.samples || 0) >= 5) {
          await saveHrSession({ minutes: hr.minutes, avg: hr.avg, max: hr.max, zones: hr.zones, maxHr: athleteMaxHr(), device: NativeHr.savedStrap()?.name, classId: activeCheckIn?.class_id || null })
          supabase.from('hr_sessions').insert({ student_id: student.id, session_date: new Date().toISOString().split('T')[0], class_id: activeCheckIn?.class_id || null, attendance_id: activeCheckIn?.id || null,
            minutes: hr.minutes, avg_hr: hr.avg, max_hr: hr.max, avg_pct: Math.round(hr.avg * 100 / athleteMaxHr()), max_pct: Math.round(hr.max * 100 / athleteMaxHr()), zones: hr.zones, device: NativeHr.savedStrap()?.name || null }).then(() => {}, () => {})
        }
      }).catch(() => {})
    }
    if (error) {
      alert('Error saving: ' + error.message)
    } else if (!data?.length) {
      alert("Couldn't save this — it may be too old to update yourself. Ask a coach if this keeps happening.")
    } else {
      // Also sync students.weight_kg from the latest weigh-in, same as elsewhere in the app
      if (updates[field] != null) {
        // own weigh-in via the database function (athletes can't write the students table directly)
        const { error: wErr } = await supabase.rpc('kc_set_my_weight', { p_kg: updates[field] })
        if (wErr) await supabase.from('students').update({ weight_kg: updates[field] }).eq('id', student.id)
      }
      // Also sync into today's fit2fight_sessions row (weight_before/
      // weight_after), same fields the standalone logger and Results
      // page read from -- previously this only ever wrote to the
      // attendance row, so a weigh-in done via check-in/check-out never
      // actually showed up anywhere in Results.
      if (updates[field] != null) {
        const todaysDate = new Date().toISOString().split('T')[0]
        const existingSession = sessions.find(s => s.session_date === todaysDate)
        if (existingSession) {
          await supabase.from('fit2fight_sessions').update({ [field]: updates[field] }).eq('id', existingSession.id)
          setSessions(prev => prev.map(s => s.id === existingSession.id ? { ...s, [field]: updates[field] } : s))
        } else {
          const { data: newSession } = await supabase.from('fit2fight_sessions')
            .insert({ student_id: student.id, session_date: todaysDate, [field]: updates[field] })
            .select().single()
          if (newSession) setSessions(prev => [newSession, ...prev])
        }
      }
      setAttendanceData(prev => prev.map(a => a.id === activeCheckIn.id ? { ...a, ...updates } : a))
      // points: weigh in / weigh out (only when a weight was entered), check out
      const cl = classLabelFor(activeCheckIn.class_id)
      if (updates[field] != null) {
        // weigh in / weigh out points count ONCE a day -- a second session the same day (e.g. Khaos then KRBA) doesn't score again
        const kind = showWeightCheckPrompt === 'in' ? 'Weigh in' : 'Weigh out'
        const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0)
        const { data: already } = await supabase.from('points_log').select('id').eq('student_id', student.id).like('point_type', `${kind}%`).gte('awarded_at', dayStart.toISOString()).limit(1)
        if (!already?.length) await awardHousePoints(showWeightCheckPrompt === 'in' ? 'weigh_in' : 'weigh_out', cl)
      }
      if (showWeightCheckPrompt === 'out') {
        await awardHousePoints('checkout', cl)
        // ✓ full check-in bonus: checked in, weighed in, weighed out and checked out for this class
        if (activeCheckIn.weight_before != null && updates.weight_after != null) await awardHousePoints('full_checkin', cl)
      }
      if (showWeightCheckPrompt === 'in') {
        setCheckedInMsg(updates.attendance_type === 'full_kit' ? '✓ Checked in — Full Kit!' : '✓ Checked in!')
        setTimeout(() => setCheckedInMsg(null), 3000)
      } else {
        setCheckedInMsg('✓ Checked out!')
        setTimeout(() => setCheckedInMsg(null), 3000)
        setActiveCheckIn(null)
      }
    }
    setShowWeightCheckPrompt(null)
    setCheckingIn(false)
    setFullKitChecked(false)
  }

  if (loading) return <div className="loading">Loading…</div>

  // Safe values - all null-safe
  const m         = student?.members || null
  const houseName = student?.house_name || m?.houses?.name || null
  const colour    = HOUSE_COLOURS[houseName] || '#378ADD'
  const initials  = m ? `${m.first_name?.[0] || ''}${m.last_name?.[0] || ''}`.toUpperCase() : '?'
  const age       = m?.date_of_birth ? Math.floor((Date.now() - new Date(m.date_of_birth)) / (365.25*24*60*60*1000)) : null
  const totalPts  = Array.isArray(points) ? points.reduce((s, p) => s + (p?.points_awarded || 0), 0) : 0
  // "To do" sections are always visible live (read directly from the
  // coach's pdp_notes) -- everything else (Notes/Maintain/Work-on)
  // still requires the coach to explicitly "send" it, read from
  // pdp_shared as before.
  const shared = (() => {
    const merged = { ...(apData?.pdp_shared || {}) }
    const notesRaw = pdpForAthlete(apData?.pdp_notes)
    Object.keys(notesRaw).forEach(key => {
      if (key === 'what_to_do' || key.endsWith('_what_to_do')) merged[key] = notesRaw[key]
    })
    return merged
  })()
  const pdp       = pdpForAthlete(apData?.pdp_notes)

  let houseRank = null, houseTotalPoints = null, contributionPct = null, positionInHouse = null, overallPosition = null, individualPointsPct = null
  try {
    const safeHouses = Array.isArray(houses) ? houses : []
    const safeRankList = Array.isArray(rankList) ? rankList : []
    const sortedHouses = [...safeHouses].sort((a, b) => (b?.points || 0) - (a?.points || 0))
    houseRank = houseName ? sortedHouses.findIndex(h => h?.name === houseName) + 1 : null
    houseTotalPoints = houseName ? (sortedHouses.find(h => h?.name === houseName)?.points || 0) : null
    contributionPct = (houseTotalPoints && student?.house_points)
      ? ((student.house_points / houseTotalPoints) * 100).toFixed(1) : null
    const sameHouseSorted = safeRankList
      .filter(s => s?.members?.houses?.name === houseName)
      .sort((a, b) => (b?.house_points || 0) - (a?.house_points || 0))
    positionInHouse = student ? sameHouseSorted.findIndex(s => s?.id === student.id) + 1 : null
    const safeTotals = truePointTotals || {}
    const overallSorted = [...safeRankList].sort((a, b) => (safeTotals[b?.id] || 0) - (safeTotals[a?.id] || 0))
    overallPosition = student ? overallSorted.findIndex(s => s?.id === student.id) + 1 : null
    const totalIndividualPoints = safeRankList.reduce((sum, s) => sum + (s?.individual_points || 0), 0)
    individualPointsPct = (totalIndividualPoints && student?.individual_points)
      ? ((student.individual_points / totalIndividualPoints) * 100).toFixed(1) : null
  } catch (e) {
    console.error('AthleteApp header calc error:', e)
  }

  const TABS = [
    ['home',      '🏠 Home'],
    ['sessions',  '📅 Schedule'],
    ['fit2fight', '🕸️ Performance'],
    ['pdp',       '🎯 My PDP'],
    ['reports',   '📊 Results'],
    ['points',    '⭐ Points'],
  ]

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: '20px 16px', minHeight: '100vh' }}>

      {saveConfirmation && (
        <div style={{
          position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 16px)', left: '50%', transform: 'translateX(-50%)', zIndex: 300,
          background: '#1D9E75', color: '#fff', fontWeight: 600, fontSize: 15,
          padding: '12px 22px', borderRadius: 24, boxShadow: '0 6px 20px rgba(0,0,0,0.3)',
          pointerEvents: 'none', maxWidth: 'calc(100vw - 32px)', textAlign: 'center',
          animation: 'toastIn 0.18s ease-out',
        }} role="status" aria-live="polite">
          <style>{'@keyframes toastIn { from { opacity: 0; transform: translate(-50%, -8px) } to { opacity: 1; transform: translate(-50%, 0) } }'}</style>
          {saveConfirmation}
        </div>
      )}

      {needsTermsAgreement && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 520, maxHeight: 'calc(var(--kc-vh, 1vh) * 85)', display: 'flex', flexDirection: 'column', padding: 0 }}>
            <div style={{ padding: '18px 20px 10px', borderBottom: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>User Agreement, Confidentiality & Health Disclaimer</h2>
              <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>Please read before continuing — this only appears once.</p>
            </div>
            <div style={{ padding: '14px 20px', overflowY: 'auto', flex: 1, fontSize: 12.5, lineHeight: 1.6, color: 'var(--text)' }}>
              <p>Welcome to KR Centre. By creating an account, signing in, accessing, or using this App, you acknowledge that you have read, understood, and agree to be legally bound by this Agreement. If you do not agree, you must not access or use the App.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>1. Acceptance of Terms</h3>
              <p>By selecting "I Agree", creating an account, signing in, or continuing to use the App, you accept and agree to comply with this Agreement and any future updates.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>2. Purpose</h3>
              <p>This App is provided for authorised users to access training resources, information, services, and other features offered by KR Centre. The App may include beta or pre-release features which are still under development.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>3. Beta Software</h3>
              <p>Some features may be experimental or unfinished. You acknowledge that features may change or be removed, the App may contain bugs or errors, downtime may occur, and your feedback may be used to improve future versions.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>4. Confidentiality & Non-Disclosure</h3>
              <p>This App contains confidential and proprietary information belonging exclusively to KR Centre. You agree that you will:</p>
              <ul style={{ paddingLeft: 18, margin: '6px 0' }}>
                <li>Keep all non-public information relating to the App confidential.</li>
                <li>Not disclose, publish, discuss, distribute or communicate confidential information to anyone without prior written permission.</li>
                <li>Not share screenshots, photographs, videos, screen recordings or demonstrations unless authorised.</li>
                <li>Not share login details or allow another person to access your account.</li>
                <li>Not copy, reproduce, modify or imitate any part of the App.</li>
                <li>Not reverse engineer, decompile or attempt to discover the source code, software architecture, databases, security systems or algorithms.</li>
                <li>Not use confidential information for commercial or competitive purposes.</li>
                <li>Take reasonable steps to protect confidential information.</li>
              </ul>
              <p>Confidential information includes but is not limited to: source code, software, user interface, user experience, graphics, logos, branding, business strategies, databases, documentation, future developments, unreleased features, training systems, and any information not publicly available.</p>
              <p>These confidentiality obligations continue even after your account is closed or access ends, until the information becomes lawfully public or written permission is provided by KR Centre.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>5. Intellectual Property</h3>
              <p>All software, content, databases, graphics, logos, trademarks, branding, videos, images, documents, training material, coaching methods, text and other intellectual property remain the exclusive property of KR Centre. Nothing within this Agreement transfers ownership or grants permission to copy, reproduce, distribute, sell, licence or commercially exploit any part of the App.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>6. Acceptable Use</h3>
              <p>You agree that you will not: break any laws; harass or abuse other users; upload malicious software; attempt to hack the App; circumvent security measures; use bots or automated software; scrape or extract data; copy the database; create competing products using information from the App; share accounts; impersonate another user; sell access to your account; or attempt to bypass subscriptions or payments.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>7. Feedback</h3>
              <p>Suggestions, comments, bug reports and recommendations submitted through the App may be used by KR Centre without payment or restriction.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>8. Account Responsibility</h3>
              <p>You are responsible for maintaining the security of your account, keeping your password confidential, ensuring information on your account remains accurate, and reporting unauthorised access immediately.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>9. Privacy & Data Protection</h3>
              <p>We take reasonable measures to protect your personal information. Certain personal information may be collected to operate the App and will only be used in accordance with our Privacy Policy. You are responsible for ensuring any information you provide is accurate. We will take reasonable steps to protect stored information, but no electronic system can be guaranteed completely secure. Where applicable, personal data will be handled in accordance with UK GDPR and the Data Protection Act 2018.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>10. Physical Activity, Health & Coaching Disclaimer</h3>
              <p>This App may contain training programmes, fitness guidance, exercise demonstrations, boxing, kickboxing, combat sports instruction, nutrition advice and other physical activity content. By using this App you acknowledge that:</p>
              <ul style={{ paddingLeft: 18, margin: '6px 0' }}>
                <li>You participate in all physical activity entirely at your own risk.</li>
                <li>You are responsible for ensuring you are medically fit before beginning any exercise programme.</li>
                <li>If you have any injury, illness or medical condition you should seek advice from a qualified healthcare professional before participating.</li>
                <li>You should always discuss new training methods, techniques or programmes with your qualified coach, instructor or trainer before attempting them.</li>
                <li>Training should only be performed within your own ability and experience and, where appropriate, under qualified supervision.</li>
                <li>Stop exercising immediately if you experience pain, dizziness, fainting, chest pain, breathing difficulties or any unusual symptoms and seek appropriate medical advice.</li>
              </ul>
              <p>Neither KR Centre, its owners, coaches, instructors, contributors, employees nor affiliates accept responsibility for injuries, illness, loss or damage arising from the use of the App except where liability cannot legally be excluded. All information provided is intended for educational purposes only and does not replace professional medical advice or qualified coaching.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>11. Suspension & Termination</h3>
              <p>We may suspend or permanently terminate your account immediately if you breach this Agreement, misuse the App, share confidential information, attempt to copy the App, engage in unlawful activity, or interfere with the operation or security of the App.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>12. Disclaimer</h3>
              <p>The App is provided "as is" and "as available." We do not guarantee uninterrupted access, error-free operation or that all information will always be accurate or complete.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>13. Limitation of Liability</h3>
              <p>To the fullest extent permitted by law, KR Centre, its owners, employees, coaches, contributors and affiliates shall not be liable for any indirect, incidental, consequential or special damages arising from the use of the App.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>14. Changes to this Agreement</h3>
              <p>We reserve the right to update these Terms at any time. Continued use of the App after changes have been published constitutes acceptance of the updated Agreement.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>15. Governing Law</h3>
              <p>These Terms shall be governed by the laws of England and Wales. Any disputes shall be subject to the exclusive jurisdiction of the courts of England and Wales.</p>

              <h3 style={{ fontSize: 13, marginTop: 16 }}>16. Acceptance</h3>
              <p>By selecting "I Agree" you confirm that you have read and understood this Agreement, agree to comply with its Terms, understand your confidentiality and non-disclosure obligations, acknowledge that all intellectual property belongs to KR Centre, accept responsibility for your own health and physical activity, understand that training advice should be used alongside guidance from your qualified coach or trainer, and understand that unauthorised copying, disclosure, reverse engineering or misuse of the App may result in immediate termination of your account and may lead to legal action where appropriate.</p>
            </div>
            <div style={{ padding: '14px 20px', borderTop: '1px solid var(--border)' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, cursor: 'pointer', marginBottom: 12 }}>
                <input type="checkbox" checked={termsChecked} onChange={e => setTermsChecked(e.target.checked)} style={{ marginTop: 2 }} />
                I have read, understood and agree to the User Agreement, Confidentiality, Non-Disclosure & Health Disclaimer.
              </label>
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={!termsChecked || acceptingTerms} onClick={acceptTerms}>
                {acceptingTerms ? 'Saving…' : 'I Agree — Continue'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        {isStaff ? (
          <Link to="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)', textDecoration: 'none' }}>
            ← Back to main site
          </Link>
        ) : <span />}
        <button type="button" onClick={async () => { await supabase.auth.signOut(); window.location.href = '/athlete-login' }}
          style={{ background: 'none', border: 'none', padding: '4px 0', fontSize: 13, color: '#e24b4a', cursor: 'pointer', fontFamily: 'var(--font-sans)' }}>
          ↩ Sign out
        </button>
      </div>

      {/* Profile header -- two swipeable views (Name/Club/Age/Level,
          and House info), avatar stays fixed on the left in both.
          Tap (not swipe) slides the full profile details down from
          underneath, replacing the separate "Profile" card that used
          to sit below this as its own tile. */}
      <div className="card neon-banner" style={{ marginBottom: 14, borderLeft: `4px solid ${colour}`, cursor: 'pointer' }}
        onTouchStart={e => { headerSwipeStartX.current = e.touches[0].clientX; headerWasSwipe.current = false }}
        onTouchEnd={e => {
          if (headerSwipeStartX.current == null || !student) return
          const delta = e.changedTouches[0].clientX - headerSwipeStartX.current
          if (Math.abs(delta) > 50) { setHeaderCardView(v => delta < 0 ? 1 : 0); headerWasSwipe.current = true }
          headerSwipeStartX.current = null
        }}
        onClick={() => {
          if (headerWasSwipe.current) { headerWasSwipe.current = false; return }
          if (!student) return
          if (headerCardView === 1) { setHousePointsExpanded(v => !v); return }
          setMyProfileExpanded(v => !v)
        }}>
        {student ? (
          /* Neon header (mockup layout): house-points chip · gold hex with group logo ·
             rank chip (tap to switch position in house / overall), then the name
             (tap for profile details) and the house (tap for your points). */
          <div className="neon-header">
            <div className="neon-header-chips">
              <button type="button" className="neon-chip neon-chip-left" style={{ '--house': NEON_HOUSE_COLOURS[houseName] || colour, cursor: 'pointer' }}
                    title={ptsAllTime ? 'All-time points -- tap for this month' : 'Points this month -- tap for all time'} onClick={e => { e.stopPropagation(); setPtsAllTime(v => !v) }}>
                    {/* this month's points (e.g. NOV 10 PTS) -- tap for all time */}
                    <span className="neon-chip-stack">
                      <span>{ptsAllTime ? (student.individual_points ?? 0).toLocaleString() : monthHousePoints != null ? monthHousePoints.toLocaleString() : '—'}<span className="neon-chip-pts">PTS</span></span>
                      <span className="neon-chip-when">{ptsAllTime ? 'ALL TIME' : new Date().toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</span>
                    </span>
                  </button>
              <span className="neon-hex neon-hex-centre" onClick={e => { e.stopPropagation(); setTab('home') }}>
                {student.is_kr && <img src="/logos/kr-dragon.gif" alt="Kode Red Kickboxing" />}
                {student.discipline === 'KRBA' && <img src="/logos/krba-logo.png" alt="Kode Red Boxing Academy" />}
                {!student.is_kr && student.discipline !== 'KRBA' && <span className="neon-hex-initials">{initials}</span>}
              </span>
              <button type="button" className="neon-chip neon-chip-right" style={{ '--house': NEON_HOUSE_COLOURS[houseName] || colour }}
                onClick={e => { e.stopPropagation(); setShowOverallPos(v => !v) }}
                title={showOverallPos ? 'Overall position — tap for position in house' : 'Position in house — tap for overall position'}>
                <span className="neon-chip-stack">
                  <span>#{(showOverallPos ? overallPosition : positionInHouse) || '—'}</span>
                  <span className="neon-chip-when">{showOverallPos ? 'OVERALL' : 'IN HOUSE'}</span>
                </span>
              </button>
            </div>
            <div className="neon-header-row">
              <button type="button" className="neon-namebox"
                onClick={e => { e.stopPropagation(); setHeaderCardView(0); setHousePointsExpanded(false); setMyProfileExpanded(v => !v) }}>
                <span className="neon-name" style={{ '--nw': Math.max(...`${m?.first_name || ''} ${m?.last_name || ''}`.split(/\s+/).map(w => w.length), 4), '--nl': `${m?.first_name || ''} ${m?.last_name || ''}`.length }}>{m?.first_name} {m?.last_name}</span>
                <span className="neon-meta">
                  {/* club shows in the centre badge, so the line starts with the age */}{[age ? `Age ${age}` : null, student.pka_belt || student.krba_level ? shortLevel(student.pka_belt || student.krba_level) : null, shortDivision(m?.date_of_birth, student.discipline, student.krba_level) || null].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' · ')}
                  
                </span>
              </button>
              <button type="button" className="neon-housebox" style={{ '--house': NEON_HOUSE_COLOURS[houseName] || colour }}
                onClick={e => { e.stopPropagation(); setHeaderCardView(1); setMyProfileExpanded(false); setHousePointsExpanded(v => !v) }}>
                {HOUSE_TEXT_LOGOS[houseName]
                  ? <img src={HOUSE_TEXT_LOGOS[houseName]} alt={houseName} className="neon-house-word" />
                  : <span className="neon-house-name">{houseName || '—'}</span>}
                <span className="neon-house-label">HOUSE</span>
                <span className="neon-house-stats">
                  {houseRank ? <b>{ordinal(houseRank)}</b> : null}{houseRank && houseTotalPoints != null ? ' · ' : ''}{houseTotalPoints != null ? <><b>{houseTotalPoints.toLocaleString()}</b> PTS</> : null}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="neon-legacy-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div onClick={e => { e.stopPropagation(); setTab('home') }}
            style={{ width: 64, height: 64, borderRadius: '50%', background: colour + '22', color: colour, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700, flexShrink: 0, cursor: 'pointer' }}>
            {initials}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            {student ? (
              headerCardView === 0 ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                      <div className="neon-name" style={{ fontSize: 20, fontWeight: 700 }}>{m?.first_name} {m?.last_name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                        {/* club shows in the centre badge, so the line starts with the age */}{[age ? `Age ${age}` : null, student.pka_belt || student.krba_level ? shortLevel(student.pka_belt || student.krba_level) : null, shortDivision(m?.date_of_birth, student.discipline, student.krba_level) || null].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' · ')}
                      </div>
                    </div>
                    {(student.is_kr || student.discipline === 'KRBA') && (
                      <span className="neon-hex">
                        {student.is_kr && <img src="/logos/kr-dragon.gif" alt="Kode Red Kickboxing" style={{ height: 56, width: 'auto', flexShrink: 0 }} />}
                        {student.discipline === 'KRBA' && <img src="/logos/krba-logo.png" alt="Kode Red Boxing Academy" style={{ height: 44, width: 'auto', flexShrink: 0 }} />}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    {houseRank > 0 && <span style={{ color: 'var(--text-tertiary)', fontWeight: 600 }}>#{houseRank}</span>}
                    {HOUSE_TEXT_LOGOS[houseName] ? (
                      <img src={HOUSE_TEXT_LOGOS[houseName]} alt={houseName} style={{ height: 22, width: 'auto', objectFit: 'contain', display: 'block' }} />
                    ) : (
                      <span style={{ color: colour, fontWeight: 600 }}>{houseName || '—'}</span>
                    )}
                    {houseTotalPoints != null && <span style={{ color: 'var(--text-tertiary)' }}>({houseTotalPoints} pts)</span>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 }}>{housePointsExpanded ? 'Tap to hide your points' : 'Tap to view your points'}</div>
                </>
              )
            ) : (
              <>
                <div style={{ fontSize: 16, fontWeight: 600 }}>{profile?.first_name} {profile?.last_name}</div>
                <div style={{ fontSize: 12, color: '#EF9F27', marginTop: 2 }}>No student record linked — ask your coach</div>
              </>
            )}
          </div>
          {student && headerCardView === 0 && (
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)', flexShrink: 0, alignSelf: 'flex-start', marginTop: 4 }}>{myProfileExpanded ? '▲' : '▼'}</span>
          )}
          {student && headerCardView === 1 && (
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)', flexShrink: 0, alignSelf: 'flex-start', marginTop: 4 }}>{housePointsExpanded ? '▲' : '▼'}</span>
          )}
        </div>
        {student && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 8 }}>
            {[0, 1].map(v => (
              <button key={v} onClick={e => { e.stopPropagation(); setHeaderCardView(v) }}
                style={{ width: 6, height: 6, borderRadius: '50%', border: 'none', cursor: 'pointer', padding: 0, background: headerCardView === v ? colour : 'var(--border-strong)' }} />
            ))}
          </div>
        )}

          </div>
        )}

        {/* Points detail, shown inline in-place when the house view is
            tapped -- toggles open/closed on the same tap rather than
            navigating to a separate Points screen, so there's nothing
            to "go back" from and no separate back button needed. */}
        {student && headerCardView === 1 && housePointsExpanded && (
          <div onClick={e => e.stopPropagation()} style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
              <button onClick={() => setShowOverallPos(v => !v)} className="card" style={{ flex: 1, textAlign: 'center', cursor: 'pointer', border: 'none', fontFamily: 'var(--font-sans)', background: 'var(--bg-secondary)' }}
                title={showOverallPos ? 'Showing overall position — tap for position in house' : 'Showing position in house — tap for overall position'}>
                <div style={{ fontSize: 24, fontWeight: 700, color: colour }}>{showOverallPos ? `#${overallPosition || '—'}` : `#${positionInHouse || '—'}`}</div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{showOverallPos ? 'Overall position' : 'Position in house'}</div>
              </button>
              <button onClick={() => setShowIndividualPct(v => !v)} className="card" style={{ flex: 1, textAlign: 'center', cursor: 'pointer', border: 'none', fontFamily: 'var(--font-sans)', background: 'var(--bg-secondary)' }}
                title={showIndividualPct ? 'Showing % of all individual points — tap to show points' : 'Showing individual points — tap to show % of total'}>
                <div style={{ fontSize: 24, fontWeight: 700, color: '#1d9e75' }}>{showIndividualPct ? `${individualPointsPct ?? 0}%` : (student?.individual_points || 0)}</div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{showIndividualPct ? '% of total individual points' : 'Individual points'}</div>
              </button>
            </div>
            <div className="card" style={{ padding: 0 }}>
              {points.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 13 }}>No points yet</div>
              ) : (
                <table>
                  <thead><tr><th>Date</th><th>Reason</th><th style={{ textAlign: 'right' }}>Points</th></tr></thead>
                  <tbody>
                    {points.map((p, i) => (
                      <tr key={i}>
                        <td style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{new Date(p.awarded_at).toLocaleDateString('en-GB')}</td>
                        <td style={{ fontSize: 13 }}>{p.point_type}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, fontSize: 13, color: p.points_awarded < 0 ? '#a32d2d' : '#1d9e75' }}>
                          {p.points_awarded > 0 ? '+' : ''}{p.points_awarded}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {student && (() => {
          const pct = weightTargetActiveMode === 'in_comp' ? weightTargetPctInComp : weightTargetPctOutComp
          const compWeightMatch = divMatch(apData?.weight_division)
          const baseWeight = compWeightMatch ? parseFloat(compWeightMatch[2]) : student.weight_kg
          const override = apData?.weight_target_override
          let targetWeight = baseWeight ? (baseWeight * (1 + pct)).toFixed(1) : null
          if (override?.type === 'actual' && override.value) targetWeight = parseFloat(override.value).toFixed(1)
          else if (override?.type === 'percent' && override.value && baseWeight) targetWeight = (baseWeight * (1 + parseFloat(override.value))).toFixed(1)
          return (
            <div onClick={e => e.stopPropagation()} style={{
              maxHeight: myProfileExpanded ? 2400 : 0,
              opacity: myProfileExpanded ? 1 : 0,
              overflow: 'hidden',
              transition: 'max-height 0.3s ease, opacity 0.25s ease',
              marginTop: myProfileExpanded ? 12 : 0,
              marginLeft: -16, marginRight: -16, marginBottom: -16,
            }}>
              <div style={{ borderTop: '1px solid var(--border)' }}>
              {[
                ['Club', student.discipline || '—'],
                ...(student.is_kr ? [['Discipline', student.discipline_codes || '—']] : []),
                ['Age division', (() => { const g = divisionsForAge(m?.date_of_birth); const b = student.discipline === 'KRBA'; const t = b ? (apData?.age_division_boxing || g.boxing?.label) : (apData?.age_division_kickboxing || g.kickboxing?.label); return t || '—' })()],
                [student.discipline === 'KRBA' ? 'Level' : student.is_kr ? 'Experience' : 'Grade',
                  student.discipline === 'KRBA' ? (student.krba_level || '—') : student.is_kr ? (student.competition_team || '—') : (student.pka_belt || '—')],
                ['Record', `${student.wins || 0}W ${student.losses || 0}L ${student.draws || 0}D`],
                ['Weight', student.weight_kg ? `${student.weight_kg}kg${student.weight_category ? ` (${student.weight_category})` : ''}` : '—', targetWeight],
                ['Comp weight', apData?.weight_division ? `${apData.weight_division}${/kg/i.test(apData.weight_division) ? '' : 'kg'}` : '—'],
                ['HRR test', (() => {   // latest heart rate recovery from anywhere in the app; tap for all of them
                  const all = hrrResults(sessions); if (!all.length) return '—'
                  const h = all[0], fd = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB')
                  return (
                    <span role="button" tabIndex={0} onClick={() => setHrrOpen(v => !v)} style={{ cursor: 'pointer', textAlign: 'right' }}>
                      {h.start && h.end ? <span style={{ color: 'var(--text-tertiary)' }}>{h.start} → {h.end} · </span> : null}<b>{h.value}{h.unit}</b> <span style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>· {h.label} · {fd(h.date)} {all.length > 1 ? (hrrOpen ? '▲' : '▼') : ''}</span>
                      {hrrOpen && all.length > 1 && <span style={{ display: 'block', marginTop: 6, fontSize: 12, color: 'var(--text-secondary)' }}>{all.slice(1, 12).map((x, i) => <span key={i} style={{ display: 'block' }}>{fd(x.date)} · {x.label} · <b>{x.value}{x.unit}</b></span>)}</span>}
                    </span>
                  )
                })()],
                ['Anaerobic threshold', (() => {
                  const latest = [...sessions].sort((a, b) => new Date(b.session_date) - new Date(a.session_date)).find(s => s.test?.['Anaerobic Threshold'] != null)
                  return latest ? `${latest.test['Anaerobic Threshold']} bpm` : '—'
                })()],
                ['Height', (() => { const t = [...(tptData.kickboxing || [])].find(r => r.height_cm)?.height_cm; const w = (wearableConnections || []).map(c => c?.body_data?.height_cm).find(Boolean); return t ? `${t} cm` : w ? `${w} cm (wearable)` : '—' })()],
                ['Resting heart rate', (() => { const w = wearableVitals(wearableDaily).rhr; return w ? `${w.value} bpm` : '—' })()],
                ['VO2 Max', (() => { const t = latestTest(sessions, 'VO2 Max'); return t ? `${t.value} ml/kg/min` : '—' })()],
                ['Recovery', (() => { const v = wearableVitals(wearableDaily); return v.rec ? `${v.rec.value}%${v.hrv ? ` · HRV ${v.hrv.value} ms` : ''}` : '—' })()],
                ['Groups', [student.is_kr && 'KR', student.is_pts && 'PTs', student.is_leader && 'Leader', student.is_coach && 'Coach'].filter(Boolean).join(', ') || 'None'],
              ].map(([label, val, target], i, arr) => {
                const isWeightRow = label === 'Weight'
                const isOverTarget = isWeightRow && target && student.weight_kg != null && parseFloat(student.weight_kg) > parseFloat(target)
                return (
                <div key={label} onClick={isWeightRow ? e => { e.stopPropagation(); setTab('reports'); setResultsGraphSection(0) } : undefined}
                  style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 16px', borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : 'none', fontSize: 13, cursor: isWeightRow ? 'pointer' : 'default' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: isWeightRow && target ? 700 : 500, textAlign: 'right', color: isWeightRow && target ? (isOverTarget ? '#E24B4A' : '#1D9E75') : 'inherit' }}>{val}</span>
                    {target && <span style={{ fontSize: 11, color: override ? colour : 'var(--text-tertiary)', fontWeight: override ? 600 : 400 }} title={override ? 'Target set by your coach for you specifically' : `Target: current weight + ${pct}`}>{target}kg{override && ' *'}</span>}
                  </span>
                </div>
                )
              })}
              </div>
              {/* round-up: opens and closes with the profile */}
              {myProfileExpanded && student && <ProfileRoundup student={student} sessions={sessions} pdpNotes={apData?.pdp_notes || {}} attendance={attendanceData} maxHr={liveMaxHr} onOpen={t => setTab(t === 'leagues' ? 'leagues' : t === 'sessions' ? 'home' : t)} />}
            </div>
          )
        })()}
      </div>

      {/* Tabs bar removed -- every page below is now reached via cards
          on the Home tab instead. All the pages themselves (Schedule,
          Results, My PDP, Reports, Points, etc.) are unchanged. */}

      {/* ── Home ── */}
      {tab === 'home' && (
        <div className="neon-home">
          {HistoryViewModal()}
          {/* stopped training -> archived: the app is closed for them */}
          {(student?.members?.status === 'stopped' || student?.archived_at) && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 2000, background: '#0E1012', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
              <div style={{ maxWidth: 360 }}>
                <div style={{ fontSize: 40 }}>👋</div>
                <h2 style={{ fontSize: 20, margin: '10px 0' }}>Your athlete app is closed</h2>
                <p style={{ fontSize: 14, color: '#9A9A9A', lineHeight: 1.5 }}>Your membership has been set to stopped training, so your app access has been switched off. Everything you logged is kept safely -- if you come back to training, your coach can switch it back on.</p>
                <button type="button" className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => supabase.auth.signOut().then(() => { window.location.href = '/athlete-login' })}>Sign out</button>
              </div>
            </div>
          )}
          {/* 🏆 Fighters fighter vote (KR / KRBA, while awards nominations are open) */}
          {student?.id && <AwardsVote student={student} />}
          {/* 📊 last month in one card (first 7 days of the month) */}
          {student?.id && <MonthlyReport studentId={student.id} name={student?.members?.first_name} attendanceData={attendanceData} sessions={sessions}
            pdpDone={apData?.pdp_done || {}} classesById={Object.fromEntries((assignedClasses || []).filter(x => x.classes).map(x => [x.classes.id, x.classes]))} />}
          {reactions.length > 0 && (
            <div role="dialog" aria-modal="true" onClick={closeReactions} style={{ position: 'fixed', inset: 0, zIndex: 575, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '90px 16px 0' }}>
              <div className="kc-today" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 380 }}>
                <div className="kc-today-title" style={{ marginBottom: 8 }}>Your coach noticed</div>
                {reactions.map(r => <div key={r.id} className="kc-today-row"><span style={{ fontSize: 22, color: 'inherit' }}>{r.emoji}</span><span style={{ color: '#F2F2F2' }}><b>{r.from_name || 'Coach'}</b> -- {r.target.replace(/^PDP (action done|task completed):?\s*/, '') || 'your PDP'}</span></div>)}
                <button type="button" className="btn btn-primary" style={{ width: '100%', marginTop: 10 }} onClick={closeReactions}>Nice 💪</button>
              </div>
            </div>
          )}
          {doneNote && (() => {
            // in the app's own style, centred in the part of the screen you can see (so the keyboard never covers it)
            const c = { technique: '#2F6BFF', mentality: '#22B14C', tactical: '#E24B4A' }[doneNote.sec] || '#C93BFF'
            const vv = typeof window !== 'undefined' ? window.visualViewport : null
            return (
              <div role="dialog" aria-modal="true" onClick={() => setDoneNote(null)} style={{ position: 'fixed', left: 0, right: 0, top: vv ? vv.offsetTop : 0, height: vv ? vv.height : '100%', zIndex: 500, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px' }}>
                <div onClick={e => e.stopPropagation()} style={{ width: 'min(420px, 100%)', padding: 16, borderRadius: 14, background: '#14181C', border: `1.5px solid ${c}`, boxShadow: `0 0 18px ${c}55` }}>
                  <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 20, letterSpacing: 1, textTransform: 'uppercase', color: c, marginBottom: 12 }}>✓ Logged — add a note?</div>
                  {doneNote.stage === 'ask' ? (
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button type="button" className="btn neon-save" style={{ flex: 1, justifyContent: 'center', background: c, borderColor: c }} onClick={() => setDoneNote(d => ({ ...d, stage: 'write' }))}>YES</button>
                      <button type="button" className="btn neon-opt" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setDoneNote(null)}>NO</button>
                    </div>
                  ) : (
                    <>
                      <textarea autoFocus rows={3} className="neon-min neon-note" value={doneNote.text} onChange={e => setDoneNote(d => ({ ...d, text: e.target.value }))} placeholder="Your note…" enterKeyHint="enter"
                        style={{ width: '100%', boxSizing: 'border-box', resize: 'none', padding: '10px 12px', border: `1px solid ${c}88`, borderRadius: 8, fontSize: 15, background: '#0B0D10', color: 'var(--text)', marginBottom: 12 }} />
                      <div style={{ display: 'flex', gap: 10 }}>
                        <button type="button" className="btn neon-save" style={{ flex: 1, justifyContent: 'center', background: doneNote.text.trim() ? c : undefined, borderColor: c, opacity: doneNote.text.trim() ? 1 : 0.5 }} disabled={!doneNote.text.trim()} onClick={async () => { const d = doneNote; setDoneNote(null); await saveDoneNote(d) }}>💾 SAVE</button>
                        <button type="button" className="btn neon-opt" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setDoneNote(null)}>CANCEL</button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )
          })()}
          {reminderToast && (
            <div role="status" onClick={() => setReminderToast(null)} style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', zIndex: 120, padding: '12px 14px', borderRadius: 12, background: '#14181C', border: '1px solid #F5C542', boxShadow: '0 6px 20px rgba(0,0,0,.5)', fontSize: 13, display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ flex: 1 }}>🔔 {reminderToast}</span><span style={{ color: 'var(--text-tertiary)' }}>✕</span>
            </div>
          )}
          {reminderPopup && (
            <div role="dialog" aria-modal="true" onClick={() => setReminderPopup(null)} style={{ position: 'fixed', inset: 0, zIndex: 570, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '80px 16px 0' }}>
              <div className="card" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 380, padding: 18 }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>🔔 Today</h3>
                {reminderPopup.map((r, i) => <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderTop: i ? '1px solid var(--border)' : 'none', fontSize: 14 }}><span><AppEmoji e={r.icon} /></span><span>{r.text}</span></div>)}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={!remindersOn} onChange={e => setReminders(!e.target.checked)} /> Turn reminders off</label>
                  <button type="button" className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={() => setReminderPopup(null)}>Got it</button>
                </div>
              </div>
            </div>
          )}
          {suggestCheckIn && !live.recording && (
            <div style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', zIndex: 549, padding: '10px 12px', borderRadius: 12, border: '1px solid #1D9E75', background: '#0F2A22', color: '#fff', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ flex: 1 }}>❤️ Your strap's on and <b>{suggestCheckIn.name}</b> ({suggestCheckIn.time}) is on now — check in?</span>
              <button type="button" className="btn btn-sm btn-primary" disabled={checkingIn} onClick={() => checkInNow('attended', suggestCheckIn.classId)}>Check in</button>
              <button type="button" aria-label="Not now" className="btn btn-sm" onClick={() => { try { localStorage.setItem('kc_suggest_ci', `${new Date().toISOString().split('T')[0]}:${suggestCheckIn.classId}`) } catch { /* */ } setSuggestCheckIn(null) }}>✕</button>
            </div>
          )}
          {kcAsk && createPortal(
            <div role="dialog" aria-modal="true" onClick={() => { kcAsk.onCancel?.(); setKcAsk(null) }}
              style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18 }}>
              <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, background: '#14181C', border: `2px solid ${PDP_GOLD}`, borderRadius: 14, boxShadow: `0 0 24px ${PDP_GOLD}55`, padding: '16px 16px 14px', color: '#F2F2F2' }}>
                <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, letterSpacing: 0.5, color: PDP_GOLD, lineHeight: 1.1, marginBottom: 8 }}>{kcAsk.title}</div>
                <div style={{ fontSize: 14, lineHeight: 1.45, color: '#D8D8D8', marginBottom: 12 }}>{kcAsk.body}</div>
                {kcAsk.input && <textarea autoFocus rows={3} value={kcAskText} onChange={e => setKcAskText(e.target.value)} placeholder={kcAsk.input.placeholder}
                  style={{ width: '100%', boxSizing: 'border-box', borderRadius: 8, border: '1px solid #3A4148', background: '#0B0E11', color: '#fff', padding: 10, fontSize: 15, fontFamily: 'inherit', marginBottom: 12, resize: 'vertical' }} />}
                <div style={{ display: 'flex', gap: 8 }}>
                  {!kcAsk.info && <button type="button" onClick={() => { kcAsk.onCancel?.(); setKcAsk(null) }}
                    style={{ flex: 1, height: 46, borderRadius: 8, border: '1px solid #3A4148', background: 'transparent', color: '#F2F2F2', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>}
                  <button type="button" disabled={!!kcAsk.input && !kcAskText.trim()} onClick={() => { const a = kcAsk; setKcAsk(null); a.onOk?.(a.input ? kcAskText.trim() : undefined) }}
                    style={{ flex: 2, height: 46, border: 'none', cursor: 'pointer', clipPath: 'polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%)', background: PDP_GOLD, color: '#0A0A0A', fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 18, letterSpacing: 0.5, opacity: kcAsk.input && !kcAskText.trim() ? 0.45 : 1 }}>
                    {kcAsk.info ? 'OK' : (kcAsk.ok || 'OK')}
                  </button>
                </div>
              </div>
            </div>, document.body)}
          {live.recording && !live.dropped && isIosBluefy() && (
            <div style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', zIndex: 548, padding: '8px 12px', borderRadius: 12, border: '1px solid #F5C54288', background: '#2A2410', color: '#F5C542', fontSize: 12, fontWeight: 600, pointerEvents: 'none' }}>
              ❤️ {live.bpm ? `${live.bpm} bpm · ` : ''}recording -- keep this screen open, don't lock the phone or switch apps
            </div>
          )}
          {live.recording && live.dropped && (
            <button type="button" onClick={() => live.connect()}
              style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', zIndex: 550, padding: '10px 14px', borderRadius: 12, border: '1px solid #E24B4A', background: '#2A1414', color: '#fff', fontSize: 13, textAlign: 'left', cursor: 'pointer' }}>
              ❤️ Heart rate signal lost — reconnecting automatically… <u>tap to reconnect now</u>
            </button>
          )}
          {liveHrPrompt && (
            <div role="dialog" aria-modal="true" onClick={() => setLiveHrPrompt(null)} style={{ position: 'fixed', inset: 0, zIndex: 560, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '80px 16px 0' }}>
              <div className="card" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 380, padding: 18, border: '1px solid #E24B4A' }}>
                {liveHrPrompt.ios ? (
                  <>
                    <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>❤️ Live heart rate on iPhone <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 500 }}>(testing)</span></h3>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 10px' }}>iPhones can't connect heart rate straps in Safari. Open Klass Champ in the free <b>Bluefy</b> browser to connect your strap and record your heart rate in class. (You'll need to log in once inside Bluefy.)</p>
                    <p style={{ fontSize: 12, color: '#F5C542', margin: '0 0 10px', fontWeight: 600 }}>📱 In Bluefy, keep the screen open during class -- don't lock the phone or switch apps, or your heart rate stops sending.</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <a className="btn btn-primary" style={{ justifyContent: 'center', textDecoration: 'none' }} href={`bluefy://open?url=${encodeURIComponent(window.location.origin + '/athlete-app')}`}>Open in Bluefy</a>
                      <a className="btn" style={{ justifyContent: 'center', textDecoration: 'none' }} href="https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055" target="_blank" rel="noreferrer">Get Bluefy (App Store)</a>
                      <button type="button" className="btn" style={{ justifyContent: 'center' }} onClick={async () => {
                        const url = window.location.origin + '/athlete-app'
                        try { await navigator.clipboard.writeText(url); alert('Link copied -- open Bluefy and paste it into the address bar.') } catch { prompt('Copy this link, then paste it into Bluefy:', url) }
                      }}>Copy app link</button>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                      <button type="button" className="btn btn-sm" onClick={() => { try { localStorage.setItem('kc_bluefy_off', '1') } catch { /* */ } setLiveHrPrompt(null) }}>Don't show again</button>
                      <button type="button" className="btn btn-sm" onClick={() => setLiveHrPrompt(null)}>Not now</button>
                    </div>
                  </>
                ) : liveHrPrompt.already ? (
                  <div style={{ textAlign: 'center' }}><div style={{ fontSize: 30 }}>❤️</div><b>{live.device?.name || 'Heart rate'} live broadcast on</b><p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '6px 0 0' }}>Recording this class -- checking out saves it.</p>{isIosBluefy() && <p style={{ fontSize: 12, color: '#F5C542', margin: '8px 0 0', fontWeight: 600 }}>📱 {BLUEFY_KEEP_OPEN}</p>}</div>
                ) : (
                  <>
                    <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>❤️ Show your heart rate live this class?</h3>
                    {liveHrPrompt.whoop && <p style={{ fontSize: 12, color: '#1D9E75', margin: '0 0 6px' }}>Your Whoop account is already connected -- this is the <b>live view</b> during class (Bluetooth from your strap).</p>}
                    <details style={{ margin: '0 0 12px' }}>
                      <summary style={{ fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>ℹ️ How to connect</summary>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '6px 0 6px' }}>{liveHrPrompt.whoop ? <>In the Whoop app: tap <b>More</b> (•••) → <b>Device settings</b> → turn on <b>Heart Rate Broadcast</b>, then connect here.</> : <>Put your strap on, then connect.</>}</p>
                      <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: 0 }}>✓ Once connected, it reconnects and starts recording automatically each time you check in to a session.</p>
                    </details>
                    {isIosBluefy() && <p style={{ fontSize: 12, color: '#F5C542', margin: '0 0 10px', fontWeight: 600 }}>📱 {BLUEFY_KEEP_OPEN}</p>}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn btn-primary" style={{ flex: 2, justifyContent: 'center' }} onClick={async () => { const p = liveHrPrompt; if (await live.connect()) { live.start({ classId: p.classId, attendanceId: p.attendanceId }); setLiveHrPrompt({ already: true }); setTimeout(() => setLiveHrPrompt(x => x?.already ? null : x), isIosBluefy() ? 6000 : 2500) } }}>
                        {liveHrPrompt.whoop ? 'Connect to Whoop' : 'Connect strap'}
                      </button>
                      <button type="button" className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setLiveHrPrompt(null)}>Not today</button>
                    </div>
                    {live.status && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '8px 0 0' }}>{live.status}</p>}
                  </>
                )}
              </div>
            </div>
          )}
          <input ref={mediaFileRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }}
            onChange={e => { const files = [...(e.target.files || [])]; const t = mediaTargetRef.current; e.target.value = ''; if (t) files.forEach(f => uploadQuestionMedia(t.sectionKey, t.questionLabel, f)) }} />
          {/* 📁 Files / Dropbox: no type filter = the phone's full file browser; only photos / videos are kept */}
          <input ref={mediaDocsRef} type="file" multiple style={{ display: 'none' }}
            onChange={e => { const files = keepMedia(e.target.files, { images: true }); const t = mediaTargetRef.current; e.target.value = ''; if (t) files.forEach(f => uploadQuestionMedia(t.sectionKey, t.questionLabel, f)) }} />
          <input ref={mediaCameraRef} type="file" accept="image/*,video/*" capture="environment" style={{ display: 'none' }}
            onChange={e => { const f = e.target.files?.[0]; const t = mediaTargetRef.current; e.target.value = ''; if (f && t) uploadQuestionMedia(t.sectionKey, t.questionLabel, f) }} />
          {mediaViewer && <MediaViewer items={mediaViewer.items} start={mediaViewer.index} onClose={() => setMediaViewer(null)} onMeasure={item => setVideoTool({ mode: 'jump', fromViewer: item.url, label: (v, m) => m?.mode === 'punch' ? `Save ${v} ms as ${m.punchType}` : m?.mode === 'longjump' ? `Save ${v} cm as Long Jump` : m?.mode === 'jump' ? `Save ${v} cm as Vertical Jump` : `Save ${v}`, onSave: (v, info) => info?.mode === 'sprint'
          ? savePhysicalField('running', [...todaysRunning, { id: newRunId(), category: 'Timed Sprints', mode: 'distance', test: info.distance ? `${info.distance}m` : '', sets: [{ value: String(v), isRest: false }] }], setTodaysRunning)
          : info?.mode === 'punch' ? saveTestValue(`${info.punchType || 'Jab'} time (ms)`, String(v))
          : info?.mode === 'longjump' ? saveTestValue('Long Jump (distance)', String(v))
          : saveTestValue('Vertical Jump (distance)', String(v)) })} />}
          {bgUploads.length > 0 && (
            <div style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', zIndex: 530, display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'none' }}>
              {bgUploads.map(u => (
                <div key={u.id} style={{ pointerEvents: 'auto', alignSelf: 'center', maxWidth: 420, width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10, background: '#1A1F24', border: `1px solid ${u.status === 'fail' ? '#E24B4A' : u.status === 'done' ? '#1D9E75' : '#2A3138'}`, color: '#F2F2F2', fontSize: 13, boxShadow: '0 4px 16px rgba(0,0,0,0.4)' }}>
                  <span>{u.status === 'up' ? '⬆' : u.status === 'done' ? '✓' : '✕'}</span>
                  <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.status === 'up' ? 'Uploading ' : u.status === 'done' ? 'Uploaded ' : 'Upload failed: '}{u.name}</span>
                  {u.status === 'fail' && <button type="button" className="btn btn-sm" onClick={() => { alert(u.error); u.retry?.() }}>Retry</button>}
                  {u.status !== 'up' && <button type="button" onClick={() => setBgUploads(x => x.filter(y => y.id !== u.id))} style={{ background: 'none', border: 'none', color: '#9A9A9A', cursor: 'pointer' }}>✕</button>}
                </div>
              ))}
            </div>
          )}
          {docsOpen && (
            <div role="dialog" aria-modal="true" aria-label="Docs" onClick={() => setDocsOpen(false)}
              style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
              <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 520, maxHeight: '85vh', overflowY: 'auto', background: '#0B0D10', border: '1px solid #2A3138', borderRadius: '16px 16px 0 0', padding: 16, boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
                  <b style={{ flex: 1, fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontSize: 22, color: '#FFFFFF' }}>📄 MY LICENCES &amp; RENEWALS</b>
                  <button type="button" className="btn btn-sm" onClick={() => setDocsOpen(false)}>Close</button>
                </div>
                <DocsList studentId={student?.id} />
              </div>
            </div>
          )}
          {gamesMenu && (
            <div role="dialog" aria-modal="true" aria-label="Games" onClick={() => setGamesMenu(false)}
              style={{ position: 'fixed', inset: 0, zIndex: 480, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
              <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, background: '#0B0E12', border: '1px solid #2A3138', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <b style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontSize: 22, color: '#FFFFFF' }}>GAMES</b>
                  <button type="button" className="btn btn-sm" onClick={() => setGamesMenu(false)}>Close</button>
                </div>
                {[['KR FIGHT', 'Team fights: styles, combos, upgrades, players', '#22B14C', () => setFightOpen(true)], ['LAST MAN STANDING', 'Ten fighters, one ring -- pick yours and watch who wins', '#F5C542', () => setLmsOpen(true)]].map(([name, blurb, col, open]) => (
                  <button key={name} type="button" onClick={() => { setGamesMenu(false); open() }}
                    style={{ textAlign: 'left', padding: '14px 16px', borderRadius: 12, border: `1px solid ${col}55`, background: `${col}12`, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, color: col }}>{name}</span>
                    <span style={{ fontSize: 13, color: '#C9CED6' }}>{blurb}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {lmsOpen && <SuspenseLoad fallback={null}><LastManStanding onClose={() => setLmsOpen(false)} defaultName={m?.first_name || ''} /></SuspenseLoad>}
          {fightOpen && <FightGame onClose={() => setFightOpen(false)} onRound={() => saveMentalityField('gaming', cur => ({ ...cur, count: (cur.count || 0) + 1 }))} />}
          {chessOpen && <ChessGame onClose={() => setChessOpen(false)} onFinished={() => saveMentalityField('chess', cur => ({ ...cur, count: (cur.count || 0) + 1 }))} />}
          {guidedFor && <GuidedSession kind={guidedFor.field} type={guidedFor.type} colour="#22B14C" onClose={() => setGuidedFor(null)} onComplete={mins => saveMentalityField(guidedFor.field, cur => ({ ...cur, entries: [...(cur.entries || []), { type: guidedFor.type, duration: String(mins), guided: true }] }))} />}
          {(videoTool?.mode === 'count' || videoTool?.mode === 'reps') && <PunchCountTool key={videoTool.mode} mode={videoTool.mode === 'reps' ? 'reps' : 'punches'} title={videoTool.title} initialUrl={videoTool.fromViewer || null} zIndex={videoTool.fromViewer ? 540 : 480}
            onSwitchMode={videoTool.fromViewer ? k => setVideoTool(v => ({ ...v, mode: k })) : undefined}
            onSave={({ perRound, perMinute, mode }) => mode === 'reps'
              ? (videoTool.onSaveReps ? videoTool.onSaveReps(perRound) : undefined) // reps from a question are added as a set; from the viewer they're just shown
              : saveTestValues({ 'Punches per round': String(perRound), 'Punches per minute': String(perMinute) })} onClose={() => setVideoTool(null)} />}
          {videoTool && videoTool.mode !== 'count' && videoTool.mode !== 'reps' && <VideoMeasureTool key={videoTool.fromViewer ? videoTool.mode : 'q'} mode={videoTool.mode} defaultDistance={videoTool.distance} saveLabel={videoTool.label} onResult={videoTool.onSave} onClose={() => setVideoTool(null)} initialUrl={videoTool.fromViewer || null} switchable={!!videoTool.fromViewer} zIndex={videoTool.fromViewer ? 540 : 480} onCount={videoTool.fromViewer ? () => setVideoTool(v => ({ ...v, mode: 'count' })) : undefined} onReps={videoTool.fromViewer ? () => setVideoTool(v => ({ ...v, mode: 'reps' })) : undefined} />}
          {UndoBar()}
          {student ? (
            <>
              <InstallAppButton />
              {/* Bring a friend moved to the bottom, beside Settings */}
              {pushPermission === 'default' && (
                <div className="card" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12 }}>🔔 Get notified when your coach logs something, or you move on the league ladder.</span>
                  <button className="btn btn-sm btn-primary" disabled={subscribingPush} onClick={enablePushNotifications}>
                    {subscribingPush ? 'Enabling…' : 'Enable notifications'}
                  </button>
                </div>
              )}
              {(() => {
               try {
                const sorted = [...sessions].sort((a,b) => new Date(a.session_date) - new Date(b.session_date))
                // Renders the moved-from-Test result fields for a given set of
                // TEST_CATEGORIES keys, right inside whichever module section
                // they now belong to. Storage is unchanged (still session.test[name])
                // -- this only relocates where each result is shown/entered, so
                // nothing already logged is lost or orphaned.
                const renderMovedTest = (catKeys, extraClass = '') => {
                  const cats = TEST_CATEGORIES.filter(c => catKeys.includes(c.key))
                  if (!cats.length) return null
                  return cats.map(cat => {
                    // Stretch ranges is collapsible (starts collapsed) -- tap its header to show / hide
                    const collapsible = cat.key === 'stretches'
                    const open = !collapsible || stretchRangesOpen
                    return (
                    <div key={cat.key} className={`card ${extraClass}`} style={{ marginBottom: 8 }}>
                      <div onClick={collapsible ? () => setStretchRangesOpen(o => !o) : undefined}
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: open ? 8 : 0, cursor: collapsible ? 'pointer' : undefined }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                          {collapsible && <span style={{ display: 'inline-block', width: 14 }}>{open ? '▾' : '▸'}</span>}
                          <AppEmoji e={cat.icon} /> {cat.key === 'stretches' ? 'Stretch ranges' : cat.key === 'wattbike' ? 'Single set' : cat.label}
                        </span>
                        {cat.key === 'jumps' && <button type="button" className="btn btn-sm" style={{ fontSize: 11, marginRight: 6 }} onClick={e => { e.stopPropagation(); setVideoTool({ mode: 'jump', label: v => `Save ${v} cm as Vertical Jump`, onSave: v => saveTestValue('Vertical Jump (distance)', String(v)) }) }}>📹 Measure from video</button>}
{cat.key === 'jumps' && <button type="button" className="btn btn-sm" style={{ fontSize: 11, marginRight: 6 }} onClick={e => { e.stopPropagation(); setVideoTool({ mode: 'longjump', label: v => `Save ${v} cm as Long Jump`, onSave: v => saveTestValue('Long Jump (distance)', String(v)) }) }}>📹 Long jump</button>}
                        {cat.key === 'punch' && <><button type="button" className="btn btn-sm" style={{ fontSize: 11, marginRight: 6 }} onClick={e => { e.stopPropagation(); setVideoTool({ mode: 'punch', label: (v, m) => `Save ${v} ms as ${m?.punchType || 'Jab'}`, onSave: (v, m) => saveTestValue(`${m?.punchType || 'Jab'} time (ms)`, String(v)) }) }}>📹 Punch speed</button><button type="button" className="btn btn-sm" style={{ fontSize: 11, marginRight: 6 }} onClick={e => { e.stopPropagation(); setVideoTool({ mode: 'count' }) }}>📹 Count punches</button></>}
                        {open && <button type="button" className="btn btn-sm" onClick={e => { e.stopPropagation(); clearTestCategory(cat.key) }} style={{ fontSize: 11 }}>✕ Clear</button>}
                      </div>
                      {open && cat.tests.map(t => {
                        const allValues = sorted.map(s => parseFloat(s.test?.[t.name])).filter(v => !isNaN(v))
                        const mostRecentSession = [...sorted].reverse().find(s => s.test?.[t.name] != null && s.test[t.name] !== '')
                        const mostRecent = mostRecentSession ? mostRecentSession.test[t.name] : null
                        const isTimeBased = t.unit === 'sec' || t.unit === 'ms'
                        const pb = allValues.length ? (isTimeBased ? Math.min(...allValues) : Math.max(...allValues)) : null
                        return (
                          <div className="field" key={t.name}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                              <label>{t.name}{t.unit ? ` (${t.unit})` : ''}</label>
                              {(mostRecent != null || pb != null) && (
                                <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                                  {mostRecent != null && <span style={{ fontSize: 15, fontWeight: 700 }}>{mostRecent}{t.unit}</span>}
                                  {pb != null && <span style={{ fontSize: 10, fontWeight: 600 }}>🏅 {pb}{t.unit}</span>}
                                </span>
                              )}
                            </div>
                            <SavableField type="text" defaultValue={todaysTest[t.name]}
                              onSave={val => saveTestValue(t.name, val)}
                              placeholder={`e.g. ${t.unit === 'sec' ? '32:15' : t.unit === 'level' ? '11.4' : t.unit === 'ms' ? '180' : '25'}`} />
                          </div>
                        )
                      })}
                      {open && savingTest && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>Saving…</p>}
                    </div>
                    )
                  })
                }
                // One Bodyweight group's panel (used by the Bodyweight grid and the Compound Lifts card)
                const renderBwPanel = grpKey => {
                      const grp = BODYWEIGHT_GROUPS.find(g => g.key === grpKey)
                      const bwPk = pdpItemPick(`bw:${grp.key}`, 'physical', 'Physical', `bw:${grp.key}`, grp.label)
                      const groupEntries = todaysBodyweight.filter(e => bodyweightMatchesGroup(e, grp.key))
                      const upsertExercise = (exerciseName, updater) => {
                        const existing = groupEntries.find(e => e.type === exerciseName) || { category: grp.key, type: exerciseName, duration: '', sets: [] }
                        const updated = updater(existing)
                        const others = todaysBodyweight.filter(e => !(bodyweightMatchesGroup(e, grp.key) && e.type === exerciseName))
                        savePhysicalField('bodyweight', [...others, updated], setTodaysBodyweight)
                      }
                      const removeExercise = exerciseName => {
                        savePhysicalField('bodyweight', todaysBodyweight.filter(e => !(bodyweightMatchesGroup(e, grp.key) && e.type === exerciseName)), setTodaysBodyweight)
                      }
                      return (
                        <div className="card neon-qpanel neon-q-physical neon-run-panel" style={{ marginBottom: 8 }}>
                          {PdpNotes({ links: pdpInfo('physical', `bw:${grp.key}`).links })}
                          {bwPk.bar}
                          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                            <button type="button" className="btn btn-sm neon-danger" style={{ fontSize: 11 }}
                              onClick={() => { if (window.confirm(`Remove every ${grp.label} exercise logged today?`)) savePhysicalField('bodyweight', todaysBodyweight.filter(e => !bodyweightMatchesGroup(e, grp.key)), setTodaysBodyweight) }}>✕ Clear all</button>
                          </div>
                          <div className="field"><label>Add exercise</label>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {/* Fixed load circuit: the colours show straight away -- tap one to record it */}
                              {<>
                              {grp.exercises.filter(x => !groupEntries.some(e => e.type === x)).map(x => (
                                <button key={x} type="button" className="btn btn-sm neon-opt" onClick={() => { if (bwPk.picking) { bwPk.pick(x); return } upsertExercise(x, cur => ({ ...cur, sets: cur.sets || [] })); setCircuitPicking(false) }} style={bwPk.gold.has(x) ? pdpGoldStyle(true) : undefined}>{grp.key === 'circuit' && <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', marginRight: 6, background: ({ Red: '#E24B4A', Yellow: '#F5C542', Green: '#1D9E75', Blue: '#378ADD', Black: '#111', }[x]), border: '1px solid #666', verticalAlign: 'middle' }} />}{bwPk.picking || grp.key === 'circuit' ? '' : '+ '}{x}</button>
                              ))}
                              </>}
                              {grp.exercises.every(x => groupEntries.some(e => e.type === x)) && <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>All added</span>}
                            </div>
                          </div>
                          {grp.exercises.filter(x => groupEntries.some(e => e.type === x)).map((ex, i, added) => {
                            const entry = groupEntries.find(e => e.type === ex)
                            const checked = !!entry
                            return (
                              <div key={ex} style={{ marginBottom: 10, paddingBottom: 10, borderBottom: i < added.length - 1 ? '1px solid var(--border)' : 'none' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                  <span className="neon-ex-title" onClick={() => { if (bwPk.picking) bwPk.pick(ex) }} style={{ fontSize: 13, fontWeight: 600, cursor: bwPk.picking ? 'pointer' : undefined, ...(bwPk.gold.has(ex) ? { color: PDP_GOLD, textShadow: `0 0 6px ${PDP_GOLD}88` } : {}) }}>{ex}{bwPk.gold.has(ex) ? ' ★' : ''}</span>
                                  <button type="button" className="btn btn-sm neon-danger" style={{ fontSize: 11 }}
                                    onClick={() => { const has = (entry?.sets || []).some(v => v !== '' && v != null && !(typeof v === 'object' && !Object.values(v).some(x => x !== '' && x != null))); if (!has || window.confirm(`Remove ${ex} and its results?`)) removeExercise(ex) }}>✕ Remove</button>
                                </div>
                                {checked && (
                                  <div style={{ marginTop: 6, marginLeft: 24 }}>
                                    {grp.durations && (
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                                        {grp.durations.map(d => (
                                          <button key={d} type="button" onClick={() => upsertExercise(ex, cur => ({ ...cur, duration: d }))}
                                            className="btn btn-sm" style={{ background: entry.duration === d ? '#1D9E7520' : undefined, borderColor: entry.duration === d ? '#1D9E75' : undefined }}>{d}</button>
                                        ))}
                                      </div>
                                    )}
                                    {grp.metric === 'weight_reps' ? (
                                      <DualSetInput
                                        key={ex}
                                        sets={(entry.sets || []).map(s => (s && typeof s === 'object') ? s : { weight: '', reps: s })}
                                        onChange={sets => upsertExercise(ex, cur => ({ ...cur, sets }))}
                                        fields={[
                                          { key: 'weight', type: 'number', placeholder: 'Weight kg' },
                                          { key: 'reps', type: 'number', placeholder: 'Reps' },
                                        ]} />
                                    ) : (
                                      <>
                                      {(grp.metric === 'reps' || grp.metric === 'time') && (
                                        <button type="button" className="btn btn-sm" style={{ fontSize: 11, marginBottom: 6 }}
                                          onClick={() => {
                                            // Same as the Jumps question's 📹 button: measure on a video, the result is added as a set
                                            const addSet = val => { upsertExercise(ex, cur => ({ ...cur, sets: [...(cur.sets || []).filter(x => x !== '' && x != null && typeof x !== 'object'), String(val)] })); setBwVideoTick(t => t + 1) }
                                            if (grp.metric === 'reps') setVideoTool({ mode: 'reps', title: `📹 Count reps · ${ex}`, onSaveReps: addSet })
                                            else setVideoTool({ mode: 'timer', label: v => `Add ${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, '0')} to ${ex}`, onSave: v => addSet(`${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, '0')}`) })
                                          }}>{grp.metric === 'reps' ? '📹 Count reps from video' : '📹 Time from video'}</button>
                                      )}
                                      <SetInput key={`${ex}-${bwVideoTick}`} sets={entry.sets || []} onChange={sets => upsertExercise(ex, cur => ({ ...cur, sets }))}
                                        inputType={grp.metric === 'reps' ? 'number' : 'time'}
                                        placeholder={grp.metric === 'reps' ? 'e.g. 20' : 'e.g. 1:30'} />
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                          {savingPhysical && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>Saving…</p>}
                        </div>
                      )
                }
                const scopeOptions = ['All sessions', student.discipline, [student.class_schedule, student.class_time].filter(Boolean).join(' ')]
                  .filter(Boolean).filter((v, i, a) => a.indexOf(v) === i)
                const scopeLen = scopeOptions.length || 1
                const scopeLabel = scopeOptions[((f2fStatsScope % scopeLen) + scopeLen) % scopeLen] || 'All sessions'
                // Possible sessions is based on this athlete's own assigned
                // classes -- how many times each has actually occurred
                // (by weekday) since they started attending, not other
                // students' attendance records used as a rough proxy.
                const relevantAssigned = assignedClasses.filter(a => {
                  if (scopeLabel === 'All sessions') return true
                  if (scopeLabel === student.discipline) return a.classes?.discipline === student.discipline
                  return true
                })
                const earliestDateRaw = coachAttendanceDateSettings?.from || (attendanceData.length
                  ? attendanceData.reduce((min, a) => a.session_date < min ? a.session_date : min, attendanceData[0].session_date)
                  : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
                // Never count attendance from before the soft launch date --
                // earlier data isn't reliable enough to hold against athletes.
                const earliestDate = earliestDateRaw < SOFT_LAUNCH_DATE ? SOFT_LAUNCH_DATE : earliestDateRaw
                // "Possible sessions" only ever counts sessions that have
                // actually happened -- if the coach's date filter's end
                // date is in the future (e.g. an end-of-term date not yet
                // reached), the count still stops at today rather than
                // treating not-yet-happened classes as "possible but
                // missed". The filter's end date only pulls the end of
                // the window *earlier* than today, never later.
                const today = new Date()
                const configuredTo = coachAttendanceDateSettings?.to ? new Date(coachAttendanceDateSettings.to + 'T00:00:00') : null
                const rangeEndDate = configuredTo && configuredTo < today ? configuredTo : today
                const countWeekdayOccurrences = (dayName, fromDateStr, classId) => {
                  const jsDays = DAY_TO_JS_DAYS[dayName] || []
                  if (!jsDays.length) return 0
                  let count = 0
                  const cursor = new Date(fromDateStr + 'T00:00:00')
                  while (cursor <= rangeEndDate) {
                    if (jsDays.includes(cursor.getDay())) {
                      const dateStr = cursor.toISOString().split('T')[0]
                      if (!isDateOnHoliday(dateStr, holidays, classId ? [classId] : [], student.id)) count++
                    }
                    cursor.setDate(cursor.getDate() + 1)
                  }
                  return count
                }
                const possibleSessions = relevantAssigned.reduce((sum, a) => sum + countWeekdayOccurrences(a.classes?.day_of_week, earliestDate, a.classes?.id), 0)
                // Distinct (date, class) slots attended, matched against
                // this scope's assigned classes -- not distinct days.
                // A Monday with 2 of the athlete's classes is 2 possible
                // sessions, so attending only one should show 1/2, and
                // attending both should show 2/2 -- neither of which
                // "distinct days attended" alone could ever represent,
                // since that maxes out at 1 regardless of how many
                // classes happened that day.
                //
                // Attendance rows are only ever matched against a real
                // possible slot -- a legacy row with no class_id can
                // only claim a date that's genuinely one of the
                // calculated possible sessions, never counted just for
                // existing. This mirrors the coach's equivalent
                // calculation exactly; the two must never diverge.
                const possibleSessionKeysForAttendance = new Set()
                for (const a of relevantAssigned) {
                  const classId = a.classes?.id
                  const jsDays = DAY_TO_JS_DAYS[a.classes?.day_of_week] || []
                  if (!jsDays.length || !classId) continue
                  const cursor = new Date(earliestDate + 'T00:00:00')
                  while (cursor <= rangeEndDate) {
                    if (jsDays.includes(cursor.getDay())) {
                      const dateStr = cursor.toISOString().split('T')[0]
                      if (!isDateOnHoliday(dateStr, holidays, [classId], student.id)) possibleSessionKeysForAttendance.add(`${dateStr}::${classId}`)
                    }
                    cursor.setDate(cursor.getDate() + 1)
                  }
                }
                const relevantClassIds = new Set(relevantAssigned.map(a => a.classes?.id).filter(Boolean))
                const scopedAttendance = attendanceData.filter(a => {
                  if (a.session_date < earliestDate || a.session_date > rangeEndDate.toISOString().split('T')[0]) return false
                  return !a.class_id || relevantClassIds.has(a.class_id)
                })
                const attendedSessionKeys = new Set()
                for (const a of scopedAttendance) {
                  const exactKey = a.class_id ? `${a.session_date}::${a.class_id}` : null
                  if (exactKey && possibleSessionKeysForAttendance.has(exactKey)) {
                    attendedSessionKeys.add(exactKey)
                  } else {
                    const fallbackKey = [...possibleSessionKeysForAttendance].find(k => k.startsWith(a.session_date + '::') && !attendedSessionKeys.has(k))
                    if (fallbackKey) attendedSessionKeys.add(fallbackKey)
                  }
                }
                const attendedDayCount = attendedSessionKeys.size

                const modules = [
                  { key: 'running',    label: 'Running',       icon: '🏃' },
                  { key: 'watt_bike',  label: 'Watt bike',     icon: '🚴' },
                  { key: 'bodyweight', label: 'Bodyweight',    icon: '💪' },
                  { key: 'stretch',    label: 'Stretch flows', icon: '🤸' },
                  // { key: 'techniques', label: 'Techniques', icon: '🥋' }, // removed for now, kept for possible future use
                  // 'test' removed -- its results now live inside Running, Watt bike,
                  // Bodyweight, SnC, Stretch flows (Ranges) and Check-in instead.
                  { key: 'mentality',      label: 'Mentality',      icon: '🧠' },
                  { key: 'wellbeing',      label: 'Foundation',      icon: '🌱' },
                ]
                const togglePhysicalLog = key => {
                  setActivePhysicalCategory(cur => cur === key ? null : key)
                }
                // hold-to-quick-log removed for Running / Watt bike / Bodyweight: they need a result entered to count
                const handleQuickLog = key => {
                  if (key === 'stretch') quickLogStretch()
                  else setActivePhysicalCategory(key)   // open it to enter the result instead
                }
                // Opens one Physical detail panel and explicitly closes the
                // other three, so only one is ever open at a time --
                // pressing outside still works too, but this guarantees it
                // regardless of click-outside timing.
                const openOnlyPhysicalPanel = (panel, value) => {
                  setExpandedHomeRun(panel === 'run' ? value : null)
                  setExpandedHomeWatt(panel === 'watt' ? value : null)
                  setExpandedHomeBodyweight(panel === 'bodyweight' ? value : null)
                  setExpandedHomeStretch(panel === 'stretch' ? value : null)
                }
                const togglePhysicalSection = () => {
                  setShowPhysicalSection(v => {
                    if (v) { openOnlyPhysicalPanel(null, null); setActivePhysicalCategory(null) } // closing -- reset any open detail panel/category too
                    return !v
                  })
                }

                // Sessions card values
                const sessionsPct = possibleSessions ? Math.round((attendedDayCount / possibleSessions) * 100) : 0
                const sessionsValue = `${attendedDayCount}/${possibleSessions || attendedDayCount}`

                // Results (F2F) card values
                const hasContent = v => Array.isArray(v) ? v.length > 0 : (v && typeof v === 'object' ? Object.keys(v).length > 0 : !!v)
                const sessionHasGenuineActivity = s => {
                  const plainFields = ['running', 'watt_bike', 'bodyweight', 'stretch_flows', 'snc', 'other_session']
                  if (plainFields.some(f => hasContent(s[f]))) return true
                  if (Array.isArray(s.techniques) ? s.techniques.length > 0 : hasContent(s.techniques)) return true
                  if (Array.isArray(s.tactical) ? s.tactical.length > 0 : hasContent(s.tactical)) return true
                  if (WELLBEING_KEYS_FOR_CHECK.some(k => isWellbeingQComplete(k, s.wellbeing))) return true
                  if (MENTALITY_KEYS_FOR_CHECK.some(k => isMentalityQComplete(k, s.mentality_log))) return true
                  if (s.test && Object.values(s.test).some(v => v !== '' && v != null)) return true
                  return false
                }
                const dateScoped = coachF2fDateSettings
                  ? sessions.filter(s => s.session_date >= coachF2fDateSettings.from && s.session_date <= coachF2fDateSettings.to)
                  : sessions
                const f2fCount = dateScoped.filter(sessionHasGenuineActivity).length
                const F2F_TARGET_SECTIONS = ['physical', 'technique', 'tactical', 'mentality', 'wellbeing', 'test']
                const parseNum = v => { if (!v) return null; const m = String(v).match(/(\d+(\.\d+)?)/); return m ? parseFloat(m[1]) : null }
                const relevantTargets = sectionTargets.filter(t => F2F_TARGET_SECTIONS.includes(t.section_key) && t.question_label)
                const byQuestion = {}
                relevantTargets.forEach(t => {
                  const k = `${t.section_key}::${t.question_label}`
                  if (!byQuestion[k] || (t.student_id === student?.id && byQuestion[k].student_id !== student?.id)) byQuestion[k] = t
                })
                // each target checked in its own period (this week for weekly, this month for monthly, today for daily)
                const resultsParts = [...new Set(Object.values(byQuestion).map(t => `${t.section_key}::${t.question_label}`))].flatMap(k => {
                  const [sec, lab] = k.split('::'); let bp = {}; try { bp = getQuestionProgressByPeriod(sec, lab) || {} } catch { /* */ }
                  return Object.values(bp).filter(x => x && x.target > 0).map(x => ({ frac: Math.min(1, x.done / x.target), met: x.done >= x.target }))
                })
                const f2fTargetTotal = resultsParts.length
                const f2fHasPct = f2fTargetTotal > 0
                const resultsMet = resultsParts.filter(x => x.met).length
                const f2fValue = f2fHasPct ? `${resultsMet}/${f2fTargetTotal}` : f2fCount
                const f2fPct = f2fHasPct ? `${Math.round(resultsParts.reduce((n, x) => n + x.frac, 0) / f2fTargetTotal * 100)}%` : '0%'   // 100% = every target met this period

                // PDP card values
                // only what the athlete can SEE counts: the 'Work on' items the coach has sent them, and of
                // those, the ones they've ticked done (or the coach has marked completed)
                const visibleWorkOn = PDP_SECTIONS.filter(s => /(_work_on|_maintain)$/.test(s.key) && s.key !== 'to_work_on' && s.key !== 'maintain')   // viewable Work on + Maintain items count
                  .flatMap(s => (isToDoSectionKey(s.key) ? (pdp[s.key] || []) : (shared[s.key] || [])).map(t => ({ key: s.key, text: typeof t === 'string' ? t : (t?.text || '') })))
                const doneMap = apData?.pdp_done || {}
                const completedTexts = myNotesLog.filter(n => n.note_text?.startsWith('Completed PDP task')).map(n => n.note_text)
                const completedCount = visibleWorkOn.filter(it => (doneMap[pdpDoneKey(it.key, it.text)] || []).length > 0 || completedTexts.some(t => t.includes(it.text))).length
                const totalSent = visibleWorkOn.length
                const pdpHasPct = totalSent > 0
                const doneShown = pdpHasPct ? Math.min(completedCount, totalSent) : completedCount
                const pdpValue = pdpHasPct ? `${doneShown}/${totalSent}` : completedCount
                const pdpPct = pdpHasPct ? `${Math.round((doneShown / totalSent) * 100)}%` : '0%'   // always a % on the tile

                return (
                  <>
                    {/* My session footage + fight footage from the coach are on the Media page */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 8 }}>
                      <TopStatCard onNavigate={() => setTab('sessions')} iconImg="/logos/neon/sessions.png" value={sessionsValue} pctValue={`${sessionsPct}%`}
                        hasPct label="Sessions" colour={colour} />
                      <TopStatCard onNavigate={() => setTab('fit2fight')} iconImg="/logos/neon/results.svg" value={f2fValue} pctValue={f2fPct}
                        hasPct label="Results" colour="#378ADD" />
                      <TopStatCard onNavigate={() => setTab('pdp')} iconImg="/logos/neon/pdp.png" value={pdpValue} pctValue={pdpPct}
                        hasPct label="PDP" colour="#EF9F27" />
                    </div>

                    {/* Physical/Technique/Tactical/Mentality reordered visually
                        via CSS grid + order -- source code order is untouched
                        (Physical, Technique, Tactical, Mentality), only the
                        displayed sequence and pairing changes: Mentality+Tactical
                        side by side, then Technique+Physical side by side. */}
                    {/* ⌚ VO2 Max from the wearable: confirm each new value (like sleep) -> saved to today's tests, +1 point */}
                    {(() => {
                      const w = wearableVitals(wearableDaily), saved = latestTest(sessions, 'VO2 Max')
                      if (!w.vo2 || String(w.vo2.value) === String(saved?.value ?? '') || vo2Dismissed === String(w.vo2.value)) return null
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', margin: '0 0 10px', borderRadius: 10, border: '1px solid #E6B80066', background: '#E6B8001a', fontSize: 13 }}>
                          <span style={{ flex: 1 }}>⌚ <b>VO2 Max {w.vo2.value}</b> from your wearable{saved ? ` (was ${saved.value})` : ''}</span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={async () => { await saveTestValue('VO2 Max', String(w.vo2.value)); awardHousePoints('f2f_question', 'VO2 Max (wearable)'); flashSaved('✓ VO2 Max saved · +1 point') }}>✓ Confirm</button>
                          <button type="button" className="btn btn-sm" aria-label="Not now" onClick={() => { setVo2Dismissed(String(w.vo2.value)); try { localStorage.setItem('kc-vo2-dismissed', String(w.vo2.value)) } catch {} }}>✕</button>
                        </div>
                      )
                    })()}
                    {/* ⌚ ❤️ 1. Class heart rate from Whoop: the workout overlapping today's class check-in becomes that class's heart rate session */}
                    {(() => {
                      const today = new Date().toISOString().split('T')[0]
                      let done = []; try { done = JSON.parse(localStorage.getItem('kc-wear-class') || '[]') } catch { /* */ }
                      const haveAtt = new Set((appHrSessions || []).map(h => h.attendance_id).filter(Boolean))
                      const atts = (attendanceData || []).filter(a => a.session_date === today && a.class_id && a.attended_at && !haveAtt.has(a.id) && !done.includes(String(a.id)))
                      const pairs = []
                      for (const a of atts) {
                        const from = new Date(a.attended_at).getTime() - 30 * 60000, to = a.checked_out_at ? new Date(a.checked_out_at).getTime() + 15 * 60000 : new Date(a.attended_at).getTime() + 150 * 60000
                        const w = (whoopSessions || []).find(w => w.start_time && w.avg_heart_rate && new Date(w.start_time).getTime() <= to && new Date(w.end_time || w.start_time).getTime() >= from)
                        if (w) pairs.push({ a, w })
                      }
                      if (!pairs.length) return null
                      const { a, w } = pairs[0]
                      const mins = Math.max(1, Math.round(((w.duration_seconds) || ((new Date(w.end_time) - new Date(w.start_time)) / 1000) || 0) / 60))
                      const markClass = id => { try { localStorage.setItem('kc-wear-class', JSON.stringify([...done, String(id)].slice(-200))) } catch { /* */ } setWearActsTick(t => t + 1) }
                      const use = async () => {
                        const z = w.zone_durations || {}, zk = ['zone_one_milli', 'zone_two_milli', 'zone_three_milli', 'zone_four_milli', 'zone_five_milli']
                        const zones = Object.fromEntries(zk.map((k, i) => [`z${i + 1}`, Math.round((z[k] || 0) / 60000)]).filter(([, v]) => v > 0))
                        await supabase.from('hr_sessions').insert({ student_id: student.id, session_date: today, class_id: a.class_id, attendance_id: a.id, minutes: mins,
                          avg_hr: w.avg_heart_rate, max_hr: w.max_heart_rate, avg_pct: Math.round(w.avg_heart_rate * 100 / liveMaxHr), max_pct: w.max_heart_rate ? Math.round(w.max_heart_rate * 100 / liveMaxHr) : null, zones, device: 'Whoop' })
                        markClass(a.id); loadAppHrSessions(); flashSaved('✓ Class heart rate saved from Whoop')
                      }
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', margin: '0 0 10px', borderRadius: 10, border: '1px solid #E24B4A66', background: '#E24B4A1a', fontSize: 13 }}>
                          <span style={{ flex: 1 }}>⌚ ❤️ <b>Class heart rate</b> from your {w.sport_name || 'workout'}: {mins} min · avg {w.avg_heart_rate}{w.max_heart_rate ? ` · max ${w.max_heart_rate}` : ''} bpm</span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={use}>✓ Use</button>
                          <button type="button" className="btn btn-sm" aria-label="Not now" onClick={() => markClass(a.id)}>✕</button>
                        </div>
                      )
                    })()}
                    {/* 🔔 What to do now (Morning / Day / Evening / Night) */}
                    {SlotTasksCard()}
                    {/* ⌚ Whoop / wearable activities -> their questions (confirm each): Meditation, Ice bath, Yoga / Stretching, Spin */}
                    {(() => {
                      const today = new Date().toISOString().split('T')[0]
                      const MAP = [
                        [/meditat|breath/i, '🧘 Meditation', 'mentality'],
                        [/ice ?bath|cold|plunge/i, '🧊 Cold water training', 'cold'],
                        [/yoga|stretch|mobility/i, '🤸 Stretch flows', 'stretch'],
                        [/spin|indoor cycl|stationary/i, '🚴 Watt bike (spin)', 'watt'],
                      ]
                      let done = []; try { done = JSON.parse(localStorage.getItem('kc-wear-acts') || '[]') } catch { /* */ }
                      const acts = (whoopSessions || []).filter(w => w.start_time && String(w.start_time).slice(0, 10) === today && !done.includes(String(w.id)))
                        .map(w => ({ w, m: MAP.find(([re]) => re.test(w.sport_name || '')) })).filter(x => x.m)
                      if (!acts.length) return null
                      const minsOf = w => Math.max(1, Math.round(((w.duration_seconds) || ((new Date(w.end_time) - new Date(w.start_time)) / 1000) || 0) / 60))
                      const mark = ids => { try { localStorage.setItem('kc-wear-acts', JSON.stringify([...done, ...ids].slice(-200))) } catch { /* */ } setWearActsTick(t => t + 1) }
                      const confirm = async () => {
                        for (const { w, m } of acts) {
                          const mins = minsOf(w), key = `workout:${w.provider}:${w.provider_workout_id || w.id}`
                          if (m[2] === 'mentality') await saveMentalityField('meditation', x => ({ ...x, entries: [...(x.entries || []), { category: 'general', type: w.sport_name || 'Meditation', minutes: mins, source: w.provider, wearable_id: key }] }))
                          else if (m[2] === 'cold') await saveMentalityField('coldWater', x => ({ ...x, count: (x.count || 0) + 1, minutes: (x.minutes || 0) + mins }))
                          else if (m[2] === 'stretch') await quickLogStretch()
                          else if (m[2] === 'watt') await savePhysicalField('watt_bike', [...todaysWattBike, { sets: [], interval_mode: `${w.sport_name || 'Spin'} · ${mins} min${w.avg_heart_rate ? ` · avg ${w.avg_heart_rate} bpm` : ''}`, source: w.provider, wearable_id: key, quickLogged: true }], setTodaysWattBike)
                        }
                        mark(acts.map(a => String(a.w.id))); flashSaved('✓ Logged from your wearable')
                      }
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', margin: '0 0 10px', borderRadius: 10, border: '1px solid #2F6BFF66', background: '#2F6BFF1a', fontSize: 13 }}>
                          <span style={{ flex: 1 }}>⌚ From your wearable: <b>{acts.map(({ w, m }) => `${m[1]} · ${minsOf(w)} min`).join(' + ')}</b></span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={confirm}>✓ Confirm</button>
                          <button type="button" className="btn btn-sm" aria-label="Not now" onClick={() => mark(acts.map(a => String(a.w.id)))}>✕</button>
                        </div>
                      )
                    })()}
                    {/* ⌚ Outdoors from the wearable: outdoor workouts' minutes (run, walk, cycle, football…) and the steps target -- confirm to log */}
                    {(() => {
                      const today = new Date().toISOString().split('T')[0]
                      const cur = todaysWellbeing?.outdoors || {}
                      const outs = (whoopSessions || []).filter(w => w.start_time && String(w.start_time).slice(0, 10) === today && OUTDOOR_SPORTS.test(w.sport_name || '') && !/treadmill|indoor/i.test(w.sport_name || ''))
                      const doneKeys = cur.wearableKeys || []
                      const newOuts = outs.filter(w => !doneKeys.includes(String(w.id)))
                      const mins = newOuts.reduce((n, w) => n + Math.max(1, Math.round(((w.duration_seconds) || ((new Date(w.end_time) - new Date(w.start_time)) / 1000) || 0) / 60)), 0)
                      const steps = (wearableDaily || []).find(d => d.day === today && d.steps != null)?.steps
                      const stepsNew = steps >= OUTDOOR_STEPS_TARGET && !cur.stepsGoal
                      if ((!mins && !stepsNew) || outdoorsDismissed === today + ':' + newOuts.map(w => w.id).join(',') + ':' + (stepsNew ? 's' : '')) return null
                      const what = [mins ? `${mins} min outdoors (${[...new Set(newOuts.map(w => w.sport_name))].join(', ')})` : null, stepsNew ? `${steps.toLocaleString()} steps` : null].filter(Boolean).join(' + ')
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', margin: '0 0 10px', borderRadius: 10, border: '1px solid #C93BFF66', background: '#C93BFF1a', fontSize: 13 }}>
                          <span style={{ flex: 1 }}>⌚ 🌳 <b>{what}</b> from your wearable</span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => {
                            saveWellbeingField('outdoors', c => ({ ...c, totalMinutes: (c.totalMinutes || 0) + mins, wearableKeys: [...(c.wearableKeys || []), ...newOuts.map(w => String(w.id))], ...(stepsNew ? { stepsGoal: true, steps } : {}) }))
                            flashSaved('✓ Outdoors logged')
                          }}>✓ Confirm</button>
                          <button type="button" className="btn btn-sm" aria-label="Not now" onClick={() => setOutdoorsDismissed(today + ':' + newOuts.map(w => w.id).join(',') + ':' + (stepsNew ? 's' : ''))}>✕</button>
                        </div>
                      )
                    })()}
                    {/* 🎭 a show open for sign-ups */}
                    <ShowSignupCard studentIds={[student?.id]} />
                    {/* New home: boxer figure + square section buttons (the section tiles below open from the squares) */}
                    <BodyHome sessions={sessions} gender={student?.gender} targetFill={monthlyTargetFill()}
                      openKey={showTechniqueSection ? 'technique' : showMentalitySection ? 'mentality' : showTacticalSection ? 'tactical' : showWellbeingSection ? 'wellbeing' : showPhysicalSection ? 'physical' : null} />
                    <div ref={quadRef} className={`neon-pillar-quad${(showPhysicalSection || showTechniqueSection || showTacticalSection || showMentalitySection) ? ' has-open' : ''}${showMentalitySection ? ' z-tl' : showTacticalSection ? ' z-tr' : showTechniqueSection ? ' z-bl' : showPhysicalSection ? ' z-br' : ''}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, alignItems: 'start', width: '100%' }}>
                    <div ref={physicalSectionRef} className={showPhysicalSection ? 'neon-opens-up' : undefined} style={{ order: showPhysicalSection ? 11 : 4, display: 'flex', flexDirection: 'column-reverse', alignItems: 'center', minWidth: 0, gridColumn: showPhysicalSection ? '1 / -1' : (showTechniqueSection ? '2' : 'auto') }}>
                    <button type="button" className={`neon-pillar neon-br${showPhysicalSection ? ' is-open' : ''}`} onClick={e => { if (pillarGuard('physical')) return; togglePhysicalSection(e) }} style={showPhysicalSection ? {
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 8,
                      textAlign: 'center', padding: '12px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    } : {
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 12,
                      textAlign: 'center', padding: '18px 14px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%' }}>
                        <span style={{ fontFamily: 'Anton, sans-serif', fontSize: showPhysicalSection ? 28 : 17, letterSpacing: 0.5, lineHeight: 1, color: '#EF9F27' }}><img src="/logos/neon/physical.png" alt="" className="neon-pillar-icon" /><span className="neon-title-text">PHYSICAL</span>{showPhysicalSection && HeaderViewPill({ view: { sectionKey: 'physical', label: 'Physical', colour: '#E6B800' } })}{SectionPoints({ sec: 'physical' })}</span>
                      </div>
                      {showPhysicalSection && <div className="neon-graph-row">{WeekCompletionGraph({ sectionKey: 'physical', colour: '#E6B800', embedded: true })}<LeaguePos big open p={sectionLeague.physical} /></div>}
                      {showPhysicalSection && <SectionQuote section="physical" colour="#E6B800" />}
                      <SectionProgressBars sectionKey="physical" ropes="br" />
                    </button>
                    {testSessionOpen && student?.id && <TestSessionModal initialCat={testSessionCat} thisWeek={{ sessions, junior: (() => { const d = student?.members?.date_of_birth; return d ? (Date.now() - new Date(d)) / 31557600000 < 16 : false })() }} hrrMode={'self'} allowUpload={!uploadsBlocked} onPoints={pts => { setStudent(prev => prev ? { ...prev, individual_points: (prev.individual_points || 0) + pts } : prev); celebrateHousePoint(pts) }} studentId={student?.id} studentName={`${student?.members?.first_name || ''} ${student?.members?.last_name || ''}`.trim()} onClose={() => setTestSessionOpen(false)} onSaved={async () => { const { data } = await supabase.from('fit2fight_sessions').select('*').eq('student_id', student.id).order('session_date', { ascending: false }); setSessions(data || []) }} />}

                    <div className={(pillarView['physical'] || 'questions') === 'pdp' ? 'pv-pdp' : undefined} style={{
                      overflow: 'hidden', transition: 'max-height 0.35s ease, opacity 0.25s ease',
                      maxHeight: showPhysicalSection ? 4000 : 0, opacity: showPhysicalSection ? 1 : 0,
                    }}>
                      {PillarTabs({ pillar: 'physical', label: 'Physical', colour: '#E6B800' })}
                      {PillarPdpList({ pillar: 'physical', pillarLabel: 'Physical', focus: FocusPicker({ sec: 'physical', colour: '#E6B800', options: BODYWEIGHT_GROUPS.filter(g => g.key !== 'compound_lifts').map(g => g.label) }) })}
                      {AddedQuestions({ sec: 'physical' })}
                    <div style={{ display: 'grid', gridTemplateColumns: activePhysicalCategory && (activePhysicalCategory === 'running' || activePhysicalCategory === 'watt_bike') ? '1fr' : '1fr 1fr', gap: 8, marginBottom: 8 }}>
                      {(!activePhysicalCategory || activePhysicalCategory === 'running') && (
                        <ModuleButton b={modules[0]} sorted={sorted} moduleSubType={moduleSubType} setModuleSubType={setModuleSubType} colour={SECTION_ACCENT_COLOURS.physical} setTab={setTab} setResultsGraphSection={setResultsGraphSection} studentId={student.id} onToggleLog={togglePhysicalLog} onQuickLog={handleQuickLog} large={activePhysicalCategory === 'running'} questionProgressByPeriod={getQuestionProgressByPeriod('physical', 'Running')} focus={physFocus('Running')} />
                      )}
                      {(!activePhysicalCategory || activePhysicalCategory === 'watt_bike') && (
                        <ModuleButton b={modules[1]} sorted={sorted} moduleSubType={moduleSubType} setModuleSubType={setModuleSubType} colour={SECTION_ACCENT_COLOURS.physical} setTab={setTab} setResultsGraphSection={setResultsGraphSection} studentId={student.id} onToggleLog={togglePhysicalLog} onQuickLog={handleQuickLog} large={activePhysicalCategory === 'watt_bike'} questionProgressByPeriod={getQuestionProgressByPeriod('physical', 'Watt Bike')} focus={physFocus('Watt Bike')} />
                      )}
                    </div>
                    {showRunCards && (
                    <div ref={runPanelRef}>
                    {/* 🏃 running plan: this week's runs, ▶ guided run, saved to Running when finished */}
                    {student?.id && <RunPlanCard studentId={student.id} studentName={`${student.members?.first_name || ''}`} dob={student.members?.date_of_birth} mode="athlete" onSaveRun={entry => savePhysicalField('running', [...toEntries(todaysRunning), entry], setTodaysRunning)} />}
                    {/* Running in one panel: pick the run type here (one tap), its options + results open right below */}
                    <div className="card neon-qpanel neon-q-physical neon-run-panel" style={{ marginBottom: expandedHomeRun ? 6 : 8, padding: '10px 12px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
                        {[...RUN_CATEGORY_CARDS.map(c => ({ key: c.key, label: c.label, icon: c.icon, done: todaysRunning.some(e => e.category === c.key) })), { key: '__bleep__', label: 'Bleep test', icon: '📶', done: todaysTest?.['Bleep test'] != null && todaysTest['Bleep test'] !== '' }].map(c => {
                          const on = expandedHomeRun === c.key
                          return (
                            <button key={c.key} type="button" className="btn btn-sm" onClick={() => openOnlyPhysicalPanel('run', on ? null : c.key)}
                              style={{ justifyContent: 'flex-start', gap: 6, minHeight: 44, background: on ? '#E6B80026' : undefined, borderColor: on ? '#E6B800' : c.done ? '#1D9E75' : undefined, color: 'var(--text)' }}>
                              <span style={{ fontSize: 18 }}><AppEmoji e={c.icon} /></span><span style={{ flex: 1, textAlign: 'left' }}>{c.label}</span>{c.done && <span style={{ color: '#1D9E75' }}>✓</span>}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    {expandedHomeRun && expandedHomeRun !== '__bleep__' && <ActivityTimer label="run" afterTest="Timed run" studentId={student?.id} studentName={student?.members ? `${student.members.first_name} ${student.members.last_name}` : ''}
                      onStop={s => flashSaved(`⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} -- add it to your entry`)}
                      onRecovery={r => { if (r?.pct != null) saveTestValue('HRR % (after Timed run)', String(r.pct)) }} />}
                    {expandedHomeRun && expandedHomeRun !== '__bleep__' && (() => {
                      const efforts = todaysRunning.map((e, i) => ({ e, k: runKey(e, i), i })).filter(x => x.e.category === expandedHomeRun)
                      const selKey = runEffortSel[expandedHomeRun]
                      const isNewEffort = selKey === '__new__' || efforts.length === 0
                      const current = isNewEffort ? null : (efforts.find(x => x.k === selKey) || efforts[efforts.length - 1])
                      const entry = current ? current.e : { category: expandedHomeRun, test: '', sets: [] }
                      const pickEffort = k => setRunEffortSel(p => ({ ...p, [expandedHomeRun]: k }))
                      // One saved item per effort: edits change only the effort being edited.
                      const upsert = updatedEntry => {
                        if (current) {
                          const id = current.e.id || newRunId()
                          savePhysicalField('running', todaysRunning.map((e, i) => i === current.i ? { ...updatedEntry, id } : e), setTodaysRunning)
                          if (!current.e.id) pickEffort(id)
                        } else {
                          const id = newRunId()
                          savePhysicalField('running', [...todaysRunning, { ...updatedEntry, category: expandedHomeRun, id }], setTodaysRunning)
                          pickEffort(id)
                        }
                      }
                      // Changing the test / mode / terrain of an effort that already has results
                      // starts a NEW effort, so earlier results are never relabelled or mixed.
                      const upsertSetup = patch => {
                        if (current && (entry.sets || []).length > 0) {
                          const id = newRunId()
                          const carryMode = entry.mode === 'suicide' ? undefined : entry.mode
                          savePhysicalField('running', [...todaysRunning, { category: expandedHomeRun, terrain: entry.terrain, mode: carryMode, test: '', sets: [], ...patch, id }], setTodaysRunning)
                          pickEffort(id)
                        } else upsert({ ...entry, ...patch })
                      }
                      const removeCurrentEffort = () => {
                        if (!current) return
                        savePhysicalField('running', todaysRunning.filter((_, i) => i !== current.i), setTodaysRunning)
                        pickEffort(null)
                      }
                      const isSuicideNow = expandedHomeRun === 'Interval' && isSuicideTest(entry.test) && (entry.mode === 'suicide' || !(entry.sets || []).length)
                      const isLegacySuicide = expandedHomeRun === 'Interval' && isSuicideTest(entry.test) && !isSuicideNow
                      const runPk = pdpItemPick(`run:${expandedHomeRun}`, 'physical', 'Physical', `run:${expandedHomeRun}`, RUN_CATEGORY_CARDS.find(c => c.key === expandedHomeRun)?.label || expandedHomeRun)
                      const presets = expandedHomeRun === 'Interval'
  ? [...(RUN_PRESET_TESTS.Interval || []).filter(t => !isSuicideTest(t)), ...((entry.mode === 'time' && !isSuicideTest(entry.test)) ? [] : [...new Set([...SUICIDE_PRESETS, ...(RUN_PRESET_TESTS.Interval || []).filter(isSuicideTest)])])]
  : (RUN_PRESET_TESTS[expandedHomeRun] || [])
                      const cat = RUN_CATEGORY_CARDS.find(c => c.key === expandedHomeRun)
                      const isTimedSprints = expandedHomeRun === 'Timed Sprints'
                      const isInterval = expandedHomeRun === 'Interval'
                      const sprintMode = entry.mode || 'distance' // 'distance' = fixed distance, time is the result; 'time' = fixed time, distance is the result
                      const sprintPresets = isTimedSprints ? (sprintMode === 'time' ? TIMED_SPRINTS_TIME_PRESETS : RUN_PRESET_TESTS['Timed Sprints']) : presets
                      const intervalMode = entry.mode || 'distance' // whether the per-rep result logged is a distance or a time
const intervalModeShown = isInterval && isSuicideTest(entry.test) ? 'distance' : intervalMode // suicides live in the Distance list
                      return (
                        <div className="card neon-qpanel neon-q-physical neon-run-panel" style={{ marginBottom: 8 }}>
                          <EffortSwitcher efforts={efforts} currentKey={current?.k} isNew={!current} onPick={pickEffort} onNew={() => pickEffort('__new__')} onRemove={current ? removeCurrentEffort : null} />
                          {PdpNotes({ links: pdpInfo('physical', `run:${expandedHomeRun}`).links })}
                          {isLegacySuicide && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '0 0 8px' }}>This suicide effort was logged before end lines were recorded — its results are kept as entered. Tap + New effort to log end lines.</p>}
                          {(isTimedSprints || isInterval) && (
                            <div style={{ display: 'flex', gap: 16, marginBottom: 12, flexWrap: 'wrap' }}>
                              <div>
                                <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Type</label>
                                <div style={{ display: 'flex', gap: 4 }}>
                                  {['distance', 'time'].map(m => (
                                    <button key={m} type="button" onClick={() => upsertSetup(m === 'suicide' ? { mode: 'suicide', test: isSuicideTest(entry.test) ? entry.test : SUICIDE_PRESETS[0] } : { mode: m, ...((isTimedSprints || isSuicideTest(entry.test)) ? { test: '' } : {}) })}
                                      className="btn btn-sm" style={{ fontSize: 11, background: (isTimedSprints ? sprintMode : intervalModeShown) === m ? '#E24B4A20' : undefined, borderColor: (isTimedSprints ? sprintMode : intervalModeShown) === m ? '#E24B4A' : undefined }}>
                                      {isTimedSprints ? (m === 'distance' ? 'Fixed distance' : 'Fixed time') : (m === 'distance' ? 'Distance' : m === 'time' ? 'Time' : 'Suicide 1 m')}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <div>
                                <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Terrain</label>
                                <div style={{ display: 'flex', gap: 4 }}>
                                  {['flat', 'hill'].map(t => (
                                    <button key={t} type="button" onClick={() => upsertSetup({ terrain: t })}
                                      className="btn btn-sm" style={{ fontSize: 11, textTransform: 'capitalize', background: (entry.terrain || 'flat') === t ? '#E24B4A20' : undefined, borderColor: (entry.terrain || 'flat') === t ? '#E24B4A' : undefined }}>
                                      {t}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                          <div className="field"><label>{isTimedSprints ? (sprintMode === 'time' ? 'Fixed time' : 'Fixed distance') : 'Specific test'}</label>
                            {isTimedSprints && <button type="button" className="btn btn-sm" style={{ fontSize: 11, marginBottom: 8 }} onClick={() => setVideoTool({ mode: 'sprint', distance: (/(\d+(?:\.\d+)?)\s*m\b/.exec(entry.test || '') || [])[1] || '', label: v => `Add ${v}s to ${entry.test || 'this effort'}`, onSave: v => { upsert({ ...entry, sets: [...(entry.sets || []).filter(x => x && (typeof x !== 'object' || x.isRest || (x.value !== '' && x.value != null))), { value: String(v), isRest: false }] }); setSprintVideoTick(t => t + 1) } })}>📹 Time a sprint from video</button>}
                            {runPk.bar}
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                              {sprintPresets.map(t => (
                                <button key={shortInterval(t)} type="button" onClick={() => runPk.picking ? runPk.pick(t) : upsertSetup({ test: t })}
                                  className="btn kc-big-chip" style={{ minHeight: 48, padding: '6px 14px', fontSize: 15, background: entry.test === t ? '#E24B4A20' : undefined, borderColor: entry.test === t ? '#E24B4A' : undefined, ...(runPk.gold.has(t) && entry.test !== t ? pdpGoldStyle(true) : {}) }}>{bigNums((t => isSuicideTest(t) ? t.replace(/^Suicides\s*/i, 'Suicides · ').replace(' seconds on ', 's on / ').replace(' seconds off', 's off') : t.replace(' seconds on ', 's on ').replace(' seconds off', 's off'))(t))}</button>
                              ))}
                              <input ref={sprintTestOtherRef} defaultValue={sprintPresets.includes(entry.test) ? '' : (entry.test || '')}
                                placeholder="Other…" style={{ width: 90, flexShrink: 0 }} />
                              <button type="button" className="btn btn-sm" style={{ fontSize: 11 }}
                                onClick={() => { const val = sprintTestOtherRef.current?.value; if (val) upsertSetup({ test: val }) }}>Save</button>
                            </div>
                            {cat?.hasOnOffInput && (
                              <div style={{ marginTop: 8 }}>
                                <OnOffInput onAdd={val => upsertSetup({ test: isSuicideTest(entry.test) ? `Suicides ${val}` : val })} />
                              </div>
                            )}
                          </div>
                          <div className="field" style={{ marginBottom: 0 }}><label>{isTimedSprints ? 'Results' : isInterval ? (isSuicideNow ? 'Results (end line reached per rep)' : intervalMode === 'time' ? 'Results (time, sec)' : 'Results (distance, km)') : (cat?.resultLabel || 'Results (time)')}</label>
                            {isTimedSprints ? (
                              <TimedSprintsInput key={`${sprintMode}-${current?.k || 'new'}-${sprintVideoTick}`} sets={entry.sets || []} mode={sprintMode} fixedValue={entry.test}
                                onChange={sets => upsert({ ...entry, sets })} />
                            ) : (
                              isSuicideNow ? (
                                <SuicideInput lines={entry.sets || []} onChange={lines => upsert({ ...entry, mode: 'suicide', increment_m: 1, sets: lines, distances_m: lines.map(suicideMetres), total_m: lines.reduce((t, x) => t + suicideMetres(x), 0) })} />
                              ) : (
                              <SetInput key={`${cat?.key}-${current?.k || 'new'}`} label={entry.test || ''} unit={isInterval ? (intervalMode === 'time' ? 'sec' : 'km') : ''} sets={entry.sets || []} onChange={sets => upsert({ ...entry, sets })}
                                inputType={cat?.key === 'Timed Distance Run' ? 'time' : 'number'} placeholder={isInterval ? (intervalMode === 'time' ? 'e.g. 45' : 'e.g. 2.4') : (cat?.resultLabel ? 'e.g. 2.4' : 'e.g. 12.3')} />
                              )
                            )}
                          </div>
                          {savingPhysical && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 8 }}>Saving…</p>}
                        </div>
                      )
                    })()}
                    {expandedHomeRun && expandedHomeRun !== '__bleep__' && <HrrEntry afterTest="Timed run" colour="#F5C542" onSaveValues={saveTestValues} />}
                    {/* Bleep test + Timed run results, moved here from the old Test tab */}
                    {expandedHomeRun === '__bleep__' && renderMovedTest(['bleep'], 'neon-qpanel neon-q-physical neon-run-panel')}
                    </div>
                    )}

                    {showWattCards && (
                    <div ref={wattPanelRef}>
                    <ActivityTimer label="watt bike effort" afterTest="Watt bike" studentId={student?.id} studentName={student?.members ? `${student.members.first_name} ${student.members.last_name}` : ''}
                      onStop={s => flashSaved(`⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} -- add it to your entry`)}
                      onRecovery={r => { if (r?.pct != null) saveTestValue('HRR % (after Watt bike)', String(r.pct)) }} />
                    <WattBikePanel entries={todaysWattBike} onSaveEntries={list => savePhysicalField('watt_bike', list, setTodaysWattBike)}
                      history={sessions || []} groups={WATT_BIKE_GROUPS} presets={WATT_BIKE_PRESETS} normalize={normalizeIntervalMode}
                      singleTests={TEST_CATEGORIES.find(c => c.key === 'wattbike')?.tests || []} todaysTest={todaysTest} onSaveTest={saveTestValue} onSaveTestValues={saveTestValues} saving={savingPhysical}
                      pdpNotesFor={gk => PdpNotes({ links: pdpInfo('physical', `watt:${gk}`).links })} />
                    </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: activePhysicalCategory && (activePhysicalCategory === 'bodyweight' || activePhysicalCategory === 'stretch') ? '1fr' : '1fr 1fr', gap: 8, marginBottom: 8 }}>
                      {(!activePhysicalCategory || activePhysicalCategory === 'bodyweight') && (
                        <ModuleButton b={modules[2]} sorted={sorted} moduleSubType={moduleSubType} setModuleSubType={setModuleSubType} colour={SECTION_ACCENT_COLOURS.physical} setTab={setTab} setResultsGraphSection={setResultsGraphSection} studentId={student.id} onToggleLog={togglePhysicalLog} onQuickLog={handleQuickLog} large={activePhysicalCategory === 'bodyweight'} questionProgressByPeriod={getQuestionProgressByPeriod('physical', 'Bodyweight')} focus={physFocus('Bodyweight')} />
                      )}
                      {(!activePhysicalCategory || activePhysicalCategory === 'stretch') && (
                        <ModuleButton b={modules[3]} sorted={sorted} moduleSubType={moduleSubType} setModuleSubType={setModuleSubType} colour={SECTION_ACCENT_COLOURS.physical} setTab={setTab} setResultsGraphSection={setResultsGraphSection} studentId={student.id} onToggleLog={togglePhysicalLog} onQuickLog={handleQuickLog} large={activePhysicalCategory === 'stretch'} questionProgressByPeriod={getQuestionProgressByPeriod('physical', 'Stretch flows')} focus={physFocus('Stretch flows')} />
                      )}
                    </div>
                    {showBodyweightCards && (
                    <div ref={bodyweightPanelRef}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginBottom: expandedHomeBodyweight ? 10 : 8 }}>
                      {BODYWEIGHT_GROUPS.filter(g => g.key !== 'compound_lifts' && !qHidden(qcfg, 'physical', g.label)).sort(qSort(qcfg, 'physical', g => g.label)).sort(focusFirst('physical', g => g.label)).map((grp, gi, arr) => {
                        if (expandedHomeBodyweight === grp.key) bwOpenRow.current = Math.floor(gi / 2)
                        const complete = todaysBodyweight.some(e => bodyweightMatchesGroup(e, grp.key))
                        const active = expandedHomeBodyweight === grp.key
                        return (
                          <button className={`neon-q neon-q-physical${active ? ' is-active' : ''}${complete ? ' is-done' : ''}${fq('physical', grp.label)}`} key={grp.key} type="button" onClick={() => openOnlyPhysicalPanel('bodyweight', active ? null : grp.key)} style={{
                            order: gi * 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '14px 8px',
                            borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                            border: `2px solid ${active ? SECTION_ACCENT_COLOURS.physical : complete ? '#1D9E75' : 'var(--border)'}`,
                            background: complete ? '#1D9E7512' : 'var(--bg-secondary)',
                          }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text)', textAlign: 'center', lineHeight: 1.2 }}>{qName(qcfg, 'physical', grp.label)}</span>{pdpInfo('physical', `bw:${grp.key}`).links.length > 0 && <em className="neon-pdp-chip" aria-label="Linked to PDP">PDP</em>}
                            <span style={{ fontSize: 22 }}><AppEmoji e={grp.icon} /></span>
                            {active && !myFocus.physical && (
                              <span role="button" tabIndex={0} className="kc-setfocus" style={{ '--c': '#E6B800', display: 'block' }}
                                onClick={e => { e.stopPropagation(); const mn = new Date().toLocaleDateString('en-GB', { month: 'long' }); askKc({ title: `🎯 ${mn} focus`, body: <>Make <b>{grp.label}</b> your {mn} focus? It's locked in until the end of the month.</>, ok: 'Lock it in', onOk: () => setMyFocus('physical', grp.label) }) }}>
                                🎯 Set as my focus
                              </span>
                            )}
                          </button>
                        )
                      })}
                      {/* Jumps + Grip tests as cards in the same grid (were separate cards below). The old separate
                          Fixed Load Circuit test card is gone -- the Fixed load circuit card above logs it; earlier test results stay in Results. */}
                      {[].map(tk => /* Jumps / Grip / Punch now live in the Test session (📋 Tests card) */ { const tc = TEST_CATEGORIES.find(c => c.key === tk); if (!tc) return null; const key = `__test:${tk}`; const active = expandedHomeBodyweight === key; const complete = tc.tests.some(t => todaysTest?.[t.name] != null && todaysTest[t.name] !== ''); return (
                        <button key={key} className={`neon-q neon-q-physical${active ? ' is-active' : ''}${complete ? ' is-done' : ''}`} type="button" onClick={() => openOnlyPhysicalPanel('bodyweight', active ? null : key)}
                          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '14px 8px', borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)', border: '2px solid var(--border)', background: 'var(--bg-secondary)' }}>
                          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text)', textAlign: 'center', lineHeight: 1.2 }}>{tc.label}</span>
                          <span style={{ fontSize: 22 }}><AppEmoji e={tc.icon} /></span>
                        </button>
                      ) })}
                      {/* the open card's panel: full width, straight under the row the card is in */}
                      {expandedHomeBodyweight && !expandedHomeBodyweight.startsWith('__test:') && (
                        <div style={{ gridColumn: '1 / -1', order: (bwOpenRow.current * 2 + 1) * 2 + 1, minWidth: 0 }}>
                          {expandedHomeBodyweight && !expandedHomeBodyweight.startsWith('__test:') && <ActivityTimer label="bodyweight set" afterTest="Body weight max reps" studentId={student?.id} studentName={student?.members ? `${student.members.first_name} ${student.members.last_name}` : ''}
                      onStop={s => flashSaved(`⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} -- add it to your entry`)}
                      onRecovery={r => { if (r?.pct != null) saveTestValue('HRR % (after Body weight max reps)', String(r.pct)) }} />}
                          {expandedHomeBodyweight && !expandedHomeBodyweight.startsWith('__test:') && renderBwPanel(expandedHomeBodyweight)}
                          {expandedHomeBodyweight && !expandedHomeBodyweight.startsWith('__test:') && <HrrEntry afterTest="Body weight max reps" colour="#F5C542" onSaveValues={saveTestValues} />}
                        </div>
                      )}
                    </div>
                    {/* Jumps, Grip and Fixed load circuit results, moved here from the old Test tab */}
                    {expandedHomeBodyweight?.startsWith?.('__test:') && renderMovedTest([expandedHomeBodyweight.slice(7)], 'neon-qpanel neon-q-physical neon-run-panel')}
                    </div>
                    )}

                    {showStretchCards && (
                    <div ref={stretchPanelRef}>
                    {expandedStretchFlow != null && STRETCH_FLOWS[expandedStretchFlow] ? (() => {
                      // One flow opened full-size: the full list, easy to read
                      // mid-stretch, with a Done button at the bottom
                      const i = expandedStretchFlow
                      const flow = STRETCH_FLOWS[i]
                      const complete = !!todaysStretches[i]
                      const setDone = done => { const next = [...todaysStretches]; next[i] = done ? flow.label : ''; savePhysicalField('stretch_flows', next, setTodaysStretches, done ? `🤸 ${flow.label} completed` : `${flow.label} marked as not done`) }
                      return (
                        <div style={{ marginBottom: 8 }}>
                          <button type="button" className="btn btn-sm" style={{ marginBottom: 8 }} onClick={() => setExpandedStretchFlow(null)}>← All stretch flows</button>
                          <div onClick={() => setExpandedStretchFlow(null)} title="Tap to minimise" className={`neon-flow-open${complete ? ' is-done' : ''}`} style={{
                            padding: '18px 16px', borderRadius: 'var(--radius)', cursor: 'pointer',
                            border: `2px solid ${complete ? '#EF9F27' : 'var(--border)'}`,
                            background: complete ? '#EF9F2712' : 'var(--bg-secondary)',
                          }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, marginBottom: 14 }}>
                              <span style={{ fontSize: 28 }}>{complete ? '✓' : '🤸'}</span>
                              <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)', textAlign: 'center' }}>{flow.label}</span>
                              {physFocus('Stretch flows')?.sub && sameQ(physFocus('Stretch flows').sub, flow.label) && <span className="neon-q-focus" aria-label="Monthly focus">🎯</span>}
                              <span style={{ fontSize: 12, color: 'var(--text-tertiary)', textAlign: 'center' }}>{flow.timing}</span>
                            </div>
                            <ol style={{ margin: '0 0 18px', paddingLeft: 22, fontSize: 15, lineHeight: 1.8, color: 'var(--text)' }}>
                              {flow.stretches.map(st => <li key={st}>{st}</li>)}
                            </ol>
                            <button type="button" className="btn" onClick={e => { e.stopPropagation(); setFollowFlow(i) }}
                              style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: 15, fontWeight: 800, marginBottom: 10, border: '2px solid #E6B800', color: '#E6B800', background: 'transparent' }}>
                              ▶ Follow along
                            </button>
                            {followFlow === i && <StretchPlayer flow={flow} colour="#E6B800" onClose={() => setFollowFlow(null)}
                              onFinish={() => { setFollowFlow(null); if (!complete) setDone(true); else flashSaved('✓ Saved') }} />}
                            {complete ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} onClick={e => e.stopPropagation()}>
                                <div style={{ textAlign: 'center', padding: '12px', borderRadius: 'var(--radius)', background: '#EF9F27', color: '#fff', fontWeight: 700, fontSize: 15 }}>✓ Completed today</div>
                                <button type="button" className="btn btn-sm" style={{ justifyContent: 'center' }} disabled={savingPhysical}
                                  onClick={() => { if (window.confirm(`Mark "${flow.label}" as not done? This removes today's entry.`)) setDone(false) }}>
                                  Undo
                                </button>
                              </div>
                            ) : (
                              <button type="button" className="btn btn-primary" disabled={savingPhysical}
                                style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: 15, fontWeight: 700 }}
                                onClick={e => { e.stopPropagation(); setDone(true) }}>
                                {savingPhysical ? 'Saving…' : 'Done'}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })() : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginBottom: 8 }}>
                      {STRETCH_FLOWS.map((flow, i) => {
                        const complete = !!todaysStretches[i]
                        return (
                          <button className={`neon-flow-tile${complete ? ' is-done' : ''}`} key={i} type="button"
                            // Tapping a card opens it full-size; completing is done with its Done button
                            onClick={() => setExpandedStretchFlow(i)}
                            style={{
                              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '14px 8px',
                              borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                              border: `2px solid ${complete ? '#EF9F27' : 'var(--border)'}`,
                              background: complete ? '#EF9F2712' : 'var(--bg-secondary)', textAlign: 'left',
                            }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, width: '100%', marginBottom: 6 }}>
                              <span style={{ fontSize: 16 }}>{complete ? '✓' : '🤸'}</span>
                              <span style={{ fontSize: 9, fontWeight: 600, color: 'var(--text)', textAlign: 'center', lineHeight: 1.2 }}>{flow.label}</span>
                              {physFocus('Stretch flows')?.sub && sameQ(physFocus('Stretch flows').sub, flow.label) && <span style={{ fontSize: 12 }} aria-label="Monthly focus">🎯</span>}
                              <span style={{ fontSize: 7, color: 'var(--text-tertiary)', textAlign: 'center' }}>{flow.timing}</span>
                            </div>
                            <ul style={{ margin: 0, paddingLeft: 14, fontSize: 8, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                              {flow.stretches.map(s => <li key={s}>{s}</li>)}
                            </ul>
                          </button>
                        )
                      })}
                    </div>
                    )}
                    {savingPhysical && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 8 }}>Saving…</p>}
                    {/* Stretches, moved here from the old Test tab and relabelled Ranges */}
                    {renderMovedTest(['stretches'], 'neon-qpanel neon-q-physical neon-run-panel')}
                    </div>
                    )}

                    {!activePhysicalCategory && (
                    <div className="neon-snc-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                    <div className="neon-snc-bar" style={{
                      display: 'flex', alignItems: 'stretch', width: '100%', marginBottom: 0,
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                      overflow: 'hidden', fontFamily: 'var(--font-sans)',
                    }}>
                      <button onClick={() => setShowSncCards(v => !v)} style={{
                        flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
                        padding: '8px 4px', background: 'none', border: 'none', borderRight: '1px solid var(--border)', cursor: 'pointer',
                        minWidth: 0,
                      }}>
                        <span style={{ fontSize: 16 }}><AppEmoji e="kettlebell" /></span>
                        <span style={{ fontSize: 9, fontWeight: 500, whiteSpace: 'nowrap' }}>SnC</span>
                        {physFocus('SnC') && <span className="neon-q-focus-row"><span className="neon-q-focus" aria-label="Monthly focus">🎯</span>{physFocus('SnC').sub && <span className="neon-q-focus-sub">{physFocus('SnC').sub}</span>}</span>}
                      </button>
                      <button onClick={() => setShowSncCards(v => !v)} style={{
                        width: 58, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                        padding: '8px 4px', background: 'none', border: 'none', cursor: 'pointer',
                      }}>
                        <span style={{ fontSize: 8, color: 'var(--text-tertiary)', textAlign: 'center', lineHeight: 1.3 }}>
                          {todaysSnc.length > 0 ? `Logged ${todaysSnc.length}×` : 'Not logged'}
                        </span>
                      </button>
                    </div>
                    <button type="button" className="neon-snc-bar ts-open-card" onClick={() => { setTestSessionCat(null); setTestSessionOpen(true) }} style={{
                      order: 4,   /* Tests last: bottom right, after Compound lifts + Other sessions */
                      display: 'flex', alignItems: 'stretch', width: '100%', padding: 0, cursor: 'pointer', color: 'inherit',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden', fontFamily: 'var(--font-sans)',
                    }}>
                      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, padding: '8px 4px', borderRight: '1px solid var(--border)', minWidth: 0 }}>
                        <span style={{ fontSize: 16 }}><AppEmoji e="📋" /></span>
                        <span style={{ fontSize: 9, fontWeight: 500, whiteSpace: 'nowrap' }}>Tests</span>
                      </span>
                      <span style={{ width: 58, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 4px' }}>
                        <span style={{ fontSize: 8, color: 'var(--text-tertiary)', textAlign: 'center', lineHeight: 1.3 }}>{todaysTest && Object.values(todaysTest).some(v => v !== '' && v != null) ? 'Logged today' : 'Log results'}</span>
                      </span>
                    </button>
                    {/* Compound Lifts (Weights): same card as SnC / Tests, left of Other sessions -- opens its panel under the row */}
                    {(() => { const n = todaysBodyweight.filter(e => bodyweightMatchesGroup(e, 'compound_lifts')).length; return (
                    <button type="button" className={`neon-snc-bar neon-compound${showCompoundLifts ? ' is-active' : ''}`} onClick={() => setShowCompoundLifts(v => !v)} style={{
                      display: 'flex', alignItems: 'stretch', width: '100%', padding: 0, cursor: 'pointer', color: 'inherit',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden', fontFamily: 'var(--font-sans)',
                    }}>
                      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, padding: '8px 4px', borderRight: '1px solid var(--border)', minWidth: 0 }}>
                        <span style={{ fontSize: 16 }}><AppEmoji e="barbell" /></span>
                        <span style={{ fontSize: 9, fontWeight: 500, textAlign: 'center', lineHeight: 1.05 }}>Compound lifts</span>
                      </span>
                      <span style={{ width: 58, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 4px' }}>
                        <span style={{ fontSize: 8, color: 'var(--text-tertiary)', textAlign: 'center', lineHeight: 1.3 }}>{n ? `Logged ${n}×` : 'Not logged'}</span>
                      </span>
                    </button>
                    ) })()}
                    {student?.id && <OtherSessions studentId={student.id} bar history={sessions || []} todaysOther={[].concat((sessions.find(x => x.session_date === new Date().toISOString().split('T')[0]) || {}).other_session || [])} onSaveOther={list => savePhysicalField('other_session', list, () => {})} />}
                    </div>
                    )}
                    {showSncCards && (
                      <div className="card neon-qpanel neon-q-physical neon-run-panel" style={{ marginBottom: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                          <button type="button" className="btn btn-sm neon-danger" style={{ fontSize: 11 }}
                            onClick={() => { if (window.confirm('Remove every S&C routine logged today?')) savePhysicalField('snc', [], setTodaysSnc) }}>✕ Clear all</button>
                        </div>
                        {todaysSnc.map((entry, i) => (
                          <div key={i} style={{ marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                              <span style={{ fontSize: 13, fontWeight: 600 }}>{entry.routine}</span>
                              <button onClick={() => savePhysicalField('snc', todaysSnc.filter((_, idx) => idx !== i), setTodaysSnc)}
                                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 14 }}>×</button>
                            </div>
                            <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                              <input ref={el => { sncDescRefs.current[i] = el }} defaultValue={entry.description || ''}
                                placeholder="What does this routine consist of?" style={{ flex: 1 }} />
                              <button type="button" className="btn btn-sm" style={{ fontSize: 11 }}
                                onClick={() => { const next = [...todaysSnc]; next[i] = { ...next[i], description: sncDescRefs.current[i]?.value ?? '' }; savePhysicalField('snc', next, setTodaysSnc) }}>Save</button>
                            </div>
                            <SetInput key={i} sets={entry.sets || []}
                              onChange={sets => { const next = [...todaysSnc]; next[i] = { ...next[i], sets }; savePhysicalField('snc', next, setTodaysSnc) }}
                              placeholder="e.g. done, or a time/score" />
                          </div>
                        ))}
                        <div className="field"><label>Add a routine</label>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                            {SNC_ROUTINE_PRESETS.filter(r => !todaysSnc.some(e => e.routine === r)).map(r => (
                              <button key={r} type="button" className="btn btn-sm"
                                onClick={() => savePhysicalField('snc', [...todaysSnc, { routine: r, description: '', sets: [] }], setTodaysSnc)}>{r}</button>
                            ))}
                            <input value={sncRoutineDraft} onChange={e => setSncRoutineDraft(e.target.value)} placeholder="Or write your own…" style={{ width: 130 }} />
                            <button type="button" className="btn btn-sm" disabled={!sncRoutineDraft}
                              onClick={() => { savePhysicalField('snc', [...todaysSnc, { routine: sncRoutineDraft, description: '', sets: [] }], setTodaysSnc); setSncRoutineDraft('') }}>Add</button>
                          </div>
                        </div>
                        {savingPhysical && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>Saving…</p>}
                        {/* Max lifts, moved here from the old Test tab */}
                        {renderMovedTest(['maxlifts'])}
                      </div>
                    )}
                    {/* Compound Lifts (Weights): its own card under Physical (same exercises + saved entries as before) */}
                    {(!activePhysicalCategory || showCompoundLifts) && (() => { const complete = todaysBodyweight.some(e => bodyweightMatchesGroup(e, 'compound_lifts')); return (
                      <div style={{ marginBottom: showCompoundLifts ? 8 : 0 }}>
                        {showCompoundLifts && <div>{renderBwPanel('compound_lifts')}</div>}
                      </div>
                    ) })()}

                    </div>
                    </div>

                    <div ref={techniqueSectionRef} className={showTechniqueSection ? 'neon-opens-up' : undefined} style={{ order: showTechniqueSection ? 10 : 3, display: 'flex', flexDirection: 'column-reverse', alignItems: 'center', minWidth: 0, gridColumn: showTechniqueSection ? '1 / -1' : 'auto' }}>
                    <button type="button" className={`neon-pillar neon-bl${showTechniqueSection ? ' is-open' : ''}`} onClick={() => { if (pillarGuard('technique')) return; setShowTechniqueSection(v => { if (!v) if (v) setExpandedTechniqueCategory(null); return !v }) }} style={showTechniqueSection ? {
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 8,
                      textAlign: 'center', padding: '12px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    } : {
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 12,
                      textAlign: 'center', padding: '18px 14px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%' }}>
                        <span style={{ fontFamily: 'Anton, sans-serif', fontSize: showTechniqueSection ? 28 : 17, letterSpacing: 0.5, lineHeight: 1, color: '#378ADD' }}><img src="/logos/neon/technical.png" alt="" className="neon-pillar-icon" /><span className="neon-title-text">TECHNICAL</span>{showTechniqueSection && HeaderViewPill({ view: { sectionKey: 'technique', label: 'Technical', colour: '#2F6BFF' } })}{SectionPoints({ sec: 'technique' })}</span>
                      </div>
                      {showTechniqueSection && <div className="neon-graph-row">{WeekCompletionGraph({ sectionKey: 'technique', colour: '#2F6BFF', embedded: true })}<LeaguePos big open p={sectionLeague.technical} /></div>}
                      {showTechniqueSection && <SectionQuote section="technical" colour="#2F6BFF" />}
                      <SectionProgressBars sectionKey="technique" ropes="bl" />
                    </button>

                    <div className={(pillarView['technique'] || 'questions') === 'pdp' ? 'pv-pdp' : undefined} style={{
                      overflow: 'hidden', transition: 'max-height 0.35s ease, opacity 0.25s ease',
                      maxHeight: showTechniqueSection ? 8000 : 0, opacity: showTechniqueSection ? 1 : 0,
                    }}>
                      {PillarTabs({ pillar: 'technique', label: 'Technical', colour: '#2F6BFF' })}
                      {PillarPdpList({ pillar: 'technique', pillarLabel: 'Technical', focus: FocusPicker({ sec: 'technique', colour: '#2F6BFF', options: [...new Set(TECHNIQUE_STYLES.filter(({ style }) => (student?.is_kr && isKrbaToo(student)) ? true : student?.discipline === 'KRBA' ? style === 'Boxing' : student?.is_kr ? style === 'Kickboxing' : true).flatMap(({ categories }) => Object.keys(categories)))] }) })}
                      {AddedQuestions({ sec: 'technique' })}
                    {TECHNIQUE_STYLES.filter(({ style }) => {
                      // KRBA athletes only need Boxing questions, KR
                      // Kickboxing athletes only need Kickboxing ones --
                      // any other discipline still sees both, unchanged.
                      if (student.is_kr && isKrbaToo(student)) return true   // does both: sees both
                      if (student.discipline === 'KRBA') return style === 'Boxing'
                      if (student.is_kr) return style === 'Kickboxing'
                      return true
                    }).map(({ style, categories }) => {
                      const hasActiveInThisStyle = Object.keys(categories).some(cat => expandedTechniqueCategory === `${style}::${cat}`)
                      if (expandedTechniqueCategory && !hasActiveInThisStyle) return null
                      return (
                      <div key={style} style={{ marginBottom: 14 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                          {style} Techniques
                          <QuestionProgressBadge sectionKey="technique" questionLabel={style} />
                        </div>
                        {!expandedTechniqueCategory && <SwipeHint />}
                        <div className={expandedTechniqueCategory ? undefined : 'q-swipe'} style={{ display: 'grid', gridTemplateColumns: expandedTechniqueCategory ? '1fr' : 'repeat(2, 1fr)', gap: 8, marginBottom: 8 }}>
                          {Object.keys(categories).filter(cat => !qHidden(qcfg, 'technique', cat)).sort(qSort(qcfg, 'technique', c => c)).sort(focusFirst('technique', c => c)).filter(cat => !expandedTechniqueCategory || expandedTechniqueCategory === `${style}::${cat}`).map(cat => {
                            const catKey = `${style}::${cat}`
                            const active = expandedTechniqueCategory === catKey
                            const picksT = todaysTechniques.filter(t => t.style === style && t.category === cat), count = picksT.length
                            const pickNames = [...new Set(picksT.map(t => t.technique).filter(x => x && x !== 'Quick log' && x !== mySub('technique', cat)))]
                            return (
                              <button className={`neon-q neon-q-technical${active ? ' is-active' : ''}${count ? ' is-done' : ''}${fq('technique', cat)}`} key={cat} type="button"
                                onClick={() => setExpandedTechniqueCategory(active ? null : catKey)}
                                style={{
                                  display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, padding: active ? '20px 14px' : '18px 14px',
                                  borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                                  border: `2px solid ${active ? '#E24B4A' : count ? '#1D9E75' : 'var(--border)'}`,
                                  background: count ? '#1D9E7512' : 'var(--bg-secondary)',
                                }}>
                                <QuestionProgressBarsVertical sectionKey="technique" questionLabel={cat} doneStyle={style} />{pdpInfo('technique', `${style}::${cat}`).links.length > 0 && <em className="neon-pdp-chip" aria-label="Linked to PDP">PDP</em>}
                                <span style={{ flex: 1, textAlign: 'center' }}>
                                  <span style={{ display: 'block', fontSize: active ? 13 : 11, fontWeight: active ? 700 : 600, color: 'var(--text)', lineHeight: 1.2 }}>{qName(qcfg, 'technique', cat)}</span>
                                  {count > 0 && (pickNames.length || !mySub('technique', cat)) && <span style={{ display: 'block', fontSize: active ? 11 : 9, color: '#1D9E75', fontWeight: 600 }}>{pickNames.length ? pickNames.join(' · ') : `✓ done${count > 1 ? ` ×${count}` : ''}`}</span>}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                        {Object.entries(categories).map(([cat, items]) => {
                          const catKey = `${style}::${cat}`
                          if (expandedTechniqueCategory !== catKey) return null
                          return (
                            <div key={catKey} className="card neon-qpanel neon-q-technical" style={{ marginBottom: 8 }}>
                              {HistoryViewButton({ view: { sectionKey: 'technique', q: catKey, label: cat, colour: '#2F6BFF' }, style: { marginBottom: 8 } })}
                              {ChecklistPicker({ draftKey: `tec:${style}::${cat}`, isFocus: fq('technique', cat).includes('is-focus'), subFocus: mySub('technique', cat), onSetSub: sub => setMySubFocus('technique', cat, sub), items, colour: '#2F6BFF', pdp: pdpInfo('technique', `${style}::${cat}`), pdpTarget: null, logged: todaysTechniques.filter(t => t.style === style && t.category === cat).map(t => ({ item: t.technique, note: t.note, at: t.at })), onAdd: (arr, note) => savePhysicalField('techniques', [...todaysTechniques, ...arr.map(technique => ({ style, category: cat, technique, note, at: new Date().toISOString() }))], setTodaysTechniques), onRemove: (technique, nth = 0) => { let k = -1; savePhysicalField('techniques', todaysTechniques.filter(t => !((t.style === style && t.category === cat && t.technique === technique) && ++k === nth)), setTodaysTechniques) }, onUpdateNote: (technique, note, nth = 0) => { let k = -1; savePhysicalField('techniques', todaysTechniques.map(t => ((t.style === style && t.category === cat && t.technique === technique) && ++k === nth) ? { ...t, note } : t), setTodaysTechniques) } })}
                              <QuestionMediaUpload sectionKey="technique" questionLabel={cat} />
                            </div>
                          )
                        })}
                      </div>
                      )
                    })}
                    {savingPhysical && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 8 }}>Saving…</p>}
                    </div>
                    </div>

                    <div ref={tacticalSectionRef} style={{ order: showTacticalSection ? 0 : 2, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0, gridColumn: showTacticalSection ? '1 / -1' : (showMentalitySection ? '2' : 'auto') }}>
                    <button type="button" className={`neon-pillar neon-tr${showTacticalSection ? ' is-open' : ''}`} onClick={() => { if (pillarGuard('tactical')) return; setShowTacticalSection(v => { if (!v) setTimeout(() => tacticalSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); if (v) setExpandedTacticalCategory(null); return !v }) }} style={showTacticalSection ? {
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 8,
                      textAlign: 'center', padding: '12px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    } : {
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 12,
                      textAlign: 'center', padding: '18px 14px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%' }}>
                        <span style={{ fontFamily: 'Anton, sans-serif', fontSize: showTacticalSection ? 28 : 17, letterSpacing: 0.5, lineHeight: 1, color: '#E24B4A' }}><img src="/logos/neon/tactical.png" alt="" className="neon-pillar-icon" /><span className="neon-title-text">TACTICAL</span>{showTacticalSection && HeaderViewPill({ view: { sectionKey: 'tactical', label: 'Tactical', colour: '#FF2A2A' } })}{SectionPoints({ sec: 'tactical' })}</span>
                      </div>
                      {showTacticalSection && <div className="neon-graph-row">{WeekCompletionGraph({ sectionKey: 'tactical', colour: '#FF2A2A', embedded: true })}<LeaguePos big open p={sectionLeague.tactical} /></div>}
                      {showTacticalSection && <SectionQuote section="tactical" colour="#FF2A2A" />}
                      <SectionProgressBars sectionKey="tactical" ropes="tr" />
                    </button>

                    <div className={(pillarView['tactical'] || 'questions') === 'pdp' ? 'pv-pdp' : undefined} style={{
                      overflow: 'hidden', transition: 'max-height 0.35s ease, opacity 0.25s ease',
                      maxHeight: showTacticalSection ? 8000 : 0, opacity: showTacticalSection ? 1 : 0,
                    }}>
                      {PillarTabs({ pillar: 'tactical', label: 'Tactical', colour: '#FF2A2A' })}
                      {PillarPdpList({ pillar: 'tactical', pillarLabel: 'Tactical', focus: FocusPicker({ sec: 'tactical', colour: '#FF2A2A', options: ['Video analysis', ...Object.keys(TACTICAL_CATEGORIES)] }) })}
                      {AddedQuestions({ sec: 'tactical' })}
                    {!expandedTacticalCategory && <SwipeHint />}
                    <div className={expandedTacticalCategory ? undefined : 'q-swipe'} style={{ display: 'grid', gridTemplateColumns: expandedTacticalCategory ? '1fr' : 'repeat(2, 1fr)', gap: 8, marginBottom: 8 }}>
                      {['__videoAnalysis__'].concat(Object.keys(TACTICAL_CATEGORIES)).filter(cat => !qHidden(qcfg, 'tactical', cat === '__videoAnalysis__' ? 'Video analysis' : cat)).sort(qSort(qcfg, 'tactical', c => c === '__videoAnalysis__' ? 'Video analysis' : c)).sort(focusFirst('tactical', c => c === '__videoAnalysis__' ? 'Video analysis' : c)).filter(cat => !expandedTacticalCategory || expandedTacticalCategory === cat).map(cat => {
                        if (cat === '__videoAnalysis__') {
                          const active = expandedTacticalCategory === cat
                          const complete = !!todaysMentalityLog.videoAnalysis?.type
                          return (
                            <button className={`neon-q neon-q-tactical${active ? ' is-active' : ''}${complete ? ' is-done' : ''}${fq('tactical', 'Video analysis')}`} key={cat} type="button" onClick={() => setExpandedTacticalCategory(active ? null : cat)} style={{
                              display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, padding: active ? '20px 14px' : '18px 14px',
                              borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                              border: `2px solid ${active ? '#E24B4A' : complete ? '#1D9E75' : 'var(--border)'}`,
                              background: complete ? '#1D9E7512' : 'var(--bg-secondary)',
                            }}>
                              <QuestionProgressBarsVertical sectionKey="mentality" questionLabel="Video analysis" focusSec="tactical" />{pdpInfo('tactical', '__videoAnalysis__').links.length > 0 && <em className="neon-pdp-chip" aria-label="Linked to PDP">PDP</em>}
                              <span style={{ flex: 1, fontSize: active ? 13 : 11, fontWeight: active ? 700 : 600, color: 'var(--text)', textAlign: 'center', lineHeight: 1.2 }}>Video Analysis</span>
                              <span style={{ fontSize: active ? 20 : 16, flexShrink: 0 }}>🎥</span>
                            </button>
                          )
                        }
                        const cat_ = cat
                        const active = expandedTacticalCategory === cat_
                        const picksA = todaysTactical.filter(t => t.category === cat_), count = picksA.length
                        const pickNames = [...new Set(picksA.map(t => t.item).filter(x => x && x !== 'Quick log' && x !== mySub('tactical', cat_)))]
                        return (
                          <button className={`neon-q neon-q-tactical${active ? ' is-active' : ''}${count ? ' is-done' : ''}${fq('tactical', cat_)}`} key={cat_} type="button"
                            onClick={() => setExpandedTacticalCategory(active ? null : cat_)}
                            style={{
                              display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, padding: active ? '20px 14px' : '18px 14px',
                              borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                              border: `2px solid ${active ? '#E24B4A' : count ? '#1D9E75' : 'var(--border)'}`,
                              background: count ? '#1D9E7512' : 'var(--bg-secondary)',
                            }}>
                            <QuestionProgressBarsVertical sectionKey="tactical" questionLabel={cat_} />{pdpInfo('tactical', cat_).links.length > 0 && <em className="neon-pdp-chip" aria-label="Linked to PDP">PDP</em>}
                            <span style={{ flex: 1, textAlign: 'center' }}>
                              <span style={{ display: 'block', fontSize: active ? 13 : 11, fontWeight: active ? 700 : 600, color: 'var(--text)', lineHeight: 1.2 }}>{qName(qcfg, 'tactical', cat_)}</span>
                              {count > 0 && (pickNames.length || !mySub('tactical', cat_)) && <span style={{ display: 'block', fontSize: active ? 11 : 9, color: '#1D9E75', fontWeight: 600 }}>{pickNames.length ? pickNames.join(' · ') : `✓ done${count > 1 ? ` ×${count}` : ''}`}</span>}
                            </span>
                          </button>
                        )
                      })}
                      {/* 📚 Study videos the coach shared -- sits in the space beside the focus card. Watching doesn't log or mark anything done. */}
                      {(!expandedTacticalCategory || expandedTacticalCategory === '__study__') && (
                        <button type="button" className={`neon-q neon-q-tactical kc-study-tile${myFocus.tactical ? ' kc-study-pin' : ''}${expandedTacticalCategory === '__study__' ? ' is-active' : ''}`}
                          onClick={() => setExpandedTacticalCategory(c => c === '__study__' ? null : '__study__')}
                          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '18px 14px', borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                            border: `2px solid ${expandedTacticalCategory === '__study__' ? '#E24B4A' : '#E24B4A66'}`, background: 'var(--bg-secondary)', color: 'var(--text)' }}>
                          <span style={{ fontSize: 26 }}>📚</span>
                          <span style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 18, letterSpacing: 0.5, textTransform: 'uppercase', lineHeight: 1.05, textAlign: 'center' }}>View study videos</span>
                          <span style={{ fontSize: 11, color: '#FF8A8A', fontWeight: 700 }}>{expandedTacticalCategory === '__study__' ? '▲ Hide' : '▼ Show list'}</span>
                        </button>
                      )}
                    </div>
                    {expandedTacticalCategory === '__study__' && (
                      <div className="card neon-qpanel neon-q-tactical" style={{ marginBottom: 8 }}>
                        <AthleteFightFootage studentId={student?.id} onlyStudy title="📚 Study videos" />
                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>Watching a video doesn't log anything -- log what you did on the question card.</div>
                        <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setExpandedTacticalCategory(null)}>← Back</button>
                      </div>
                    )}
                    {expandedTacticalCategory === '__videoAnalysis__' && (
                      <div className="card neon-qpanel neon-q-tactical" style={{ marginBottom: 8 }}>
                        {PdpNotes({ links: pdpInfo('tactical', '__videoAnalysis__').links })}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                          {HistoryViewButton({ view: { sectionKey: 'mentality', q: 'videoAnalysis', label: 'Video Analysis', colour: '#FF2A2A' }, style: { marginRight: 'auto' } })}
                          <button type="button" className="btn btn-sm" onClick={() => clearMentalityQuestion('videoAnalysis')} style={{ fontSize: 11 }}>✕ Clear</button>
                        </div>
                        {MultiSessionTypeLogger({ field: 'videoAnalysis', options: VIDEO_ANALYSIS_OPTIONS })}
                        <QuestionMediaUpload sectionKey="tactical" questionLabel="Video Analysis" />
                      </div>
                    )}
                    {Object.entries(TACTICAL_CATEGORIES).map(([cat, items]) => {
                      if (expandedTacticalCategory !== cat) return null
                      return (
                        <div key={cat} className="card neon-qpanel neon-q-tactical" style={{ marginBottom: 8 }}>
                          {HistoryViewButton({ view: { sectionKey: 'tactical', q: cat, label: cat, colour: '#FF2A2A' }, style: { marginBottom: 8 } })}
                          {ChecklistPicker({ draftKey: `tac:${cat}`, isFocus: fq('tactical', cat).includes('is-focus'), subFocus: mySub('tactical', cat), onSetSub: sub => setMySubFocus('tactical', cat, sub), items, colour: '#FF2A2A', pdp: pdpInfo('tactical', cat), pdpTarget: null, logged: todaysTactical.filter(t => t.category === cat).map(t => ({ item: t.item, note: t.note, at: t.at })), onAdd: (arr, note) => savePhysicalField('tactical', [...todaysTactical, ...arr.map(item => ({ category: cat, item, note, at: new Date().toISOString() }))], setTodaysTactical), onRemove: (item, nth = 0) => { let k = -1; savePhysicalField('tactical', todaysTactical.filter(t => !((t.category === cat && t.item === item) && ++k === nth)), setTodaysTactical) }, onUpdateNote: (item, note, nth = 0) => { let k = -1; savePhysicalField('tactical', todaysTactical.map(t => ((t.category === cat && t.item === item) && ++k === nth) ? { ...t, note } : t), setTodaysTactical) } })}
                          <QuestionMediaUpload sectionKey="tactical" questionLabel={cat} />
                        </div>
                      )
                    })}
                    {savingPhysical && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 8 }}>Saving…</p>}
                    </div>
                    </div>

                    <div ref={mentalitySectionRef} style={{ order: showMentalitySection ? 0 : 1, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0, gridColumn: showMentalitySection ? '1 / -1' : 'auto' }}>
                    <button type="button" className={`neon-pillar neon-tl${showMentalitySection ? ' is-open' : ''}`} onClick={() => { if (pillarGuard('mentality')) return; setShowMentalitySection(v => { if (!v) setTimeout(() => mentalitySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); if (v) setExpandedHomeMentality(null); return !v }) }} style={showMentalitySection ? {
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 8,
                      textAlign: 'center', padding: '12px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    } : {
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 12,
                      textAlign: 'center', padding: '18px 14px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%' }}>
                        <span style={{ fontFamily: 'Anton, sans-serif', fontSize: showMentalitySection ? 28 : 17, letterSpacing: 0.5, lineHeight: 1, color: '#8B5CF6' }}><img src="/logos/neon/mentality.png" alt="" className="neon-pillar-icon" /><span className="neon-title-text">MENTALITY</span>{showMentalitySection && HeaderViewPill({ view: { sectionKey: 'mentality', label: 'Mentality', colour: '#22B14C' } })}{SectionPoints({ sec: 'mentality' })}</span>
                      </div>
                      {showMentalitySection && <div className="neon-graph-row">{WeekCompletionGraph({ sectionKey: 'mentality', colour: '#22B14C', embedded: true })}<LeaguePos big open p={sectionLeague.mentality} /></div>}
                      {showMentalitySection && <SectionQuote section="mentality" colour="#22B14C" />}
                      <SectionProgressBars sectionKey="mentality" ropes="tl" />
                    </button>

                    <div className={(pillarView['mentality'] || 'questions') === 'pdp' ? 'pv-pdp' : undefined} style={{
                      overflow: 'hidden', transition: 'max-height 0.35s ease, opacity 0.25s ease',
                      maxHeight: showMentalitySection ? 4000 : 0, opacity: showMentalitySection ? 1 : 0,
                    }}>
                      {PillarTabs({ pillar: 'mentality', label: 'Mentality', colour: '#22B14C' })}
                      {PillarPdpList({ pillar: 'mentality', pillarLabel: 'Mentality', focus: FocusPicker({ sec: 'mentality', colour: '#22B14C', options: MENTALITY_QUESTIONS.map(q => q.label) }) })}
                      {AddedQuestions({ sec: 'mentality' })}
                    {!expandedHomeMentality && <SwipeHint />}
                    <div className={expandedHomeMentality ? undefined : 'q-swipe'} style={{ display: 'grid', gridTemplateColumns: expandedHomeMentality ? '1fr' : 'repeat(2, 1fr)', gap: 8, marginBottom: expandedHomeMentality ? 10 : 8 }}>
                      {MENTALITY_QUESTIONS.filter(q => !qHidden(qcfg, 'mentality', q.label)).sort(qSort(qcfg, 'mentality', q => q.label)).sort(focusFirst('mentality', q => q.label)).filter(q => !expandedHomeMentality || expandedHomeMentality === q.key).map(q => {
                        const complete = q.key === 'alterEgo' ? !!(alterEgoWorkbook.topTraits?.some(Boolean) || alterEgoWorkbook.nameOption1) : isMentalityQComplete(q.key, todaysMentalityLog)
                        const active = expandedHomeMentality === q.key
                        return (
                          <button className={`neon-q neon-q-mentality${active ? ' is-active' : ''}${complete ? ' is-done' : ''}${fq('mentality', q.label)}`} key={q.key} type="button" onClick={() => q.key === 'alterEgo' ? setShowAlterEgoModal(true) : setExpandedHomeMentality(active ? null : q.key)} style={{
                            display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, padding: active ? '20px 14px' : '18px 14px',
                            borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                            border: `2px solid ${active ? SECTION_ACCENT_COLOURS.mentality : complete ? '#6D28D9' : 'var(--border)'}`,
                            background: complete ? '#6D28D912' : 'var(--bg-secondary)',
                          }}>
                            <QuestionProgressBarsVertical sectionKey="mentality" questionLabel={q.label} />{pdpInfo('mentality', q.key).links.length > 0 && <em className="neon-pdp-chip" aria-label="Linked to PDP">PDP</em>}{(q.key === 'meditation' || q.key === 'coldWater' || q.key === 'sleep') && (wearableSuggestionsFor(q.key).length > 0 || (q.key === 'sleep' && todaysWellbeing.sleep?.unconfirmed)) && <em className="neon-wear-chip" aria-label="Wearable suggestion available">⌚</em>}
                            <span style={{ flex: 1, fontSize: active ? 13 : 11, fontWeight: active ? 700 : 600, color: 'var(--text)', textAlign: 'center', lineHeight: 1.2 }}>{qName(qcfg, MENTALITY_KEYSET.has(q.key) ? 'mentality' : 'wellbeing', q.label)}</span>
                            <span style={{ fontSize: active ? 26 : 20, flexShrink: 0 }}><AppEmoji e={q.icon} /></span>
                          </button>
                        )
                      })}
                    </div>

                    {expandedHomeMentality && (
                      <div className="card neon-qpanel neon-q-mentality" style={{ marginBottom: 8 }}>
                        {PdpNotes({ links: pdpInfo('mentality', expandedHomeMentality).links })}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                          {HistoryViewButton({ view: { sectionKey: 'mentality', q: expandedHomeMentality, label: MENTALITY_QUESTIONS.find(q => q.key === expandedHomeMentality)?.label || expandedHomeMentality, colour: '#22B14C' }, style: { marginRight: 'auto' } })}
                          <button type="button" className="btn btn-sm" onClick={() => clearMentalityQuestion(expandedHomeMentality)} style={{ fontSize: 11 }}>✕ Clear</button>
                        </div>
                        {(expandedHomeMentality === 'meditation' || expandedHomeMentality === 'coldWater') && WearableSuggestions({ q: expandedHomeMentality, colour: '#22B14C' })}
                        {expandedHomeMentality === 'meditation' && (
                          CategorizedSessionLogger({ field: 'meditation', categories: MEDITATION_CATEGORIES })
                        )}
                        {expandedHomeMentality === 'visualisation' && (
                          CategorizedSessionLogger({ field: 'visualisation', categories: VISUALISATION_CATEGORIES })
                        )}
                        {expandedHomeMentality === 'chess' && (
                          <>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysMentalityLog.chess?.count || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>game{(todaysMentalityLog.chess?.count || 0) === 1 ? '' : 's'} today</span></div>
                            <button type="button" className="btn btn-sm" onClick={() => setChessOpen(true)} style={{ width: '100%', justifyContent: 'center', marginBottom: 10, borderColor: '#22B14C', color: '#22B14C' }}>♟ Play a game here</button>
                            {AmountPicker({ draftKey: 'HomeMentality:chess', presets: [1, 2, 3, 4, 5], unit: '', step: 1, colour: '#22B14C', onAdd: n => saveMentalityField('chess', cur => ({ count: (cur.count || 0) + n })) })}
                          </>
                        )}
                        {expandedHomeMentality === 'reading' && (
                          <>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysMentalityLog.reading?.count || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>chapter{(todaysMentalityLog.reading?.count || 0) === 1 ? '' : 's'} today</span></div>
                            {AmountPicker({ draftKey: 'HomeMentality:reading', presets: [1, 2, 3, 4, 5], unit: '', suffix: 'chapters', step: 1, colour: '#22B14C', onAdd: n => saveMentalityField('reading', cur => ({ count: (cur.count || 0) + n })) })}
                          </>
                        )}
                        {expandedHomeMentality === 'gaming' && (
                          <>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysMentalityLog.gaming?.count || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>session{(todaysMentalityLog.gaming?.count || 0) === 1 ? '' : 's'} today</span></div>
                            {AmountPicker({ draftKey: 'HomeMentality:gaming', presets: [1, 2, 3, 4, 5], unit: '', step: 1, colour: '#22B14C', onAdd: n => saveMentalityField('gaming', cur => ({ count: (cur.count || 0) + n })) })}
                          </>
                        )}
                        {expandedHomeMentality === 'eyeTracking' && (
                          <>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysMentalityLog.eyeTracking?.count || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>drill{(todaysMentalityLog.eyeTracking?.count || 0) === 1 ? '' : 's'} today</span></div>
                            {AmountPicker({ draftKey: 'HomeMentality:eyeTracking', presets: [1, 2, 3, 4, 5], unit: '', step: 1, colour: '#22B14C', onAdd: n => saveMentalityField('eyeTracking', cur => ({ count: (cur.count || 0) + n })) })}
                            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                              <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Drill videos</p>
                              <a href="https://youtu.be/bbk_ufmkYdE?si=yGVw8UoERqRE547i" target="_blank" rel="noreferrer"
                                style={{ display: 'block', fontSize: 12, color: '#378ADD', marginBottom: 4 }}>▶ Eye tracking drill 1</a>
                              <a href="https://youtu.be/E7HOlJ_OhEo?si=_pVUpaZfYWS2zKFE" target="_blank" rel="noreferrer"
                                style={{ display: 'block', fontSize: 12, color: '#378ADD', marginBottom: 4 }}>▶ Eye tracking drill 2</a>
                              <a href="https://youtu.be/RhdUV4F_ybM?si=xPpDj5Wlu6bNOkVY" target="_blank" rel="noreferrer"
                                style={{ display: 'block', fontSize: 12, color: '#378ADD', marginBottom: 6 }}>▶ Eye tracking drill 3</a>
                              <p style={{ fontSize: 11, color: 'var(--text-tertiary)', fontStyle: 'italic' }}>Best performed on a TV</p>
                            </div>
                          </>
                        )}
                        {expandedHomeMentality === 'coldWater' && (
                          <>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysMentalityLog.coldWater?.count || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>today</span></div>
                            {AmountPicker({ draftKey: 'HomeMentality:coldWater', presets: [1, 2, 3, 4, 5], unit: '', step: 1, colour: '#22B14C', onAdd: n => saveMentalityField('coldWater', cur => ({ ...cur, count: (cur.count || 0) + n })) })}
                          </>
                        )}
                        {expandedHomeMentality === 'activeRecovery' && (
                          MultiSessionTypeLogger({ field: 'activeRecovery', options: ACTIVE_RECOVERY_OPTIONS })
                        )}
                        {expandedHomeMentality === 'gratitude' && (
                          <>
                            <SelfGratitudeCues cues={Array.isArray(gratitudeCues) ? gratitudeCues : []} setCues={setGratitudeCues} focus={gratitudeFocus} setFocus={setGratitudeFocus} />
                            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>{todaysMentalityLog.gratitude?.count || 0} entr{(todaysMentalityLog.gratitude?.count || 0) === 1 ? 'y' : 'ies'} logged today</div>
                            <textarea value={gratitudeDraft} onChange={e => setGratitudeDraft(e.target.value)}
                              placeholder={GRATITUDE_FOCUS[gratitudeFocus] || 'Write down three good things…'}
                              rows={4} style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 14, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)', resize: 'vertical', marginBottom: 8 }} />
                            <button type="button" className="btn btn-sm" style={{ width: '100%', justifyContent: 'center' }}
                              onClick={() => { saveMentalityField('gratitude', cur => ({ count: (cur.count || 0) + 1, notes: gratitudeDraft })); setGratitudeDraft('') }}>
                              Save gratitude entry
                            </button>
                          </>
                        )}
                        {expandedHomeMentality === 'coachability' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {COACHABILITY_PROMPTS.map(p => {
                              const current = todaysMentalityLog.coachability?.[p.key]
                              return (
                                <div key={p.key} style={{ padding: '8px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)' }}>
                                  <p style={{ fontSize: 13, marginBottom: 6 }}>{p.label}</p>
                                  <div style={{ display: 'flex', gap: 4 }}>
                                    <button type="button" onClick={() => saveMentalityField('coachability', cur => ({ ...cur, [p.key]: true }))}
                                      className="btn btn-sm" style={{ padding: '3px 10px', background: current === true ? '#1D9E7520' : undefined, borderColor: current === true ? '#1D9E75' : undefined, color: current === true ? '#1D9E75' : undefined }}>{p.positiveLabel || 'Yes'}</button>
                                    <button type="button" onClick={() => saveMentalityField('coachability', cur => ({ ...cur, [p.key]: false }))}
                                      className="btn btn-sm" style={{ padding: '3px 10px', background: current === false ? '#E24B4A20' : undefined, borderColor: current === false ? '#E24B4A' : undefined, color: current === false ? '#E24B4A' : undefined }}>{p.negativeLabel || 'No'}</button>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                        {savingMentalityLog && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 8 }}>Saving…</p>}
                        {/* no photo / video upload on personal questions (existing uploads are kept) */}
                        {!['coldWater', 'gratitude', 'coachability'].includes(expandedHomeMentality) && <QuestionMediaUpload sectionKey="mentality" questionLabel={MENTALITY_QUESTIONS.find(q => q.key === expandedHomeMentality)?.label || expandedHomeMentality}  />}
                      </div>
                    )}
                    </div>
                    </div>
                    </div>
                    {/* end Physical/Technique/Tactical/Mentality reordered grid */}

                    {showAlterEgoModal && (() => {
                      const MORE_OF_OPTIONS = ['Fearlessness', 'Patience', 'Aggression', 'Composure', 'Confidence', 'Focus']
                      const LESS_OF_OPTIONS = ['Self-doubt', 'Hesitation', 'Overthinking', 'Anger', 'Anxiety']
                      const RITUAL_OPTIONS = ['Mantra', 'Breathing ritual', 'Walkout music', 'Visualization']
                      const wb = alterEgoWorkbook
                      const toggleInList = (field, val) => {
                        const cur = wb[field] || []
                        saveAlterEgoWorkbook({ [field]: cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val] })
                      }
                      return (
                        <div className="ae-book" style={{ position: 'fixed', inset: 0, background: 'var(--bg)', zIndex: 200, display: 'flex', flexDirection: 'column' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 16, borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
                            <button onClick={() => setShowAlterEgoModal(false)} className="btn btn-sm">← Close</button>
                            <h2 className="ae-title" style={{ fontSize: 16, fontWeight: 600, flex: 1 }}>🎭 The Alter Ego Workbook</h2>
                            {/* the workbook can be this month's Mentality focus too */}
                            {!myFocus.mentality ? (
                              <button type="button" className="kc-setfocus" style={{ '--c': '#22B14C', display: 'block', marginTop: 0 }}
                                onClick={() => { const mn = new Date().toLocaleDateString('en-GB', { month: 'long' }); askKc({ title: `🎯 ${mn} focus`, body: <>Make the <b>Alter Ego workbook</b> your {mn} Mentality focus? It's locked in until the end of the month.</>, ok: 'Lock it in', onOk: () => setMyFocus('mentality', 'Alter Ego') }) }}>
                                🎯 Set as my focus
                              </button>
                            ) : sameQ(myFocus.mentality, 'Alter Ego') ? <span style={{ fontSize: 11, fontWeight: 700, color: '#1D9E75' }}>🎯 FOCUS</span> : null}
                          </div>
                          <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}
                            onTouchStart={e => { aeSwipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
                            onTouchEnd={e => { const c = aeSwipe.current; aeSwipe.current = null; if (!c) return; const dx = e.changedTouches[0].clientX - c.x, dy = e.changedTouches[0].clientY - c.y; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) setAePage(p => Math.max(0, Math.min(7, p + (dx < 0 ? 1 : -1)))) }}>
                            {aePage === 0 && PdpNotes({ links: pdpInfo('mentality', 'alterEgo').links })}
                            {aePage === 0 && <div style={{ marginBottom: 14 }}><QuestionMediaUpload sectionKey="mentality" questionLabel="Alter Ego" /></div>}

                            {/* One part per page (Part 4 split into its 4 steps) -- Next / Back below, swipe too */}
                            {aePage === 0 && (
                            <div className="card" style={{ marginBottom: 14 }}>
                              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Part 1: Understanding the Alter Ego</h3>
                              <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                                An alter ego is a performance identity — a persona you step into when it's time to fight.
                                It helps you channel confidence, aggression, and focus while protecting your everyday self.
                              </p>
                            </div>
                            )}
                            {aePage === 1 && (
                            <div className="card" style={{ marginBottom: 14 }}>
                              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Part 2: Why Use an Alter Ego?</h3>
                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Mental Benefits:</p>
                              <ul style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text-secondary)', paddingLeft: 20, marginBottom: 10 }}>
                                <li>Builds confidence and fearlessness</li>
                                <li>Shields your personal self from stress</li>
                                <li>Keeps focus sharp</li>
                              </ul>
                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Physical Benefits:</p>
                              <ul style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text-secondary)', paddingLeft: 20 }}>
                                <li>Unlocks aggression in a controlled way</li>
                                <li>Brings consistency to fight performances</li>
                                <li>Fuels resilience</li>
                              </ul>
                            </div>
                            )}
                            {aePage === 2 && (
                            <div className="card" style={{ marginBottom: 14 }}>
                              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Part 3: Famous Examples of Alter Egos</h3>
                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Boxing Alter Egos:</p>
                              <ul style={{ fontSize: 12, lineHeight: 1.7, color: 'var(--text-secondary)', paddingLeft: 20, marginBottom: 10 }}>
                                <li><b>Muhammad Ali</b> – "The Greatest": Charismatic, poetic, unbeatable persona.</li>
                                <li><b>Mike Tyson</b> – "Iron Mike": Ferocious, intimidating, destructive force.</li>
                                <li><b>Prince Naseem Hamed</b>: Flamboyant, flashy, mind-game master.</li>
                                <li><b>Deontay Wilder</b> – "The Bronze Bomber": Warrior spirit for knockout power.</li>
                                <li><b>Floyd Mayweather Jr.</b> – "Pretty Boy / Money": Slick "Pretty Boy" to cold, businesslike "Money."</li>
                                <li><b>Gervonta Davis</b> – "Tank": Explosive power and fearless mindset.</li>
                                <li><b>Terence Crawford</b> – "Bud / Switch-Hitter": Calm outside, ruthless technician inside.</li>
                              </ul>
                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Other Sports Alter Egos:</p>
                              <ul style={{ fontSize: 12, lineHeight: 1.7, color: 'var(--text-secondary)', paddingLeft: 20 }}>
                                <li><b>Kobe Bryant</b> – "Black Mamba" (Basketball): Killer instinct and Mamba Mentality.</li>
                                <li><b>Michael Jordan</b> – "Black Jesus / His Airness" (Basketball): Mythical, untouchable presence.</li>
                                <li><b>Serena Williams</b> – "Arena" (Tennis): Warrior mindset for mental and physical dominance.</li>
                              </ul>
                            </div>
                            )}
                            {aePage === 3 && (
                            <div className="card" style={{ marginBottom: 14 }}>
                              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Part 4: Creating Your Own Alter Ego</h3>

                              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Step 1: Define Your Core Traits</p>
                              <p style={{ fontSize: 12, marginBottom: 6 }}>👉 What do I need MORE of in the ring?</p>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {MORE_OF_OPTIONS.map(o => (
                                  <button key={o} className="btn btn-sm" onClick={() => toggleInList('moreOf', o)}
                                    style={{ background: (wb.moreOf || []).includes(o) ? SECTION_ACCENT_COLOURS.mentality + '20' : undefined, borderColor: (wb.moreOf || []).includes(o) ? SECTION_ACCENT_COLOURS.mentality : undefined }}>{o}</button>
                                ))}
                              </div>
                              <SavableField defaultValue={wb.moreOfOther} placeholder="Other…" onSave={val => saveAlterEgoWorkbook({ moreOfOther: val })} style={{ marginBottom: 12 }} />

                              <p style={{ fontSize: 12, marginBottom: 6 }}>👉 What do I need LESS of in the ring?</p>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {LESS_OF_OPTIONS.map(o => (
                                  <button key={o} className="btn btn-sm" onClick={() => toggleInList('lessOf', o)}
                                    style={{ background: (wb.lessOf || []).includes(o) ? SECTION_ACCENT_COLOURS.mentality + '20' : undefined, borderColor: (wb.lessOf || []).includes(o) ? SECTION_ACCENT_COLOURS.mentality : undefined }}>{o}</button>
                                ))}
                              </div>
                              <SavableField defaultValue={wb.lessOfOther} placeholder="Other…" onSave={val => saveAlterEgoWorkbook({ lessOfOther: val })} style={{ marginBottom: 12 }} />

                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>My Top 3 Traits for My Alter Ego:</p>
                              {[0,1,2].map(i => (
                                <SavableField key={i} defaultValue={wb.topTraits?.[i]} placeholder={`Trait ${i+1}`}
                                  onSave={val => { const arr = [...(wb.topTraits || [])]; arr[i] = val; saveAlterEgoWorkbook({ topTraits: arr }) }}
                                  style={{ marginBottom: 6 }} />
                              ))}
                            </div>
                            )}
                            {aePage === 4 && (
                            <div className="card" style={{ marginBottom: 14 }}>
                              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Part 4: Creating Your Own Alter Ego</h3>

                              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Step 2: Build the Identity</p>
                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Possible Alter Ego Names:</p>
                              <SavableField defaultValue={wb.nameOption1} placeholder="Option 1" onSave={val => saveAlterEgoWorkbook({ nameOption1: val })} style={{ marginBottom: 6 }} />
                              <SavableField defaultValue={wb.nameOption2} placeholder="Option 2" onSave={val => saveAlterEgoWorkbook({ nameOption2: val })} style={{ marginBottom: 12 }} />

                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Look / Visuals:</p>
                              <SavableField defaultValue={wb.colours} placeholder="Colors" onSave={val => saveAlterEgoWorkbook({ colours: val })} style={{ marginBottom: 6 }} />
                              <SavableField defaultValue={wb.fightAttire} placeholder="Fight attire" onSave={val => saveAlterEgoWorkbook({ fightAttire: val })} style={{ marginBottom: 6 }} />
                              <SavableField defaultValue={wb.symbols} placeholder="Symbols/Logos" onSave={val => saveAlterEgoWorkbook({ symbols: val })} style={{ marginBottom: 12 }} />

                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Voice & Behavior:</p>
                              <SavableField defaultValue={wb.voiceStyle} placeholder="How does my alter ego talk?" onSave={val => saveAlterEgoWorkbook({ voiceStyle: val })} style={{ marginBottom: 6 }} />
                              <SavableField defaultValue={wb.bodyLanguage} placeholder="How does my alter ego stare/walk/stand?" onSave={val => saveAlterEgoWorkbook({ bodyLanguage: val })} style={{ marginBottom: 12 }} />
                            </div>
                            )}
                            {aePage === 5 && (
                            <div className="card" style={{ marginBottom: 14 }}>
                              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Part 4: Creating Your Own Alter Ego</h3>

                              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Step 3: Practice the Switch</p>
                              <p style={{ fontSize: 12, marginBottom: 6 }}>Choose Your Activation Ritual (check one or more):</p>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
                                {RITUAL_OPTIONS.map(o => (
                                  <label key={o} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                                    <input type="checkbox" checked={(wb.rituals || []).includes(o)} onChange={() => toggleInList('rituals', o)} style={{ width: 16, height: 16 }} />
                                    {o}
                                  </label>
                                ))}
                              </div>
                              <SavableField defaultValue={wb.ritualOther} placeholder="Other…" onSave={val => saveAlterEgoWorkbook({ ritualOther: val })} style={{ marginBottom: 8 }} />
                              <SavableField defaultValue={wb.myRitual} placeholder="My Ritual Will Be…" onSave={val => saveAlterEgoWorkbook({ myRitual: val })} style={{ marginBottom: 12 }} />
                            </div>
                            )}
                            {aePage === 6 && (
                            <div className="card" style={{ marginBottom: 14 }}>
                              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Part 4: Creating Your Own Alter Ego</h3>

                              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Step 4: Balance the Persona</p>
                              <p style={{ fontSize: 12, marginBottom: 6 }}>"In the ring I am ____, outside I am ____."</p>
                              <SavableField defaultValue={wb.ringSelf} placeholder="In the ring I am…" onSave={val => saveAlterEgoWorkbook({ ringSelf: val })} style={{ marginBottom: 6 }} />
                              <SavableField defaultValue={wb.outsideSelf} placeholder="Outside I am…" onSave={val => saveAlterEgoWorkbook({ outsideSelf: val })} />
                            </div>
                            )}
                            {aePage === 7 && (
                            <div className="card">
                              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Part 5: Reflection & Growth</h3>

                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Did my alter ego show up?</p>
                              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                                <button className="btn btn-sm" onClick={() => setNewReflectionText(p => ({ ...p, didItShowUp: true }))}
                                  style={{ background: newReflectionText.didItShowUp === true ? '#1D9E7520' : undefined, borderColor: newReflectionText.didItShowUp === true ? '#1D9E75' : undefined }}>Yes</button>
                                <button className="btn btn-sm" onClick={() => setNewReflectionText(p => ({ ...p, didItShowUp: false }))}
                                  style={{ background: newReflectionText.didItShowUp === false ? '#E24B4A20' : undefined, borderColor: newReflectionText.didItShowUp === false ? '#E24B4A' : undefined }}>No</button>
                              </div>
                              <input value={newReflectionText.helped} onChange={e => setNewReflectionText(p => ({ ...p, helped: e.target.value }))}
                                placeholder="What did it help me with?" style={{ marginBottom: 6 }} />
                              <input value={newReflectionText.fellShort} onChange={e => setNewReflectionText(p => ({ ...p, fellShort: e.target.value }))}
                                placeholder="Where did it fall short?" style={{ marginBottom: 6 }} />
                              <input value={newReflectionText.adjust} onChange={e => setNewReflectionText(p => ({ ...p, adjust: e.target.value }))}
                                placeholder="What will I adjust next time?" style={{ marginBottom: 10 }} />
                              <button className="btn btn-primary btn-sm" disabled={savingAlterEgo || newReflectionText.didItShowUp == null} onClick={addAlterEgoReflection}>
                                {savingAlterEgo ? 'Saving…' : 'Save reflection'}
                              </button>

                              {wb.reflections?.length > 0 && (
                                <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                                  <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Past reflections</p>
                                  {wb.reflections.map((r, i) => (
                                    <div key={i} style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                                      <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4 }}>
                                        {new Date(r.date).toLocaleDateString('en-GB')} — Showed up: <b style={{ color: r.didItShowUp ? '#1D9E75' : '#E24B4A' }}>{r.didItShowUp ? 'Yes' : 'No'}</b>
                                      </div>
                                      {r.helped && <p style={{ fontSize: 12, margin: '2px 0' }}><b>Helped:</b> {r.helped}</p>}
                                      {r.fellShort && <p style={{ fontSize: 12, margin: '2px 0' }}><b>Fell short:</b> {r.fellShort}</p>}
                                      {r.adjust && <p style={{ fontSize: 12, margin: '2px 0' }}><b>Adjust:</b> {r.adjust}</p>}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                            )}
                            <div className="ae-nav">
                              <button type="button" className="btn" disabled={aePage === 0} onClick={() => setAePage(p => Math.max(0, p - 1))}>← Back</button>
                              <span className="ae-dots">{Array.from({ length: 8 }, (_, i) => <i key={i} className={i === aePage ? 'on' : ''} onClick={() => setAePage(i)} />)}</span>
                              {aePage < 7 ? <button type="button" className="btn btn-primary" onClick={() => setAePage(p => p + 1)}>Next →</button>
                                : <button type="button" className="btn btn-primary" onClick={() => { setShowAlterEgoModal(false); setAePage(0) }}>Done</button>}
                            </div>

                          </div>
                        </div>
                      )
                    })()}

                    <div ref={wellbeingSectionRef} className="neon-foundation-wrap" style={{ display: 'flex', flexDirection: 'column-reverse' }}>{/* Foundation opens UPWARDS: questions render above the header */}
                    <button type="button" className={`neon-pillar neon-bottom${showWellbeingSection ? ' is-open' : ''}`} onClick={() => { if (pillarGuard('wellbeing')) return; setShowWellbeingSection(v => { if (!v) setTimeout(() => wellbeingSectionRef.current?.firstElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 380); if (v) setExpandedHomeWb(null); return !v }) }} style={{
                      width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 12,
                      textAlign: 'center', padding: '18px 14px', marginBottom: 10, cursor: 'pointer', fontFamily: 'var(--font-sans)', position: 'relative',
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%' }}>
                        <span style={{ fontFamily: 'Anton, sans-serif', fontSize: showWellbeingSection ? 28 : 17, letterSpacing: 0.5, lineHeight: 1, color: '#1D9E75' }}><img src="/logos/neon/foundation.png" alt="" className="neon-pillar-icon" />{showWellbeingSection && HeaderViewPill({ view: { sectionKey: 'wellbeing', label: 'Foundation', colour: '#C93BFF' } })}<span className="neon-title-text">FOUNDATION</span>{SectionPoints({ sec: 'wellbeing' })}</span>
                      </div>
                      {showWellbeingSection && <SectionQuote section="foundation" colour="#C93BFF" />}
                      <SectionProgressBars sectionKey="wellbeing" ropes="bottom" />
                    </button>

                    <div style={{
                      overflow: 'hidden', transition: 'max-height 0.35s ease, opacity 0.25s ease',
                      maxHeight: showWellbeingSection ? 6000 : 0, opacity: showWellbeingSection ? 1 : 0,
                    }}>
                    {FocusPicker({ sec: 'wellbeing', colour: '#C93BFF', options: WELLBEING_QUESTIONS.map(q => q.label) })}
                    {AddedQuestions({ sec: 'wellbeing' })}
                    {!expandedHomeWb && <SwipeHint />}
                    <div className={expandedHomeWb ? undefined : 'q-swipe'} style={{ display: 'grid', gridTemplateColumns: expandedHomeWb ? '1fr' : 'repeat(2, 1fr)', gap: 8, marginBottom: expandedHomeWb ? 10 : 8 }}>
                      {WELLBEING_QUESTIONS.filter(q => !qHidden(qcfg, 'wellbeing', q.label)).sort(qSort(qcfg, 'wellbeing', q => q.label)).sort(focusFirst('wellbeing', q => q.label)).filter(q => !expandedHomeWb || expandedHomeWb === q.key).map(q => {
                        const complete = isWellbeingQComplete(q.key, todaysWellbeing)
                        const active = expandedHomeWb === q.key
                        return (
                          <button className={`neon-q neon-q-foundation${active ? ' is-active' : ''}${complete ? ' is-done' : ''}${fq('wellbeing', q.label)}`} key={q.key} type="button" onClick={() => setExpandedHomeWb(active ? null : q.key)} style={{
                            display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, padding: active ? '20px 14px' : '18px 14px',
                            borderRadius: 'var(--radius)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                            border: `2px solid ${active ? SECTION_ACCENT_COLOURS.wellbeing : complete ? '#0E9F6E' : 'var(--border)'}`,
                            background: complete ? '#0E9F6E12' : 'var(--bg-secondary)',
                          }}>
                            <QuestionProgressBarsVertical sectionKey="wellbeing" questionLabel={q.label} />{(q.key === 'meditation' || q.key === 'coldWater' || q.key === 'sleep') && (wearableSuggestionsFor(q.key).length > 0 || (q.key === 'sleep' && todaysWellbeing.sleep?.unconfirmed)) && <em className="neon-wear-chip" aria-label="Wearable suggestion available">⌚</em>}
                            <span style={{ flex: 1, fontSize: active ? 13 : 11, fontWeight: active ? 700 : 600, color: 'var(--text)', textAlign: 'center', lineHeight: 1.2 }}>{qName(qcfg, MENTALITY_KEYSET.has(q.key) ? 'mentality' : 'wellbeing', q.label)}</span>
                            <span style={{ fontSize: active ? 26 : 20, flexShrink: 0 }}><AppEmoji e={q.icon} /></span>
                          </button>
                        )
                      })}
                    </div>

                    {expandedHomeWb && (
                      <div className="card neon-qpanel neon-q-foundation" style={{ marginBottom: 8 }}>
                        {expandedHomeWb && (
                          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                            {HistoryViewButton({ view: { sectionKey: 'wellbeing', q: expandedHomeWb, label: WELLBEING_QUESTIONS.find(q => q.key === expandedHomeWb)?.label || expandedHomeWb, colour: '#C93BFF' }, style: { marginRight: 'auto' } })}
                            <button type="button" className="btn btn-sm" onClick={() => clearWellbeingQuestion(expandedHomeWb)} style={{ fontSize: 11 }}>✕ Clear</button>
                          </div>
                        )}
                        {expandedHomeWb === 'sleep' && WearableSuggestions({ q: 'sleep', colour: '#C93BFF' })}
                        {expandedHomeWb === 'sleep' && (
                          <>
                            <div className="field"><label>Hours slept</label>
                              <SavableField key={todaysWellbeing.sleep ? 'loaded' : 'empty'} type="number" defaultValue={todaysWellbeing.sleep?.hours ?? lastWellbeing.sleep?.hours} placeholder="e.g. 8"
                                onSave={val => saveWellbeingField('sleep', cur => ({ ...cur, hours: val, unconfirmed: false }))} />
                            </div>
                            <div className="field" style={{ marginBottom: 0 }}><label>Whoop sleep performance (target 70%+)</label>
                              <SavableField key={todaysWellbeing.sleep ? 'loaded' : 'empty'} type="number" defaultValue={todaysWellbeing.sleep?.efficiency ?? lastWellbeing.sleep?.efficiency} placeholder="e.g. 75"
                                onSave={val => saveWellbeingField('sleep', cur => ({ ...cur, efficiency: val, unconfirmed: false }))} />
                            </div>
                            {todaysWellbeing.sleep?.unconfirmed ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, padding: '8px 10px', borderRadius: 6, background: '#C93BFF14', border: '1px dashed #C93BFF' }}>
                                <span style={{ flex: 1, fontSize: 12 }}>⌚ From {providerLabel(todaysWellbeing.sleep.source)} — tap Confirm if that's right (counts once confirmed)</span>
                                <button type="button" className="btn btn-sm neon-save" onClick={() => saveWellbeingField('sleep', cur => ({ ...cur, unconfirmed: false }), '✓ Sleep confirmed')}>✓ Confirm</button>
                              </div>
                            ) : todaysWellbeing.sleep?.source && (
                              <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 6 }}>⌚ Filled automatically from {providerLabel(todaysWellbeing.sleep.source)} — you can still change it.</p>
                            )}
                            {(todaysWellbeing.sleep?.performance != null || todaysWellbeing.sleep?.consistency != null || todaysWellbeing.sleep?.needHours || todaysWellbeing.sleep?.napHours) && (
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0 2px' }}>
                                {todaysWellbeing.sleep.needHours ? <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 10, background: '#C93BFF1f', color: '#F2F2F2' }}>🎯 Need <b>{todaysWellbeing.sleep.needHours}h</b>{todaysWellbeing.sleep.hours ? (Number(todaysWellbeing.sleep.hours) + (todaysWellbeing.sleep.napHours || 0) >= todaysWellbeing.sleep.needHours ? ' ✓' : ` · ${(todaysWellbeing.sleep.needHours - Number(todaysWellbeing.sleep.hours) - (todaysWellbeing.sleep.napHours || 0)).toFixed(1)}h short`) : ''}</span> : null}
                                {todaysWellbeing.sleep.napHours ? <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 10, background: '#C93BFF1f', color: '#F2F2F2' }}>😴 + <b>{todaysWellbeing.sleep.napHours}h</b> nap</span> : null}
                                {[['Performance', todaysWellbeing.sleep.performance], ['Consistency', todaysWellbeing.sleep.consistency], ['Efficiency', todaysWellbeing.sleep.sleepEfficiency]].filter(([, v]) => v != null).map(([l, v]) => (
                                  <span key={l} style={{ fontSize: 11, padding: '3px 8px', borderRadius: 10, background: '#C93BFF1f', color: v >= 85 ? '#1D9E75' : v >= 70 ? '#EF9F27' : '#E24B4A' }}>{l} <b>{v}%</b></span>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                        {expandedHomeWb === 'nutrition' && (
                          <>
                            <p style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>🍽️ Foods</p>
                            <div className="field">
                              <label>Which target did you follow today?</label>
                              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                {NUTRITION_MACRO_PRESETS.filter(p => !p.old || todaysWellbeing.nutrition?.targetPreset === p.key).map(preset => {
                                  const active = todaysWellbeing.nutrition?.targetPreset === preset.key
                                  const suggested = !todaysWellbeing.nutrition?.targetPreset && lastWellbeing.nutrition?.targetPreset === preset.key
                                  return (
                                    <button key={preset.key} type="button"
                                      onClick={() => saveWellbeingField('nutrition', cur => ({ ...cur, targetPreset: preset.key }))}
                                      style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: 8,
                                        borderRadius: 'var(--radius)', cursor: 'pointer',
                                        border: `1px solid ${active ? '#0E9F6E' : suggested ? '#0E9F6E90' : 'var(--border-strong)'}`,
                                        borderStyle: suggested && !active ? 'dashed' : 'solid',
                                        background: active ? '#0E9F6E18' : 'var(--bg-secondary)',
                                      }}>
                                      <MacroPie carbs={preset.carbs} fat={preset.fat} protein={preset.protein} size={64} />
                                      <span style={{ fontSize: 11, fontWeight: 600 }}>{active ? '✓ ' : ''}{preset.label}</span>
                                      <span style={{ fontSize: 9, color: 'var(--text-tertiary)' }}>{preset.tag || `${preset.carbs}/${preset.fat}/${preset.protein}`}</span>
                                      {suggested && !active && <span style={{ fontSize: 8, color: '#0E9F6E' }}>Same as last time</span>}
                                    </button>
                                  )
                                })}
                              </div>
                              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
                                {[['Carbs', '#EF9F27'], ['Fat', '#E24B4A'], ['Protein', '#378ADD']].map(([l, c]) => <span key={l} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 12, height: 12, borderRadius: 6, background: c }} />{l}</span>)}
                              </div>
                              {/* 📄 the plans (plate guide + example menus) and the 🔎 GI index -- both start hidden */}
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                                {NUTRITION_MACRO_PRESETS.filter(p => p.sheets).map(p => (
                                  <button key={p.key} type="button" className="btn btn-sm" aria-pressed={pickDraft['nutri:plan'] === p.key}
                                    style={{ borderColor: pickDraft['nutri:plan'] === p.key ? '#C93BFF' : undefined }}
                                    onClick={() => setPickDraft(d => ({ ...d, 'nutri:plan': d['nutri:plan'] === p.key ? null : p.key, 'nutri:gi': false }))}>📄 {p.label}</button>
                                ))}
                                <button type="button" className="btn btn-sm" aria-pressed={!!pickDraft['nutri:gi']} style={{ borderColor: pickDraft['nutri:gi'] ? '#C93BFF' : undefined }}
                                  onClick={() => setPickDraft(d => ({ ...d, 'nutri:gi': !d['nutri:gi'], 'nutri:plan': null }))}>🔎 GI index {pickDraft['nutri:gi'] ? '▲' : '▼'}</button>
                              </div>
                              {pickDraft['nutri:plan'] && (() => {
                                const p = NUTRITION_MACRO_PRESETS.find(x => x.key === pickDraft['nutri:plan'])
                                return (
                                  <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {p.sheets.map(src => <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt={`${p.label} plan`} loading="lazy" style={{ width: '100%', borderRadius: 8, display: 'block', background: '#fff' }} /></a>)}
                                    <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>Tap a page to open it full size.</span>
                                  </div>
                                )
                              })()}
                              {pickDraft['nutri:gi'] && GiIndexList()}
                            </div>
                            <div className="field" style={{ marginBottom: 0 }}><label>Quality</label>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {NUTRITION_QUALITY_OPTIONS.map(v => {
                                  const active = todaysWellbeing.nutrition?.quality === v
                                  const suggested = !todaysWellbeing.nutrition?.quality && lastWellbeing.nutrition?.quality === v
                                  return (
                                    <button key={v} type="button" onClick={() => saveWellbeingField('nutrition', cur => ({ ...cur, quality: v }))}
                                      className="btn btn-sm" style={{
                                        background: active ? '#0E9F6E20' : undefined,
                                        borderColor: active ? '#0E9F6E' : suggested ? '#0E9F6E90' : undefined,
                                        borderStyle: suggested && !active ? 'dashed' : undefined,
                                      }}>{v}{suggested && !active ? ' (last time)' : ''}</button>
                                  )
                                })}
                              </div>
                            </div>
                            <div className="field" style={{ marginBottom: 0, marginTop: 12 }}><label>Notes</label>
                              <SavableField key={todaysWellbeing.nutrition ? 'loaded' : 'empty'} rows={2} defaultValue={todaysWellbeing.nutrition?.notes ?? lastWellbeing.nutrition?.notes}
                                onSave={val => saveWellbeingField('nutrition', cur => ({ ...cur, notes: val }))}
                                placeholder="Anything else about today's food…" style={{ width: '100%' }} />
                            </div>

                            <hr style={{ margin: '16px 0', border: 'none', borderTop: '1px solid var(--border)' }} />

                            <p style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>☕ Coffee</p>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysWellbeing.nutrition?.coffee || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>cup{(todaysWellbeing.nutrition?.coffee || 0) === 1 ? '' : 's'} today</span></div>
                            <div className="field" style={{ marginBottom: 0 }}>
                              <label>Add throughout the day</label>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                <button type="button" className="btn btn-sm" onClick={() => saveWellbeingField('nutrition', cur => ({ ...cur, coffee: (cur.coffee || 0) + 1 }))}>+1 cup</button>
                                {/* − takes one off; hold it to reset today's total */}
                                <button type="button" className="btn btn-sm" title="Tap: one less · hold: reset to 0" disabled={!(todaysWellbeing.nutrition?.coffee > 0)} style={{ minWidth: 44, justifyContent: 'center', fontSize: 18, fontWeight: 800 }}
                                  onPointerDown={e => { const b = e.currentTarget; b.__held = false; clearTimeout(b.__t); b.__t = setTimeout(() => { b.__held = true; saveWellbeingField('nutrition', cur => ({ ...cur, coffee: 0 })); try { navigator.vibrate?.(60) } catch { /* */ } }, 650) }}
                                  onPointerUp={e => clearTimeout(e.currentTarget.__t)} onPointerLeave={e => clearTimeout(e.currentTarget.__t)} onContextMenu={e => e.preventDefault()}
                                  onClick={e => { if (e.currentTarget.__held) { e.currentTarget.__held = false; return } saveWellbeingField('nutrition', cur => ({ ...cur, coffee: Math.max(0, (cur.coffee || 0) - 1) })) }}>−</button>
                              </div>
                            </div>
                          </>
                        )}
                        {expandedHomeWb === 'hydration' && (
                          <>
                            {TotalStepper({ id: 'hydration', value: todaysWellbeing.hydration?.total || 0, unit: 'L', step: 0.25, max: 15, decimals: 2, onSet: v => saveWellbeingField('hydration', () => ({ total: +v.toFixed(2) })) })}
                            {todaysWellbeing.hydration?.total > 0 && (
                              <button type="button" className="btn btn-sm" onClick={() => saveWellbeingField('hydration', () => ({ total: 0 }))}>Reset today's total</button>
                            )}
                          </>
                        )}
                        {expandedHomeWb === 'outdoors' && (
                          <>

                            {/* Step count from a connected wearable, when it provides one (Whoop doesn't; Fitbit / Garmin / phone health apps do) */}
                            {(() => {
                              const todaysDate = new Date().toISOString().split('T')[0]
                              const withSteps = wearableDaily.filter(d => d.steps != null).sort((a, b) => b.day.localeCompare(a.day))
                              const today = withSteps.find(d => d.day === todaysDate)
                              const latest = today || withSteps[0]
                              if (!latest) return null
                              const weekAvg = (() => { const w = withSteps.slice(0, 7); return w.length ? Math.round(w.reduce((n, d) => n + d.steps, 0) / w.length) : null })()
                              return (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--radius)', background: 'var(--bg-secondary)', marginBottom: 10 }}>
                                  <span style={{ fontSize: 20 }}>👣</span>
                                  <div>
                                    <div style={{ fontSize: 15, fontWeight: 700 }}>{latest.steps.toLocaleString()} steps <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-secondary)' }}>{today ? 'today' : `on ${new Date(latest.day + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short' })}`}</span></div>
                                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>from {providerLabel(latest.provider)}{weekAvg ? ` · 7-day avg ${weekAvg.toLocaleString()}` : ''}</div>
                                  </div>
                                </div>
                              )
                            })()}
                            {TotalStepper({ id: 'outdoors', value: todaysWellbeing.outdoors?.totalMinutes || 0, unit: 'mins', step: 10, max: 1440, onSet: v => saveWellbeingField('outdoors', cur => ({ ...cur, totalMinutes: Math.round(v) })) })}
                            {todaysWellbeing.outdoors?.totalMinutes > 0 && (
                              <button type="button" className="btn btn-sm" onClick={() => saveWellbeingField('outdoors', () => ({ totalMinutes: 0 }))}>Reset today's total</button>
                            )}
                          </>
                        )}
                        {expandedHomeWb === 'talk' && (
                          <>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysWellbeing.talk?.count || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>conversation{(todaysWellbeing.talk?.count || 0) === 1 ? '' : 's'} today</span></div>
                            {AmountPicker({ draftKey: 'HomeWb:talk', presets: TALK_ADD_OPTIONS, unit: '', step: 1, colour: '#C93BFF', onAdd: n => saveWellbeingField('talk', cur => ({ count: (cur.count || 0) + n })) })}
                            {todaysWellbeing.talk?.count > 0 && (
                              <button type="button" className="btn btn-sm" onClick={() => saveWellbeingField('talk', () => ({ count: 0 }))}>Reset today's count</button>
                            )}
                          </>
                        )}
                        {expandedHomeWb === 'screenFree' && (
                          <>
                            <div style={{ marginBottom: 10 }}>
                              <label className="btn btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: stBusy ? 'wait' : 'pointer', border: '1px solid #0E9F6E', color: '#0E9F6E', fontWeight: 800 }}>
                                {stBusy ? 'Reading…' : '📱 Upload screen time screenshot'}
                                <input type="file" accept="image/*" hidden disabled={stBusy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; readScreenTime(f) }} />
                              </label>
                              <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 }}>Android: Settings → Digital Wellbeing. iPhone: Settings → Screen Time. Best done at the end of the day.</div>
                              {stMsg && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>{stMsg}</div>}
                              {!stMsg && todaysWellbeing.screenFree?.screenTime && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>📱 Screen time today: {todaysWellbeing.screenFree.screenTime}</div>}
                            </div>
                            <div className="field"><label>Time off screen</label>
                              {(() => {
                                const raw = String(todaysWellbeing.screenFree?.hours || todaysWellbeing.screenFree?.custom || '')
                                const cur = (parseFloat(raw.replace(/[^0-9.]/g, '')) || 0) / (/min/i.test(raw) ? 60 : 1)
                                return TotalStepper({ id: 'screenFree', value: cur, unit: 'hrs', step: 1, max: 24, decimals: Number.isInteger(cur) ? 0 : 1, onSet: v => saveWellbeingField('screenFree', () => v > 0 ? ({ hours: '', custom: `${v} hours` }) : ({})) })
                              })()}
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {SCREEN_FREE_OPTIONS.map(v => {
                                  const active = todaysWellbeing.screenFree?.hours === v
                                  const suggested = !todaysWellbeing.screenFree?.hours && lastWellbeing.screenFree?.hours === v
                                  return (
                                    <button key={v} type="button" onClick={() => saveWellbeingField('screenFree', () => ({ hours: v, custom: '' }))}
                                      className="btn btn-sm" style={{
                                        background: active ? '#0E9F6E20' : undefined,
                                        borderColor: active ? '#0E9F6E' : suggested ? '#0E9F6E90' : undefined,
                                        borderStyle: suggested && !active ? 'dashed' : undefined,
                                      }}>{v}{suggested && !active ? ' (last time)' : ''}</button>
                                  )
                                })}
                              </div>
                            </div>
                          </>
                        )}
                        {expandedHomeWb === 'journal' && (
                          <>
                            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>{todaysWellbeing.journal?.count || 0} entr{(todaysWellbeing.journal?.count || 0) === 1 ? 'y' : 'ies'} logged today</div>
                            <textarea value={journalDraft} onChange={e => setJournalDraft(e.target.value)}
                              placeholder="Optional — write your journal here"
                              rows={6} style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 14, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)', resize: 'vertical', marginBottom: 8 }} />
                            <button type="button" className="btn btn-sm" style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }}
                              onClick={() => { saveWellbeingField('journal', cur => ({ ...cur, count: (cur.count || 0) + 1, notes: journalDraft })); setJournalDraft('') }}>
                              Save journal entry
                            </button>
                            <button type="button" className="btn btn-sm" style={{
                              width: '100%', justifyContent: 'center',
                              background: todaysWellbeing.journal?.privateJournal ? '#0E9F6E20' : undefined,
                              borderColor: todaysWellbeing.journal?.privateJournal ? '#0E9F6E' : (!('privateJournal' in (todaysWellbeing.journal || {})) && lastWellbeing.journal?.privateJournal) ? '#0E9F6E90' : undefined,
                              borderStyle: (!('privateJournal' in (todaysWellbeing.journal || {})) && lastWellbeing.journal?.privateJournal) ? 'dashed' : undefined,
                            }}
                              onClick={() => saveWellbeingField('journal', cur => ({ ...cur, privateJournal: !cur.privateJournal }))}>
                              {todaysWellbeing.journal?.privateJournal ? '✓ Journaled privately away from this app' : 'I journaled privately, away from this app'}
                            </button>
                          </>
                        )}
                        {expandedHomeWb === 'creative' && (
                          <>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysWellbeing.creative?.count || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>task{(todaysWellbeing.creative?.count || 0) === 1 ? '' : 's'} today</span></div>
                            {AmountPicker({ draftKey: 'HomeWb:creative', presets: [1, 2, 3, 4, 5], unit: '', step: 1, colour: '#C93BFF', onAdd: n => saveWellbeingField('creative', cur => ({ ...cur, count: (cur.count || 0) + n })) })}
                            <SavableField key={todaysWellbeing.creative ? 'loaded' : 'empty'} defaultValue="" placeholder="Optional — what did you do?" rows={6} stack
                              inputStyle={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 14, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }}
                              onSave={val => String(val || '').trim() && saveWellbeingField('creative', cur => ({ ...cur, notes: cur.notes ? `${cur.notes}\n\n${val}` : val, count: (cur.count || 0) + (String(val || '').trim() ? 1 : 0) }))} />
                          </>
                        )}
                        {expandedHomeWb === 'productivity' && (
                          <>
                            <div className="neon-q-count" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{todaysWellbeing.productivity?.count || 0} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>task{(todaysWellbeing.productivity?.count || 0) === 1 ? '' : 's'} today</span></div>
                            {AmountPicker({ draftKey: 'HomeWb:productivity', presets: [1, 2, 3, 4, 5], unit: '', step: 1, colour: '#C93BFF', onAdd: n => saveWellbeingField('productivity', cur => ({ ...cur, count: (cur.count || 0) + n })) })}
                            <SavableField key={todaysWellbeing.productivity ? 'loaded' : 'empty'} defaultValue="" placeholder="Optional — what did you do?" rows={6} stack
                              inputStyle={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 14, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }}
                              onSave={val => String(val || '').trim() && saveWellbeingField('productivity', cur => ({ ...cur, notes: cur.notes ? `${cur.notes}\n\n${val}` : val, count: (cur.count || 0) + (String(val || '').trim() ? 1 : 0) }))} />
                          </>
                        )}
                        {savingWellbeing && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 8 }}>Saving…</p>}
                        {!['sleep', 'journal'].includes(expandedHomeWb) && <QuestionMediaUpload sectionKey="wellbeing" questionLabel={WELLBEING_QUESTIONS.find(q => q.key === expandedHomeWb)?.label || expandedHomeWb}  />}
                      </div>
                    )}
                    </div>
                    </div>



                    {apData && (apData.top_achievements || (Array.isArray(apData.recent_results) && apData.recent_results.length > 0)) && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                        {apData.top_achievements && (
                          <div className="card" style={{ gridColumn: '1/-1' }}>
                            <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: colour }}>🏆 Top achievements</h3>
                            <p style={{ fontSize: 13, lineHeight: 1.6 }}>{apData.top_achievements}</p>
                          </div>
                        )}
                        {Array.isArray(apData.recent_results) && apData.recent_results.length > 0 && (
                          <div className="card" style={{ gridColumn: '1/-1' }}>
                            <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Recent results</h3>
                            {apData.recent_results.map((r, i) => (
                              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                                <span style={{ fontSize: 16 }}>🎖</span>{r}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Website Profile preview -- same show_on_website
                        toggle your coach controls, no separate hide
                        mechanism here. Public website page itself isn't
                        live yet; this is a preview of what it will show. */}
                    {apData?.show_on_website && (
                      <div className="card" style={{ marginBottom: 14, border: '1px solid #378ADD40' }}>
                        <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: '#378ADD', display: 'flex', alignItems: 'center', gap: 6 }}>
                          🌐 Website Profile Preview
                        </h3>
                        <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 10, fontStyle: 'italic' }}>
                          This is what will show publicly once the website page is live.
                        </p>
                        {[
                          ['Favourite technique', apData.favourite_technique],
                          ['Training music', apData.training_music],
                          ['Social media', apData.social_media],
                          ['Sponsors', apData.sponsor_links],
                        ].map(([l, v]) => v && (
                          <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                            <span style={{ color: 'var(--text-secondary)' }}>{l}</span>
                            <span style={{ fontWeight: 500, maxWidth: '55%', textAlign: 'right' }}>{v}</span>
                          </div>
                        ))}
                      </div>
                    )}

                  </>
                )
               } catch (e) {
                 console.error('Home tab render error:', e)
                 return (
                   <div className="card" style={{ textAlign: 'center', padding: 20 }}>
                     <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                       Something didn't load correctly here. Try refreshing the app.
                     </p>
                     <p style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'monospace', wordBreak: 'break-word' }}>
                       {e?.message || String(e)}
                     </p>
                   </div>
                 )
               }
              })()}

              {/* CHECK IN sits under Foundation in the neon home (opens the same check-in drawer as the side tab) */}
              <button type="button" className={`neon-checkin-cta${activeCheckIn ? ' is-checked-in' : ''}`} onClick={() => setCheckInDrawerOpen(v => !v)}>
                {activeCheckIn ? 'CHECKED IN' : 'CHECK IN'}
              </button>
              {wearableCheckInSuggestions().map(sg => (
                <div key={sg.key} className="wear-checkin">
                  <span aria-hidden="true">⌚</span>
                  <span className="wear-checkin-text"><small>FROM {providerLabel(sg.provider).toUpperCase()}</small>{sg.text}</span>
                  <button type="button" onClick={() => checkInFromWearable(sg)}>Check in</button>
                  <button type="button" className="x" aria-label="Not this session" onClick={() => dismissWearableSuggestion(sg.key)}>✕</button>
                </div>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginTop: 14, marginBottom: 8 }}>
                {[
                  { label: 'Media', icon: '🖼', colour: '#8B5CF6', tab: 'media' },
                  { label: 'Notes', icon: '📝', colour: '#378ADD', tab: 'notes' },
                ].map(l => (
                  <button key={l.label} className="neon-tile" onClick={() => setTab(l.tab)} style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    padding: '14px 8px', background: l.colour + '12',
                    border: `1px solid ${l.colour}30`, borderRadius: 'var(--border-radius-lg)',
                    cursor: 'pointer', fontFamily: 'var(--font-sans)',
                  }}>
                    <span className="neon-emoji" style={{ fontSize: 24 }}><AppEmoji e={l.icon} /></span><NeonTileIcon name={l.label} />
                    <span style={{ fontSize: 12, fontWeight: 500, color: l.colour }}>{l.label}</span>
                  </button>
                ))}
              </div>

              {/* Opponents + Reports -- tiles linking to their own full
                  screens, instead of Opponents being a large card
                  embedded directly in the Home tab. */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginTop: 8, marginBottom: 8 }}>
                {/* Opponents moved into the Notes page */}
                {/* Results tile removed -- the RESULTS card at the top opens the same results page */}
              </div>

              {/* Wearables tile removed -- connections behind the ⚙ in the Check in menu, heart rate on the results page */}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginTop: 8 }}>
                {/* Sweep the sheds moved into the Check in menu */}
                {/* 🏆 League preview: the league page's 'My standing' card -- tap for the full league as before */}
                <div style={{ gridColumn: '1 / -1' }}>
                  <LeagueBoard standingOnly student={student} onOpen={() => setTab((student?.is_kr || student?.discipline === 'KRBA') ? 'f2fleague' : 'leagues')} />
                </div>
              </div>

              {/* App settings (reminders for now -- more options to come) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginTop: 8 }}>
                <button onClick={() => setAppSettingsOpen(v => !v)} className="neon-tile" aria-expanded={appSettingsOpen} style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    padding: '14px 8px', background: '#F5C54212',
                    border: '1px solid #F5C54230', borderRadius: 'var(--border-radius-lg)',
                    cursor: 'pointer', fontFamily: 'var(--font-sans)', gridColumn: appSettingsOpen ? '1 / -1' : undefined,
                  }}>
                    <span className="neon-emoji" style={{ fontSize: 24 }}>⚙️</span>
                    <span style={{ fontSize: 12, fontWeight: 500, color: '#F5C542' }}>Settings {appSettingsOpen ? '▲' : '▼'}</span>
                </button>
                {!appSettingsOpen && <BringAFriend memberId={student.member_id} tile />}
              </div>
              {appSettingsOpen && (
                <div className="kc-app-settings">
                  <button type="button" className={`kc-app-setting${remindersOn ? ' on' : ''}`} onClick={() => setReminders(!remindersOn)} aria-pressed={remindersOn}>
                    <span>🔔 Reminders<small>What to do now on Home -- morning, day, evening and night -- and nudges during the day</small></span>
                    <b>{remindersOn ? 'ON' : 'OFF'}</b>
                  </button>
                  {remindersOn && (
                    <button type="button" className={`kc-app-setting${phonePushOn && notifyPrefs.push !== false ? ' on' : ''}`} aria-pressed={phonePushOn && notifyPrefs.push !== false}
                      onClick={async () => {
                        if (phonePushOn && notifyPrefs.push !== false) { await saveNotify({ push: false }); return }
                        const r = await subscribePush(student?.member_id)
                        if (r.error) { alert(r.error); return }
                        setPhonePushOn(true); setPushPermission('granted'); await saveNotify({ push: true, on: true }); flashSaved('📲 Phone notifications on')
                      }}>
                      <span>📲 Phone notifications<small>Get each slot's to-do on your phone, even with the app closed (parents linked to you get them too)</small></span>
                      <b>{phonePushOn && notifyPrefs.push !== false ? 'ON' : 'OFF'}</b>
                    </button>
                  )}
                  {remindersOn && SLOTS.map(sl => (
                    <div key={sl.key} className="kc-app-setting" style={{ cursor: 'default', opacity: notifyPrefs.off[sl.key] ? 0.5 : 1 }}>
                      <span><AppEmoji e={sl.icon} /> {sl.label}<small>tap the time to change it</small></span>
                      <input type="time" value={notifyPrefs.times[sl.key]} onChange={e => e.target.value && saveNotify({ times: { ...notifyPrefs.times, [sl.key]: e.target.value } })}
                        style={{ width: 96, padding: '6px 8px', borderRadius: 6, border: '1px solid #2A3138', background: '#0B0D10', color: 'var(--text)', fontSize: 14 }} />
                      <b role="button" tabIndex={0} style={{ cursor: 'pointer', marginLeft: 8 }} onClick={() => saveNotify({ off: { ...notifyPrefs.off, [sl.key]: !notifyPrefs.off[sl.key] } })}>{notifyPrefs.off[sl.key] ? 'OFF' : 'ON'}</b>
                    </div>
                  ))}
                </div>
              )}

              {/* Games (KR FIGHT) -- hidden from athletes for now; only shows for the admin. 📄 Docs beside it for everyone */}
              {(
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginTop: 8 }}>
{realIsAdmin && (
                  <button onClick={() => setGamesMenu(true)} className="neon-tile" style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    padding: '14px 8px', background: '#22B14C12',
                    border: '1px solid #22B14C30', borderRadius: 'var(--border-radius-lg)',
                    cursor: 'pointer', fontFamily: 'var(--font-sans)',
                  }}>
                    <span className="neon-emoji" style={{ fontSize: 24 }}>🎮</span><NeonTileIcon name="Games" />
                    <span style={{ fontSize: 12, fontWeight: 500, color: '#22B14C' }}>Games</span>
                  </button>
                  )}
                  <button onClick={() => setDocsOpen(true)} className="neon-tile" style={{
                    position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    padding: '14px 8px', background: '#378ADD12',
                    border: `1px solid ${docsAlert ? '#EF9F27' : '#378ADD30'}`, borderRadius: 'var(--border-radius-lg)',
                    cursor: 'pointer', fontFamily: 'var(--font-sans)',
                  }}>
                    {docsAlert > 0 && <span style={{ position: 'absolute', top: 8, right: 10, width: 12, height: 12, borderRadius: 6, background: '#EF9F27' }} />}
                    <span className="neon-emoji" style={{ fontSize: 24 }}>📄</span><NeonTileIcon name="Docs" />
                    <span style={{ fontSize: 12, fontWeight: 500, color: '#378ADD' }}>Docs</span>
                  </button>
                </div>
              )}

            </>
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: 32 }}>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>Your account isn't linked to a student record yet.</p>
              <button className="btn btn-primary" onClick={() => setTab('search')}>🔍 Find your profile</button>
            </div>
          )}
        </div>
      )}

      {/* ── Sessions ── */}
      {tab === 'sessions' && student && (() => {
        const backButton = <><button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button><StatHeader label="Sessions" icon="/logos/neon/sessions.png" /></>
        const { year, month } = sessionsCalMonth
        const firstDay = new Date(year, month, 1)
        const daysInMonth = new Date(year, month + 1, 0).getDate()
        const startWeekday = (firstDay.getDay() + 6) % 7 // Monday-first
        const cells = []
        for (let i = 0; i < startWeekday; i++) cells.push(null)
        for (let d = 1; d <= daysInMonth; d++) cells.push(d)

        const myAttendance = attendanceData.filter(a => a.attendance_type !== 'absent' && a.attendance_type !== 'excused')
        const attendedDays = new Set(myAttendance.map(a => a.session_date).filter(d => d && new Date(d).getFullYear() === year && new Date(d).getMonth() === month))
        // Which specific classes were attended each day, so a day with 2
        // possible classes but only 1 attended shows as partial (light
        // green) instead of the same full green as attending both.
        const attendedClassIdsByDate = {}
        myAttendance.forEach(a => {
          if (!a.session_date) return
          const d = new Date(a.session_date)
          if (d.getFullYear() !== year || d.getMonth() !== month) return
          ;(attendedClassIdsByDate[a.session_date] ||= new Set()).add(a.class_id || 'none')
        })
        const explicitlyAbsentDays = new Set(
          attendanceData.filter(a => a.attendance_type === 'absent').map(a => a.session_date).filter(d => d && new Date(d).getFullYear() === year && new Date(d).getMonth() === month)
        )
        const assignedWeekdays = new Set(assignedClasses.flatMap(a => DAY_TO_JS_DAYS[a.classes?.day_of_week] || []))
        const todayStr = new Date().toISOString().split('T')[0]
        const allTrainingDays = new Set(
          Array.from({ length: daysInMonth }, (_, i) => i + 1)
            .filter(d => assignedWeekdays.has(new Date(year, month, d).getDay()))
            .map(d => `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`)
            .filter(dateStr => dateStr <= todayStr)
            .filter(dateStr => {
              const jsDay = new Date(dateStr + 'T12:00:00').getDay()
              const classIdsThatDay = assignedClasses.filter(a => assignmentActiveOn(a, dateStr) && (DAY_TO_JS_DAYS[a.classes?.day_of_week] || []).includes(jsDay)).map(a => a.classes?.id)
              return classIdsThatDay.length > 0 && !isDateOnHoliday(dateStr, holidays, classIdsThatDay, student.id)
            })
        )
        // F2F actions completed per day -- counts each populated metric
        // field across every session logged that day (running, watt
        // bike, bodyweight, techniques, weight, and each individual
        // test entry), not just "was a session logged".
        const f2fActionsByDate = {}
        sessions.forEach(s => {
          if (!s.session_date) return
          const d = new Date(s.session_date)
          if (d.getFullYear() !== year || d.getMonth() !== month) return
          let count = 0
          if (s.weight_before || s.weight_after) count++
          if (s.running) count += toEntries(s.running).length
          if (s.watt_bike) count += toEntries(s.watt_bike).length
          if (s.bodyweight) count += toEntries(s.bodyweight).length
          if (s.techniques) count += toEntries(s.techniques).length
          if (s.test) count += Object.keys(s.test).length
          f2fActionsByDate[s.session_date] = (f2fActionsByDate[s.session_date] || 0) + count
        })
        // PDP actions completed per day -- counts every PDP timetable
        // item logged against that date.
        const pdpActionsByDate = {}
        PDP_TIMETABLE_SECTION_KEYS.forEach(sectionKey => {
          Object.values((apData?.pdp_notes || {})[`__timetable_${sectionKey}`] || {}).forEach(entry => {
            if (!entry?.date) return
            const d = new Date(entry.date)
            if (d.getFullYear() !== year || d.getMonth() !== month) return
            pdpActionsByDate[entry.date] = (pdpActionsByDate[entry.date] || 0) + 1
          })
        })
        const pdpNotesData = pdpForAthlete(apData?.pdp_notes)
        const allPdpEntries = PDP_TIMETABLE_SECTION_KEYS.flatMap(sectionKey =>
          Object.entries(pdpNotesData[`__timetable_${sectionKey}`] || {}).map(([item, entry]) => ({ sectionKey, item, ...entry }))
        )

        const weekDays = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(weekTimetableStart)
          d.setDate(d.getDate() + i)
          return d
        })
        const hourMarks = Array.from({ length: 9 }, (_, i) => 6 + i * 2)

        // Total hours trained this month -- sums each attended
        // session's duration (real check-out if there is one, or the
        // class's scheduled end time as a stand-in for anyone who
        // forgot to check out).
        const totalHoursThisMonth = myAttendance.reduce((sum, att) => {
          const classInfo = assignedClasses.find(a => a.classes?.id === att.class_id)?.classes
          return sum + (getSessionHours(att, classInfo) || 0)
        }, 0)

        return (
          <div>
            {backButton}
            <div className="card" style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', flexShrink: 0 }}>
                  ⏱ {totalHoursThisMonth.toFixed(1)}hrs
                </span>
                {(() => {
                  const [launchYear, launchMonthNum] = SOFT_LAUNCH_DATE.split('-').map(Number)
                  const launchMonth = launchMonthNum - 1 // 0-indexed to match sessionsCalMonth
                  const atEarliestMonth = year === launchYear && month === launchMonth
                  return (
                    <>
                      <button className="btn btn-sm" disabled={atEarliestMonth}
                        onClick={() => setSessionsCalMonth(m => {
                          if (m.year === launchYear && m.month === launchMonth) return m // never go earlier than the soft launch month
                          return m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 }
                        })}>←</button>
                      <input type="month" value={`${year}-${String(month+1).padStart(2,'0')}`} min={`${launchYear}-${String(launchMonth+1).padStart(2,'0')}`}
                        onChange={e => {
                          const [y, m] = e.target.value.split('-').map(Number)
                          if (!y || !m) return
                          const beforeLaunch = y < launchYear || (y === launchYear && (m - 1) < launchMonth)
                          setSessionsCalMonth(beforeLaunch ? { year: launchYear, month: launchMonth } : { year: y, month: m - 1 })
                        }}
                        style={{ fontSize: 11, padding: '4px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
                    </>
                  )
                })()}
                <button className="btn btn-sm" onClick={() => setSessionsCalMonth(m => m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 })}>→</button>
              </div>
              {student && <AbsenceRequestAthlete studentId={student.id} />}
              <button className="btn btn-sm" style={{ width: '100%', justifyContent: 'center', marginBottom: 10, gap: 6 }}
                onClick={() => setSessionsCalendarView(v => v === 'sessions' ? 'f2f' : v === 'f2f' ? 'pdp' : 'sessions')}>
                {sessionsCalendarView === 'sessions' ? (
                  <>Sessions</>
                ) : sessionsCalendarView === 'f2f' ? '🔥 Fit II Fight' : (
                  <>PDP</>
                )}
                <span style={{ marginLeft: 6, fontSize: 10, opacity: 0.6 }}>tap to switch</span>
              </button>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 6 }}>
                {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => (
                  <div key={d} style={{ textAlign: 'center', fontSize: 10, color: 'var(--text-tertiary)', fontWeight: 600 }}>{d}</div>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
                {cells.map((d, i) => {
                  if (d === null) return <div key={i} />
                  const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`

                  // F2F / PDP views show a completed-actions count per
                  // day instead of the attendance colouring below.
                  if (sessionsCalendarView !== 'sessions') {
                    const count = sessionsCalendarView === 'f2f' ? (f2fActionsByDate[dateStr] || 0) : (pdpActionsByDate[dateStr] || 0)
                    const vc = sessionsCalendarView === 'f2f' ? '#378ADD' : '#8B5CF6'
                    return (
                      <div key={i} onClick={() => setTab(sessionsCalendarView === 'f2f' ? 'reports' : 'pdp')}
                        title={`${count} action${count === 1 ? '' : 's'} completed`}
                        style={{
                          aspectRatio: '0.85', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                          borderRadius: 6, fontFamily: 'var(--font-sans)', cursor: 'pointer',
                          background: count > 0 ? vc + '18' : 'transparent',
                          border: `1px solid ${count > 0 ? vc + '55' : 'var(--border)'}`,
                        }}>
                        <span style={{ fontSize: 9, color: 'var(--text-tertiary)' }}>{d}</span>
                        <span style={{ fontWeight: 700, fontSize: 14, color: count > 0 ? vc : 'var(--text-tertiary)' }}>{count}</span>
                      </div>
                    )
                  }

                  const attended = attendedDays.has(dateStr)
                  const explicitlyAbsent = explicitlyAbsentDays.has(dateStr)
                  const wasTrainingDay = allTrainingDays.has(dateStr)
                  const showAsRed = explicitlyAbsent || (wasTrainingDay && !attended && dateStr < todayStr)
                  const jsDay = new Date(year, month, d).getDay()
                  const classesToday = assignedClasses.filter(a => assignmentActiveOn(a, dateStr) && (DAY_TO_JS_DAYS[a.classes?.day_of_week] || []).includes(jsDay) && !isDateOnHoliday(dateStr, holidays, a.classes?.id ? [a.classes.id] : [], student.id))
                  // Light green = attended some but not all of the
                  // classes possible that day; dark green = attended
                  // everything possible that day.
                  const attendedCountToday = (attendedClassIdsByDate[dateStr] || new Set()).size
                  const possibleCountToday = Math.max(classesToday.length, 1)
                  const isPartialAttendance = attended && attendedCountToday > 0 && attendedCountToday < possibleCountToday
                  const bg = attended ? (isPartialAttendance ? '#8ED1B0' : '#1D9E75') : showAsRed ? '#E24B4A' : 'transparent'
                  const fg = attended || showAsRed ? '#fff' : 'var(--text-secondary)'
                  const pdpItemsToday = allPdpEntries.filter(e => e.date === dateStr)
                  const eventsToday = clubEvents.filter(e => e.event_date === dateStr)
                  return (
                    <div key={i} onClick={() => setDayDetailModal(dateStr)}
                      title={(attended ? 'Attended' : showAsRed ? 'Missed' : (wasTrainingDay && dateStr === todayStr) ? 'Upcoming session — not yet happened' : '')
                        + (classesToday.length ? `\nClass: ${classesToday.map(a => `${a.classes?.name} ${a.classes?.start_time?.slice(0,5)}`).join(', ')}` : '')
                        + (pdpItemsToday.length ? `\nPDP: ${pdpItemsToday.map(e => `${e.item}${e.time ? ` ${e.time}` : ''}`).join(', ')}` : '')
                        + (eventsToday.length ? `\nEvent: ${eventsToday.map(e => `${e.title}${e.event_time ? ` ${e.event_time.slice(0,5)}` : ''}`).join(', ')}` : '')}
                      style={{
                        aspectRatio: '0.85', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        borderRadius: 6, fontSize: 12, background: bg, color: fg, fontFamily: 'var(--font-sans)', cursor: 'pointer',
                        border: !attended && !showAsRed ? '1px solid var(--border)' : 'none', position: 'relative', overflow: 'hidden',
                      }}>
                      <span style={{ position: 'relative', zIndex: 1 }}>{d}</span>
                      {classesToday.map((a, ci) => {
                        const pct = timeToTimelinePercent(a.classes?.start_time?.slice(0, 5))
                        if (pct == null) return null
                        return <div key={ci} style={{ position: 'absolute', left: 2, right: 2, top: `${pct}%`, height: 2, background: '#378ADD', borderRadius: 1 }} />
                      })}
                      {pdpItemsToday.map((e, pi) => {
                        const pct = timeToTimelinePercent(e.time)
                        if (pct == null) return null
                        return <div key={pi} style={{ position: 'absolute', left: 2, right: 2, top: `${pct}%`, height: 2, background: '#8B5CF6', borderRadius: 1 }} />
                      })}
                      {eventsToday.map((e, ei) => {
                        const pct = timeToTimelinePercent(e.event_time?.slice(0, 5)) ?? 2
                        return <div key={ei} style={{ position: 'absolute', left: 2, right: 2, top: `${pct}%`, height: 2, background: '#EF9F27', borderRadius: 1 }} />
                      })}
                    </div>
                  )
                })}
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 12, fontSize: 11, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#1D9E75', borderRadius: 2, marginRight: 4 }} />Attended</span>
                <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#E24B4A', borderRadius: 2, marginRight: 4 }} />Absent</span>
                <span><span style={{ display: 'inline-block', width: 8, height: 2, background: '#378ADD', borderRadius: 2, marginRight: 4 }} />Class time</span>
                <span><span style={{ display: 'inline-block', width: 8, height: 2, background: '#8B5CF6', borderRadius: 2, marginRight: 4 }} />PDP action</span>
                <span><span style={{ display: 'inline-block', width: 8, height: 2, background: '#EF9F27', borderRadius: 2, marginRight: 4 }} />Event</span>
              </div>
            </div>

            {dayDetailModal && (() => {
              const jsDay = new Date(dayDetailModal + 'T12:00:00').getDay()
              const classesForDay = assignedClasses.filter(a => assignmentActiveOn(a, dayDetailModal) && (DAY_TO_JS_DAYS[a.classes?.day_of_week] || []).includes(jsDay))
              return (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
                  onClick={() => setDayDetailModal(null)}>
                  <div className="card" style={{ width: '100%', maxWidth: 400 }} onClick={e => e.stopPropagation()}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                      <h2 style={{ fontSize: 15, fontWeight: 600 }}>
                        {new Date(dayDetailModal + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
                      </h2>
                      <button onClick={() => setDayDetailModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18 }}>✕</button>
                    </div>
                    {classesForDay.length === 0 ? (
                      <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No sessions scheduled this day.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {classesForDay.map(a => {
                          const classId = a.classes?.id
                          const existing = attendanceData.find(att => att.session_date === dayDetailModal && att.class_id === classId)
                          const reallyAttended = existing?.attendance_type === 'attended' || existing?.attendance_type === 'full_kit'
                          return (
                            <button key={classId} onClick={() => {
                              setSessionNoteModal({ dateStr: dayDetailModal, classId, className: a.classes?.name, attendanceId: existing?.id || null, attendanceType: existing?.attendance_type || null, checkedOutAt: existing?.checked_out_at || null, selfCheckedIn: existing?.self_checked_in || false, attendedAt: existing?.attended_at || null, classInfo: a.classes })
                              setSessionNoteDraft(existing?.note || '')
                              setDayDetailModal(null)
                            }} style={{
                              display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%',
                              padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                              background: reallyAttended ? '#1D9E7512' : 'var(--bg-secondary)', cursor: 'pointer', fontFamily: 'var(--font-sans)',
                            }}>
                              <span style={{ fontSize: 13, fontWeight: 500 }}>{a.classes?.name} — {a.classes?.start_time?.slice(0, 5)}</span>
                              <span style={{ fontSize: 11, color: reallyAttended ? '#1D9E75' : 'var(--text-tertiary)' }}>
                                {reallyAttended ? '✓ Attended' : existing?.note ? '📝 Note only' : 'Not checked in'}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )
            })()}

            {sessionNoteModal && (
              <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
                onClick={() => setSessionNoteModal(null)}>
                <div className="card" style={{ width: '100%', maxWidth: 400, maxHeight: '88vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <h2 style={{ fontSize: 15, fontWeight: 600 }}>
                      {sessionNoteModal.className} — {new Date(sessionNoteModal.dateStr + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </h2>
                    <button onClick={() => setSessionNoteModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18 }}>✕</button>
                  </div>
                  {sessionNoteModal.attendedAt && (() => {
                    const attRecord = { attended_at: sessionNoteModal.attendedAt, checked_out_at: sessionNoteModal.checkedOutAt, self_checked_in: sessionNoteModal.selfCheckedIn, session_date: sessionNoteModal.dateStr }
                    const checkinTime = getEffectiveCheckin(attRecord, sessionNoteModal.classInfo)
                    const checkoutTime = getEffectiveCheckout(attRecord, sessionNoteModal.classInfo)
                    const hours = getSessionHours(attRecord, sessionNoteModal.classInfo)
                    const autoCheckedOut = !sessionNoteModal.checkedOutAt && checkoutTime
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12, padding: '8px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', fontSize: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>Checked in</span>
                          <span style={{ fontWeight: 600 }}>{checkinTime?.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        {checkoutTime && (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Checked out{autoCheckedOut ? ' (auto)' : ''}</span>
                            <span style={{ fontWeight: 600 }}>{checkoutTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 4, borderTop: '1px solid var(--border)' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>{hours != null ? 'Time trained' : 'Status'}</span>
                          <span style={{ fontWeight: 700, color: hours != null ? '#1D9E75' : 'var(--text-tertiary)' }}>
                            {hours != null ? `${hours.toFixed(1)}hrs` : 'Still checked in'}
                          </span>
                        </div>
                      </div>
                    )
                  })()}
                  {/* 📎 notes attached to this session from Notes, and the athlete's footage for it */}
                  {(() => { const ns = notesForSession(sessionNoteModal.dateStr, sessionNoteModal.classId); return ns.length > 0 && (
                    <div style={{ marginBottom: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#E6B800', marginBottom: 6 }}>📎 Notes attached ({ns.length})</div>
                      {ns.map(n => (
                        <div key={n.id} onClick={() => { setOpenNoteId(n.id); setOpenNoteDraft(n.note_text); openNoteMedia(n.media_storage_path) }}
                          style={{ padding: '8px 10px', marginBottom: 6, borderRadius: 8, border: '1px solid #E6B80066', background: '#E6B8000F', fontSize: 13, whiteSpace: 'pre-wrap', cursor: 'pointer' }}>
                          {n.note_text}{n.media_storage_path ? (n.media_type === 'video' ? '  🎬' : '  📷') : ''}
                        </div>
                      ))}
                    </div>
                  ) })()}
                  <div style={{ marginBottom: 12 }}>
                    <MySessionFootage memberId={student?.member_id || null} onDate={sessionNoteModal.dateStr} label={sessionNoteModal.className} notes={myNotesLog} viewerName={`${student?.members?.first_name || ''} ${student?.members?.last_name || ''}`.trim() || null} />
                  </div>
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500, display: 'block', marginBottom: 6 }}>
                    Note for this session
                  </label>
                  <textarea rows={4} value={sessionNoteDraft} onChange={e => setSessionNoteDraft(e.target.value)}
                    placeholder="How did this session go?"
                    style={{ resize: 'none', width: '100%', marginBottom: 10 }} />
                  <button className="btn btn-primary btn-sm" style={{ marginBottom: 12 }} onClick={saveSessionNoteForModal} disabled={savingSessionNote || !sessionNoteDraft.trim()}>
                    {savingSessionNote ? 'Saving…' : 'Save note'}
                  </button>
                  <div style={{ display: 'flex', gap: 8, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    {(() => {
                      const reallyAttended = sessionNoteModal.attendanceType === 'attended' || sessionNoteModal.attendanceType === 'full_kit'
                      const todayStr = new Date().toISOString().split('T')[0]
                      const isToday = sessionNoteModal.dateStr === todayStr
                      if (reallyAttended && sessionNoteModal.selfCheckedIn && !sessionNoteModal.checkedOutAt) {
                        return <button className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={checkOutForSessionModal}>Check out</button>
                      }
                      if (reallyAttended) {
                        return <span style={{ fontSize: 12, color: 'var(--text-tertiary)', alignSelf: 'center' }}>{sessionNoteModal.checkedOutAt ? 'Checked out' : 'Already marked present'}</span>
                      }
                      // Athletes can only check themselves in for today --
                      // a past session that was missed needs a coach to
                      // sort out, not a retroactive self check-in here.
                      if (!isToday) {
                        return <span style={{ fontSize: 12, color: 'var(--text-tertiary)', alignSelf: 'center' }}>This session has passed — see your coach if attendance needs correcting</span>
                      }
                      return <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={checkInForSessionModal}>✅ Check in</button>
                    })()}
                  </div>
                </div>
              </div>
            )}

            <div className="card" style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <button className="btn btn-sm" onClick={() => setWeekTimetableStart(d => { const n = new Date(d); n.setDate(n.getDate() - 7); return n })}>←</button>
                <span style={{ fontSize: 13, fontWeight: 600 }}>
                  Weekly timetable — {weekDays[0].toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – {weekDays[6].toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </span>
                <button className="btn btn-sm" onClick={() => setWeekTimetableStart(d => { const n = new Date(d); n.setDate(n.getDate() + 7); return n })}>→</button>
              </div>
              <div style={{ display: 'flex', overflowX: 'auto' }}>
                <div style={{ flexShrink: 0, width: 34, position: 'relative', height: 320 }}>
                  {hourMarks.map(h => (
                    <div key={h} style={{ position: 'absolute', top: `${timeToTimelinePercent(`${h}:00`)}%`, fontSize: 9, color: 'var(--text-tertiary)', transform: 'translateY(-50%)' }}>
                      {h}:00
                    </div>
                  ))}
                </div>
                {weekDays.map((d, di) => {
                  const dateStr = d.toISOString().split('T')[0]
                  const jsDay = d.getDay()
                  const classesToday = assignedClasses.filter(a => assignmentActiveOn(a, dateStr) && (DAY_TO_JS_DAYS[a.classes?.day_of_week] || []).includes(jsDay))
                  const pdpToday = allPdpEntries.filter(e => e.date === dateStr)
                  const eventsToday = clubEvents.filter(e => e.event_date === dateStr)
                  const isToday = dateStr === todayStr
                  return (
                    <div key={di} style={{ flex: '0 0 90px', borderLeft: '1px solid var(--border)' }}>
                      <div style={{ textAlign: 'center', fontSize: 10, fontWeight: isToday ? 700 : 500, color: isToday ? colour : 'var(--text-secondary)', marginBottom: 4 }}>
                        {d.toLocaleDateString('en-GB', { weekday: 'short' })}<br />{d.getDate()}
                      </div>
                      <div style={{ position: 'relative', height: 320, background: isToday ? colour + '08' : 'transparent', borderRadius: 4 }}>
                        {hourMarks.map(h => (
                          <div key={h} style={{ position: 'absolute', top: `${timeToTimelinePercent(`${h}:00`)}%`, left: 0, right: 0, borderTop: '1px solid var(--border)', opacity: 0.5 }} />
                        ))}
                        {classesToday.map((a, ci) => {
                          const pct = timeToTimelinePercent(a.classes?.start_time?.slice(0, 5))
                          if (pct == null) return null
                          return (
                            <div key={ci} title={`${a.classes?.name} ${a.classes?.start_time?.slice(0,5)}`}
                              onClick={() => {
                                const existingAttendance = attendanceData.find(att => att.class_id === a.class_id && att.session_date === dateStr)
                                setClassDetailPanel({ classInfo: a.classes, classId: a.class_id, dateStr, attendanceId: existingAttendance?.id || null })
                                setClassNoteText('')
                                setSessionNoteDraft(existingAttendance?.note || '')
                              }}
                              style={{ position: 'absolute', left: 2, right: 2, top: `${pct}%`, background: '#378ADD22', border: '1px solid #378ADD', borderRadius: 3, padding: '1px 3px', fontSize: 8, color: '#378ADD', lineHeight: 1.3, zIndex: 1, cursor: 'pointer' }}>
                              {a.classes?.start_time?.slice(0,5)} {a.classes?.name}
                            </div>
                          )
                        })}
                        {pdpToday.map((e, pi) => {
                          const pct = timeToTimelinePercent(e.time)
                          if (pct == null) return null
                          return (
                            <div key={pi} title={`${e.item}${e.time ? ` ${e.time}` : ''}`}
                              style={{ position: 'absolute', left: 2, right: 2, top: `${pct}%`, background: '#8B5CF622', border: '1px solid #8B5CF6', borderRadius: 3, padding: '1px 3px', fontSize: 8, color: '#8B5CF6', lineHeight: 1.3, zIndex: 2 }}>
                              {e.time ? `${e.time} ` : ''}{e.item}
                            </div>
                          )
                        })}
                        {eventsToday.map((e, ei) => {
                          const pct = timeToTimelinePercent(e.event_time?.slice(0, 5)) ?? 1
                          return (
                            <div key={ei} title={`${e.title}${e.event_time ? ` ${e.event_time.slice(0,5)}` : ''}`}
                              style={{ position: 'absolute', left: 2, right: 2, top: `${pct}%`, background: '#EF9F2722', border: '1px solid #EF9F27', borderRadius: 3, padding: '1px 3px', fontSize: 8, color: '#EF9F27', lineHeight: 1.3, zIndex: 3 }}>
                              {e.event_time ? `${e.event_time.slice(0,5)} ` : ''}{e.title}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 10, fontSize: 11, color: 'var(--text-secondary)' }}>
                <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#378ADD22', border: '1px solid #378ADD', borderRadius: 2, marginRight: 4 }} />Class time</span>
                <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#8B5CF622', border: '1px solid #8B5CF6', borderRadius: 2, marginRight: 4 }} />PDP action</span>
                <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#EF9F2722', border: '1px solid #EF9F27', borderRadius: 2, marginRight: 4 }} />Event</span>
              </div>
            </div>

            {/* Assigned sessions -- taken from the actual class register (classes table), same data used by Registers/Students pages */}
            <div className="card">
              <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Assigned sessions</h3>
              {currentAssignedClasses.length === 0 ? (
                <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No classes assigned yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {sortByDayTime(currentAssignedClasses).map(a => (
                    <div key={a.id} style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius)', fontSize: 13 }}>
                      {a.classes?.name} — {a.classes?.day_of_week} {a.classes?.start_time?.slice(0,5)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {classDetailPanel && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200 }}
          onClick={() => setClassDetailPanel(null)}>
          <div className="card" style={{ width: 340, padding: 20 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>{classDetailPanel.classInfo?.name}</h2>
              <button onClick={() => setClassDetailPanel(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
              {new Date(classDetailPanel.dateStr + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · {classDetailPanel.classInfo?.start_time?.slice(0,5)}
              {classDetailPanel.classInfo?.end_time ? `–${classDetailPanel.classInfo.end_time.slice(0,5)}` : ''}
            </p>
            {classDetailPanel.classInfo?.instructor && (
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>👤 {classDetailPanel.classInfo.instructor}</p>
            )}
            {classDetailPanel.classInfo?.description && (
              <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 14, lineHeight: 1.4 }}>{classDetailPanel.classInfo.description}</p>
            )}
            <SessionHr studentId={student?.id} dateStr={classDetailPanel.dateStr} classId={classDetailPanel.classInfo?.id || classDetailPanel.classId} />
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, marginTop: classDetailPanel.classInfo?.description ? 0 : 10 }}>
              {(() => {
                const header = `${classDetailPanel.classInfo?.name} — ${new Date(classDetailPanel.dateStr + 'T12:00:00').toLocaleDateString('en-GB')}`
                const generalNotes = myNotesLog.filter(n => n.note_text?.startsWith(header))
                const sessionNote = attendanceData.find(a => a.id === classDetailPanel.attendanceId)?.note
                if (!generalNotes.length && !sessionNote) return null
                return (
                  <div style={{ marginBottom: 14 }}>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>Notes for this session</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {sessionNote && (
                        <div style={{ padding: '6px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', fontSize: 12 }}>
                          <span style={{ fontSize: 10, color: 'var(--text-tertiary)', fontWeight: 600 }}>SESSION NOTE</span>
                          <p style={{ marginTop: 2 }}>{sessionNote}</p>
                        </div>
                      )}
                      {generalNotes.map(n => (
                        <div key={n.id} style={{ padding: '6px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', fontSize: 12 }}>
                          <span style={{ fontSize: 10, color: 'var(--text-tertiary)', fontWeight: 600 }}>NOTE</span>
                          <p style={{ marginTop: 2 }}>{n.note_text.slice(header.length).replace(/^\n/, '')}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>Add a note…</label>
              <textarea value={classNoteText} onChange={e => setClassNoteText(e.target.value)} rows={3}
                placeholder="Write a note…"
                style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)', resize: 'vertical', marginBottom: 8 }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-sm" style={{ flex: 1, justifyContent: 'center' }} disabled={!classNoteText.trim() || savingClassNote} onClick={async () => {
                  setSavingClassNote(true)
                  const header = `${classDetailPanel.classInfo?.name} — ${new Date(classDetailPanel.dateStr + 'T12:00:00').toLocaleDateString('en-GB')}`
                  const fullText = `${header}\n${classNoteText.trim()}`
                  const { data, error } = await supabase.from('athlete_notes_log')
                    .insert({ student_id: student.id, note_text: fullText, logged_at: new Date().toISOString(), author_role: 'athlete', visible_to_athlete: true })
                    .select().single()
                  if (error) { alert('Error saving note: ' + error.message) } else {
                    setMyNotesLog(prev => [data, ...prev])
                    setClassDetailPanel(null)
                  }
                  setSavingClassNote(false)
                }} title="Saves as a general note, visible in your notes list">
                  {savingClassNote ? 'Saving…' : '💾 Save to notes'}
                </button>
                <button className="btn btn-primary btn-sm" style={{ flex: 1, justifyContent: 'center' }} disabled={!classNoteText.trim() || savingSessionNote} onClick={() => {
                  saveSessionNote({
                    attendanceId: classDetailPanel.attendanceId, dateStr: classDetailPanel.dateStr, classId: classDetailPanel.classId,
                    noteText: classNoteText.trim(),
                    onSaved: id => setClassDetailPanel(p => ({ ...p, attendanceId: id })),
                  })
                  setClassNoteText('')
                }} title="Attaches this note to this specific session — same note field your coach can see there too">
                  {savingSessionNote ? 'Saving…' : '📅 Save to session'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Check-in side drawer -- vertical edge tab always visible,
          slides open to show today's available sessions, check-in/out,
          and (via the existing global weight-check modal) weigh-in/out. ── */}
      {student && (() => {
        const todayJsDay = new Date().getDay()
        const todaysSessions = assignedClasses.filter(a => assignmentActiveOn(a, todayISO()) && (DAY_TO_JS_DAYS[a.classes?.day_of_week] || []).includes(todayJsDay) && a.classes?.id)
        return (
          <>
            {/* side CHECK IN tab removed -- check in from the button under Foundation on Home (the drawer below still opens from there) */}
            <button onClick={() => setCheckInDrawerOpen(v => !v)} className="neon-checkin neon-checkin-hidden" hidden style={{
              position: 'fixed', left: 0, top: '50%', transform: 'translateY(-50%) rotate(180deg)', writingMode: 'vertical-rl',
              background: activeCheckIn ? '#1D9E75' : '#E24B4A', color: '#fff', border: 'none', borderRadius: '0 8px 8px 0',
              padding: '14px 8px', fontSize: 12, fontWeight: 700, letterSpacing: 1, cursor: 'pointer', zIndex: 90,
              boxShadow: '2px 0 8px rgba(0,0,0,0.15)', fontFamily: 'var(--font-sans)',
            }}>
              {activeCheckIn ? 'CHECKED IN' : 'CHECK IN'}
            </button>

            {checkInDrawerOpen && (
              <div className="neon-checkin-overlay" style={{ position: 'fixed', inset: 0, zIndex: 95, display: 'flex', background: 'rgba(0,0,0,0.35)' }} onClick={() => setCheckInDrawerOpen(false)}>
                <div className={`card neon-checkin-drawer${activeCheckIn ? ' is-checked-in' : ''}`} style={{ width: 300, maxWidth: '85vw', height: '100%', borderRadius: 0, overflowY: 'auto', boxShadow: '4px 0 16px rgba(0,0,0,0.25)' }}
                  onClick={e => e.stopPropagation()}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <h2 className="neon-drawer-title" style={{ fontSize: 16, fontWeight: 700 }}>{activeCheckIn ? 'Checked in' : 'Check in'}</h2>
                    <button onClick={() => setCheckInDrawerOpen(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--text-tertiary)' }}>×</button>
                  </div>

                  {checkedInMsg && (
                    <div style={{ textAlign: 'center', padding: 10, marginBottom: 14, background: '#1D9E7515', border: '1px solid #1D9E7530', color: '#1D9E75', fontWeight: 600, fontSize: 13, borderRadius: 'var(--radius)' }}>
                      {checkedInMsg}
                    </div>
                  )}

                  {(() => {
                    const todayStr = new Date().toISOString().split('T')[0]
                    const mine = specialClasses.filter(c => student[specialFlagOf(c)] && (DAY_TO_JS_DAYS[c.day_of_week] || []).includes(todayJsDay))
                    if (!mine.length) return null
                    return (
                      <div style={{ marginBottom: 16, padding: 10, border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: 'var(--text-tertiary)', marginBottom: 8 }}>LEADERSHIP / PT TODAY</div>
                        {mine.map(c => {
                          const done = attendanceData.some(a => a.session_date === todayStr && a.class_id === c.id)
                          const isL = specialFlagOf(c) === 'is_leader'
                          return (
                            <button key={c.id} className="btn" onClick={() => toggleSpecialCheckIn(c)}
                              style={{ width: '100%', justifyContent: 'center', padding: 11, fontSize: 14, marginBottom: 6, background: done ? '#1D9E75' : undefined, color: done ? '#fff' : undefined, borderColor: done ? '#1D9E75' : undefined }}>
                              {done ? '✓ ' : ''}{isL ? '🧑‍🏫 Leader' : '💪 PT'} check-in · {String(c.start_time || '').slice(0, 5)}
                            </button>
                          )
                        })}
                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center' }}>Counted separately from your class attendance. Tap again to undo.</div>
                      </div>
                    )
                  })()}

                  {activeCheckIn ? (
                    <div style={{ marginBottom: 16 }}>
                      <button className="btn btn-primary neon-chev neon-chev-red" style={{ width: '100%', justifyContent: 'center', padding: 12, fontSize: 14, background: '#E24B4A', borderColor: '#E24B4A' }}
                        onClick={checkOutNow} disabled={checkingIn}>
                        🚪 Check out
                      </button>
                      <p style={{ fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center', marginTop: 6 }}>
                        Checked in {new Date(activeCheckIn.attended_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{activeCheckIn.attendance_type === 'full_kit' ? ' — Full Kit' : ''}
                      </p>
                    </div>
                  ) : (
                    <>
                      <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                        {todaysSessions.length ? "Today's sessions" : 'No sessions scheduled today'}
                      </p>
                      {todaysSessions.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                          {todaysSessions.map(a => (
                            <div key={a.classes.id} className="neon-session-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)' }}>
                              <span>
                                <span style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>{a.classes.name}</span>
                                <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{a.classes.start_time?.slice(0, 5)}</span>
                              </span>
                              <button className="btn btn-sm btn-primary neon-chev neon-chev-green" onClick={() => { checkInNow('attended', a.classes.id); setCheckInDrawerOpen(false) }} disabled={checkingIn}>Check in</button>
                            </div>
                          ))}
                        </div>
                      )}
                      <button className="btn neon-chev neon-chev-silver" style={{ width: '100%', justifyContent: 'center', padding: 10, fontSize: 13 }}
                        onClick={() => { checkInNow('attended'); setCheckInDrawerOpen(false) }} disabled={checkingIn}>
                        {todaysSessions.length ? 'Check in (other session)' : '✅ Check in'}
                      </button>
                    </>
                  )}

                  {/* ⚖️ Weight check buttons removed -- the weigh-in comes up straight after Check in / Check out */}
                  {/* VO2 Max now comes from the wearable (confirm on Home, +1 point) */}
                  {/* 🧹 Sweep the sheds -- under the weigh-ins */}
                  <button type="button" className="btn" onClick={() => { setCheckInDrawerOpen(false); setTab('sweep') }}
                    style={{ width: '100%', justifyContent: 'center', gap: 8, padding: 11, fontSize: 14, marginTop: 16, borderColor: '#C0C4CC', color: '#C0C4CC' }}>
                    <NeonTileIcon name="Sweep the sheds" /> Sweep the sheds
                  </button>

                  {/* ❤️ Live heart rate + wearable connections (moved here from the Wearables page) */}
                  <div style={{ marginTop: 16 }}>
                    {/* Live heart rate from a Bluetooth strap (Polar H10) -- saved as an Other session on today's log */}
                    <LiveHeartRate live={live} age={(() => { const d = student?.members?.date_of_birth; if (!d) return null; const b = new Date(d), n = new Date(); return n.getFullYear() - b.getFullYear() - ((n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) ? 1 : 0) })()}
            onSave={async hr => { await saveHrSession(hr) }} />
                    {/* no wearable account connected -> a clear button to connect one (Whoop, Polar, Garmin...) */}
                    {!(wearableConnections || []).length && (
                      <button type="button" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: 11, fontSize: 14, marginBottom: 8 }}
                        onClick={() => { setCheckInDrawerOpen(false); setWearSettingsOpen(true); setTab('whoop') }}>⌚ Connect wearable</button>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{(wearableConnections || []).length ? `${(wearableConnections || []).length} connected` : 'Nothing connected'}</span>
                      <button type="button" className="btn btn-sm" title="Wearable connections" onClick={() => { setCheckInDrawerOpen(false); setWearSettingsOpen(true); setTab('whoop') }}>⚙</button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )
      })()}

      {showWeightCheckPrompt && (
        // sits at the top of the screen so the phone keyboard never covers it
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 200, padding: 'calc(16px + env(safe-area-inset-top, 0px)) 12px 12px', overflowY: 'auto' }}>
          <div className="card neon-checkin-drawer neon-weight-prompt" style={{ width: 320, padding: 20 }}>
            <h2 className="neon-drawer-title" style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
              {showWeightCheckPrompt === 'in' ? 'Weight check — check in' : 'Weight check — check out'}
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 14 }}>
              Enter your weight now, or skip if you'd rather not log it this time.
            </p>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: showWeightCheckPrompt === 'in' ? 10 : 16 }}>
              <input type="number" step="0.1" inputMode="decimal" autoFocus value={weightCheckValue} onChange={e => setWeightCheckValue(e.target.value)}
                placeholder="Weight" style={{ flex: 1 }} />
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>kg</span>
            </div>
            {/* 📷 scan the scales (optional): photo -> the weight is read off it and kept as proof */}
            <input ref={scaleCamRef} type="file" accept="image/*" capture="environment" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) scanScales(f) }} />
            <button type="button" className="btn" style={{ width: '100%', justifyContent: 'center', marginTop: -4, marginBottom: 6 }} disabled={scaleBusy} onClick={() => scaleCamRef.current?.click()}>
              {scaleBusy ? 'Reading the scales…' : scalePhoto ? '📷 Scan again' : '📷 Scan the scales'}
            </button>
            {scalePhoto && <img src={scalePhoto.preview} alt="Scales photo" style={{ width: '100%', maxHeight: 120, objectFit: 'contain', borderRadius: 8, marginBottom: 6, background: '#000' }} />}
            {scaleMsg ? <div style={{ fontSize: 12, color: scalePhoto ? 'var(--text-tertiary)' : '#EF9F27', fontWeight: scalePhoto ? 400 : 700, marginBottom: 10 }}>{scaleMsg}</div>
              : !scalePhoto && <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 10 }}>Type your weight, or 📷 scan the scales to fill it in (optional)</div>}
            {showWeightCheckPrompt === 'in' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, cursor: 'pointer', fontSize: 13 }}>
                <input type="checkbox" checked={fullKitChecked} onChange={e => setFullKitChecked(e.target.checked)} />
                Full kit?
              </label>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" style={{ flex: 1, justifyContent: 'center', color: 'var(--text-tertiary)' }} onClick={cancelCheckInPrompt} disabled={checkingIn}>
                Cancel
              </button>
              <button className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => submitWeightCheck(true)} disabled={checkingIn}>Skip</button>
              <button className="btn btn-primary" onClick={() => { if (!scalePhoto && !String(weightCheckValue || '').trim()) { setScaleMsg('Type your weight or 📷 scan the scales, then Save (or press Skip).'); return } if (scalePhoto) saveScalePhoto(); submitWeightCheck(false) }} disabled={checkingIn} style={{ flex: 1, justifyContent: 'center' }}>
                {checkingIn ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PDP ── */}
      {tab === 'pdp' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          <StatHeader label="PDP" icon="/logos/neon/pdp.png" />
          {!student ? <p style={{ color: 'var(--text-secondary)' }}>No student record linked.</p> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* 🏆 Winning ways / 🥋 Techniques / ⚠️ Losing ways -- what the coach has sent, plus the athlete's
                  own (they can add and remove their own; the coach's stay as the coach wrote them) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                {['winning_ways', 'winning_techniques'].map(key => {   // Losing ways removed (notes kept in the database)
                  const sec = PDP_SECTIONS.find(s => s.key === key)
                  const mine = (apData?.pdp_notes?.__athlete_added?.[key] || []).filter(t => (apData?.pdp_notes?.[key] || []).includes(t))
                  const coachItems = (shared[key] || []).filter(t => !mine.includes(t))
                  return <WwCard key={key} sec={sec} coachItems={coachItems} mine={mine}
                    onAdd={text => saveWw(key, text, true)} onRemove={text => saveWw(key, text, false)} />
                })}
              </div>

              {PDP_SCOPES.map(scope => {
                const notesSection = scope.notes ? PDP_SECTIONS.find(s => s.key === scope.notes) : null
                const maintainSection = PDP_SECTIONS.find(s => s.key === scope.maintain)
                const workOnSection = PDP_SECTIONS.find(s => s.key === scope.work_on)
                const toDoSection = PDP_SECTIONS.find(s => s.key === scope.to_do)
                const notesItems = notesSection ? (shared[notesSection.key] || []) : []
                const maintainItems = shared[maintainSection.key] || []
                const workOnItems = shared[workOnSection.key] || []
                const toDoItems = shared[toDoSection.key] || []
                if (!notesItems.length && !maintainItems.length && !workOnItems.length && !toDoItems.length) return null

                function toggleToDo(itemKey) {
                  setExpandedToDoItems(prev => {
                    const next = new Set(prev)
                    if (next.has(itemKey)) next.delete(itemKey)
                    else next.add(itemKey)
                    return next
                  })
                }

                // Shared "To do" panel content -- same list of to-do
                // items regardless of which specific Maintain/Work-on
                // note was pressed (there's no data link tying a
                // specific to-do to a specific note), but now it
                // renders inline directly beneath whichever note was
                // actually pressed, and toggles independently per note,
                // instead of one single panel shared/fixed for the
                // whole scope.
                function ToDoPanel({ itemKey }) {
                  const isActive = expandedToDoItems.has(itemKey)
                  return (
                    <div style={{ overflow: 'hidden', transition: 'max-height 0.35s ease, opacity 0.25s ease', maxHeight: isActive ? 3000 : 0, opacity: isActive ? 1 : 0 }}>
                      <div className="card" style={{ borderLeft: `3px solid ${toDoSection.colour}`, marginTop: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <h3 style={{ fontSize: 13, fontWeight: 600, color: toDoSection.colour, margin: 0 }}>{toDoSection.label}</h3>
                          <button onClick={() => toggleToDo(itemKey)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 12, fontFamily: 'var(--font-sans)' }}>✕ Close</button>
                        </div>
                        {toDoItems.length === 0 && (
                          <p style={{ fontSize: 12, color: 'var(--text-tertiary)', fontStyle: 'italic', margin: '0 0 8px' }}>Nothing here yet — add one below.</p>
                        )}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                          {toDoItems.map((item, i) => {
                            const existing = timetableEntry(toDoSection.key, item)
                            const isTimetableActive = athleteTimetableModal?.sectionKey === toDoSection.key && athleteTimetableModal?.item === item
                            return (
                              <HoldToDelete key={i} onDelete={() => removeAthletePdpItem(toDoSection.key, item)}>
                                <div style={{ background: toDoSection.colour + '15', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 10px' }}>
                                    <span style={{ color: toDoSection.colour, fontSize: 12 }}>{item}</span>
                                    {existing?.days?.length ? (
                                      <button onClick={() => setAthleteTimetableModal(isTimetableActive ? null : { sectionKey: toDoSection.key, item })}
                                        style={{ fontSize: 10, background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontWeight: 600, flexShrink: 0, textAlign: 'right', fontFamily: 'var(--font-sans)' }}>
                                        📅 {existing.days.map(d => d.slice(0, 3)).join('/')}{existing.time ? ` ${existing.time}` : ''}
                                        {formatScheduleMetric(existing.metric) && <><br />{formatScheduleMetric(existing.metric)}</>}
                                      </button>
                                    ) : (
                                      <button onClick={() => setAthleteTimetableModal(isTimetableActive ? null : { sectionKey: toDoSection.key, item })}
                                        style={{ fontSize: 10, background: 'none', border: 'none', color: toDoSection.colour, cursor: 'pointer', fontWeight: 600, flexShrink: 0, fontFamily: 'var(--font-sans)' }}>
                                        📅 Add to calendar
                                      </button>
                                    )}
                                  </div>
                                  <div style={{ overflow: 'hidden', transition: 'max-height 0.3s ease, opacity 0.2s ease', maxHeight: isTimetableActive ? 500 : 0, opacity: isTimetableActive ? 1 : 0 }}>
                                    <div style={{ padding: '4px 10px 12px' }}>
                                      {ScheduleWizardPanel()}
                                    </div>
                                  </div>
                                </div>
                              </HoldToDelete>
                            )
                          })}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input value={newToDoDrafts[scope.key] || ''} placeholder="Add your own to do…"
                            onChange={e => setNewToDoDrafts(d => ({ ...d, [scope.key]: e.target.value }))}
                            onKeyDown={e => {
                              if (e.key === 'Enter' && newToDoDrafts[scope.key]?.trim()) {
                                addAthleteToDoItem(toDoSection.key, newToDoDrafts[scope.key])
                                setNewToDoDrafts(d => ({ ...d, [scope.key]: '' }))
                              }
                            }}
                            style={{ flex: 1, fontSize: 13 }} />
                          <button className="btn btn-sm" disabled={!newToDoDrafts[scope.key]?.trim()}
                            onClick={() => {
                              addAthleteToDoItem(toDoSection.key, newToDoDrafts[scope.key])
                              setNewToDoDrafts(d => ({ ...d, [scope.key]: '' }))
                            }}>Add</button>
                        </div>
                      </div>
                    </div>
                  )
                }

                return (
                  <div key={scope.key} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {notesItems.length > 0 && (
                      <div className="card" style={{ borderLeft: `3px solid ${notesSection.colour}` }}>
                        <h3 style={{ fontSize: 13, fontWeight: 600, color: notesSection.colour, margin: '0 0 8px' }}>{notesSection.label}</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {notesItems.map((item, i) => (
                            <HoldToDelete key={i} onDelete={() => removeAthletePdpItem(notesSection.key, item)}>
                              <div style={{ background: notesSection.colour + '15', borderRadius: 'var(--radius)', padding: '6px 10px' }}>
                                <span style={{ color: notesSection.colour, fontSize: 12 }}>{item}</span>
                              </div>
                            </HoldToDelete>
                          ))}
                        </div>
                      </div>
                    )}

                    {maintainItems.length > 0 && (
                      <div className="card" style={{ borderLeft: `3px solid ${maintainSection.colour}` }}>
                        <h3 style={{ fontSize: 13, fontWeight: 600, color: maintainSection.colour, margin: '0 0 8px' }}>{maintainSection.label}</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {maintainItems.map((item, i) => (
                            <HoldToDelete key={i} onDelete={() => removeAthletePdpItem(maintainSection.key, item)}>
                              <div style={{ background: maintainSection.colour + '15', borderRadius: 'var(--radius)', padding: '6px 10px' }}>
                                <span style={{ color: maintainSection.colour, fontSize: 12 }}>{item}</span>
                              </div>
                            </HoldToDelete>
                          ))}
                        </div>
                      </div>
                    )}

                    {workOnItems.length > 0 && (
                      <div className="card" style={{ borderLeft: `3px solid ${workOnSection.colour}` }}>
                        <h3 style={{ fontSize: 13, fontWeight: 600, color: workOnSection.colour, margin: '0 0 8px' }}>{workOnSection.label}</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {workOnItems.map((item, i) => {
                            const itemKey = `${scope.key}:workon:${i}`
                            return (
                              <div key={i}>
                                <HoldToDelete onDelete={() => removeAthletePdpItem(workOnSection.key, item)}>
                                  <div onClick={() => toggleToDo(itemKey)}
                                    style={{ background: workOnSection.colour + '15', borderRadius: 'var(--radius)', padding: '6px 10px', cursor: 'pointer' }}>
                                    <span style={{ color: workOnSection.colour, fontSize: 12 }}>{item}</span>
                                  </div>
                                </HoldToDelete>
                                {ToDoPanel({ itemKey })}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}

              {/* Ready -- athlete's own competition-prep notes, written
                  by the athlete (coach can also view/edit from their
                  side), separate from the coach-authored PDP sections
                  above which are read-only for the athlete. */}
              <div className="card" style={{ borderLeft: '3px solid #E24B4A' }}>
                <h3 style={{ fontSize: 13, fontWeight: 600, color: '#E24B4A', margin: '0 0 10px' }}>🥊 Fight ready</h3>
                {[
                  { key: 'dayBefore', label: 'Day before', placeholder: 'e.g. early night, kit packed, weigh-in plan…' },
                  { key: 'morningPrep', label: 'Morning prep', placeholder: 'e.g. food, water, electrolytes…' },
                  { key: 'warmUpRoutine', label: 'Warm up routine', placeholder: 'e.g. your usual warm-up sequence…' },
                ].map(f => (
                  <div key={f.key} className="field" style={{ marginBottom: 10 }}>
                    <label>{f.label}</label>
                    <SavableField rows={2} defaultValue={apData?.pdp_notes?.ready?.[f.key]} placeholder={f.placeholder}
                      onSave={val => saveAthletePdpReadyField(f.key, val)}
                      inputStyle={{ padding: '8px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)' }} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Media ── */}
      {/* ── Sweep the Sheds -- athlete's own assigned tasks ── */}
      {tab === 'sweep' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          <div className="card" style={{ borderLeft: '3px solid #1D9E75', borderRadius: '0 var(--border-radius-lg) var(--border-radius-lg) 0' }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1D9E75', marginBottom: 12 }}>🧹 Sweep the Sheds</h3>
            {shedTasks.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No tasks assigned right now.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {shedTasks.map(t => (
                  <label key={t.id} style={{
                    display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px',
                    borderRadius: 'var(--radius)', background: t.completed ? '#1D9E7512' : 'var(--bg-secondary)',
                    border: '1px solid var(--border)', cursor: 'pointer',
                  }}>
                    <input type="checkbox" checked={t.completed} onChange={e => toggleShedTask(t.id, e.target.checked)} style={{ marginTop: 2 }} />
                    <span style={{ flex: 1 }}>
                      <span style={{ fontSize: 14, textDecoration: t.completed ? 'line-through' : 'none', color: t.completed ? 'var(--text-tertiary)' : 'var(--text)' }}>
                        {t.task_text}
                      </span>
                      {(athleteHousePoints.sweep_task ?? 5) > 0 && (
                        <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: t.completed ? 'var(--text-tertiary)' : '#1D9E75' }}>
                          {t.completed ? '✓ ' : ''}+{athleteHousePoints.sweep_task ?? 5}
                        </span>
                      )}
                      <span style={{ display: 'block', fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
                        Assigned {new Date(t.assigned_at).toLocaleDateString('en-GB')}
                        {t.completed && t.completed_at ? ` · Done ${new Date(t.completed_at).toLocaleDateString('en-GB')}` : ''}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Analysis ── */}

      {/* ── Leagues -- choose House League or Exercise Leagues ── */}
      {tab === 'f2fleague' && student && (
        <LeagueBoard embedded listMode student={student} onBack={() => setTab('home')} />
      )}

      {/* League: every board as compact cards (top 3 + you, tap for top 10), My standing, Live -- house points no longer shown to athletes */}
      {tab === 'leagues' && student && (
        <LeagueBoard embedded listMode student={student} onBack={goBackTab} />
      )}

      {/* ── Opponents (moved out from being an inline card on Home) ── */}
      {tab === 'opponents' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          <div className="card" style={{ borderLeft: '3px solid #E24B4A', borderRadius: '0 var(--border-radius-lg) var(--border-radius-lg) 0' }}>
            <h3 style={{ fontSize: 13, fontWeight: 600, color: '#E24B4A', marginBottom: 10 }}>🥊 Opponents</h3>
            {(() => {
              const opponentNames = [...new Set(opponentNotes.map(n => n.opponent_name))].sort()
              if (!opponentNames.length) return <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>No opponent notes yet.</p>
              return opponentNames.map(name => {
                const notes = opponentNotes.filter(n => n.opponent_name === name && (n.author_role === 'athlete' || n.is_shared))
                if (!notes.length) return null
                return (
                  <div key={name} style={{ marginBottom: 10 }}>
                    <p style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{name}</p>
                    {notes.map(n => (
                      <div key={n.id} style={{ padding: '5px 0', borderTop: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 10, fontWeight: 600, color: n.author_role === 'coach' ? '#666' : '#185FA5' }}>
                            {n.author_role === 'coach' ? '🧑‍🏫 Coach' : '🥋 You'} · {new Date(n.created_at).toLocaleDateString('en-GB')}
                          </span>
                          {n.author_role === 'athlete' && (
                            <button onClick={() => { setEditingOpponentNoteId(n.id); setOpponentNoteDraft(n.note_text) }} style={{ fontSize: 10, background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}>✎ Edit</button>
                          )}
                        </div>
                        {editingOpponentNoteId === n.id ? (
                          <div style={{ marginTop: 4 }}>
                            <textarea value={opponentNoteDraft} onChange={e => setOpponentNoteDraft(e.target.value)}
                              rows={6} style={{ width: '100%', fontSize: 15, padding: '10px 12px', resize: 'vertical', marginBottom: 4 }} />
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => updateOwnOpponentNote(n.id, opponentNoteDraft)}>Save</button>
                              <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setEditingOpponentNoteId(null)}>Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <p style={{ fontSize: 12, margin: '2px 0 0', whiteSpace: 'pre-line' }}>{n.note_text}</p>
                        )}
                        <MediaLinks links={n.media_links} canEdit={n.author_role === 'athlete'} colour="#E24B4A" studentId={student?.id} opponent={name} text={n.note_text} date={n.created_at}
                          onChange={async l => { setOpponentNotes(prev => prev.map(x => x.id === n.id ? { ...x, media_links: l } : x)); const { error } = await supabase.from('opponent_notes').update({ media_links: l }).eq('id', n.id); if (error) alert('Could not save the link: ' + error.message) }} />
                      </div>
                    ))}
                  </div>
                )
              })
            })()}
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <p style={{ fontSize: 11, fontWeight: 600, marginBottom: 6 }}>+ Add a note</p>
              <input value={newOpponentName} onChange={e => setNewOpponentName(e.target.value)} placeholder="Opponent name"
                style={{ width: '100%', fontSize: 12, marginBottom: 6 }} />
              <OpponentQuickNoteForm onSave={text => { addOwnOpponentNote(newOpponentName, text); setNewOpponentName('') }} disabled={!newOpponentName.trim()} />
            </div>
          </div>
        </div>
      )}

      {tab === 'media' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          {/* 🎥 My session footage (moved here from Home) */}
          <MySessionFootage memberId={student?.member_id || null} notes={myNotesLog} viewerName={`${student?.members?.first_name || ''} ${student?.members?.last_name || ''}`.trim() || null} />
          {/* 📸 Library photos shared with this athlete (only them in it), view only */}
          <MyPhotos studentId={student?.id} />
          {/* 🥊 fight footage the coach shared (moved here from Home) */}
          <AthleteFightFootage studentId={student?.id} noStudy />
          {/* 📚 Study videos (Media > Study from the coach) -- press to show */}
          <button type="button" className="card" onClick={() => setPickDraft(d => ({ ...d, 'media:study': !d['media:study'] }))}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: 16, marginBottom: 12, cursor: 'pointer', textAlign: 'left', color: 'var(--text)', fontSize: 16, fontWeight: 700 }}>
            <span style={{ fontSize: 20 }}>📚</span><span style={{ flex: 1 }}>Study videos</span><span style={{ color: 'var(--text-tertiary)', fontSize: 14 }}>{pickDraft['media:study'] ? '▲' : '▼'}</span>
          </button>
          {pickDraft['media:study'] && <AthleteFightFootage studentId={student?.id} onlyStudy title="📚 Study videos" />}
          <div className="card" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Media files</h2>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 14 }}>Upload your own photos, videos, and documents here.</p>
            {uploadsBlocked ? (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', padding: '12px 0' }}>Uploading photos, videos and files isn't available for athletes under 18.</p>
            ) : (
            <div style={{ border: '2px dashed var(--border-strong)', borderRadius: 'var(--radius)', padding: '28px 20px', textAlign: 'center', color: 'var(--text-secondary)', marginBottom: 12 }}>
              <div style={{ fontSize: 28, marginBottom: 8 }}>📁</div>
              <p style={{ fontSize: 13, marginBottom: 8 }}>Tap to upload</p>
              <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Photos, videos, PDFs — max 50MB per file</p>
              <input type="file" multiple accept="image/*,video/*,.pdf" style={{ display: 'none' }} id="my-file-upload"
                onChange={async e => {
                  if (!student) return
                  const files = Array.from(e.target.files)
                  for (const file of files) {
                    const path = `athletes/${student.id}/${Date.now()}-${file.name}`
                    const { error } = await supabase.storage.from('athlete-media').upload(path, file)
                    if (!error) {
                      const { data: urlData } = supabase.storage.from('athlete-media').getPublicUrl(path)
                      const existing = apData?.media_files || []
                      const updated = [...existing, { name: file.name, url: urlData.publicUrl, type: file.type, uploaded_at: new Date().toISOString() }]
                      await supabase.from('athlete_profiles').upsert({ student_id: student.id, media_files: updated }, { onConflict: 'student_id' })
                      setApData(p => ({ ...(p || {}), media_files: updated }))
                    }
                  }
                }} />
              <label htmlFor="my-file-upload" className="btn btn-primary" style={{ display: 'inline-flex', marginTop: 10, cursor: 'pointer' }}>Choose files</label>
            </div>
            )}
            {apData?.media_files?.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
                {apData.media_files.map((f, i) => (
                  <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden', background: 'var(--bg-secondary)' }}>
                    {f.type?.startsWith('image') ? (
                      <img src={f.url} alt={f.name} style={{ width: '100%', height: 80, objectFit: 'cover', display: 'block' }} />
                    ) : (
                      <div style={{ height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>
                        {f.type?.includes('video') ? '🎥' : '📄'}
                      </div>
                    )}
                    <div style={{ padding: '6px 8px' }}>
                      <div style={{ fontSize: 10, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
                      <a href={f.url} target="_blank" rel="noreferrer" style={{ fontSize: 10, color: '#185fa5' }}>View</a>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-tertiary)', textAlign: 'center', padding: '16px 0' }}>No media files yet</p>
            )}
          </div>
        </div>
      )}

      {/* ── Notes ── */}
      {tab === 'notes' && (
        <div>
          {/* 🥊 Opponents (moved here from the home tiles) */}
          <button type="button" className="btn" onClick={() => setTab('opponents')}
            style={{ width: '100%', justifyContent: 'center', gap: 8, padding: 11, fontSize: 14, marginBottom: 12, borderColor: '#FF2A2A', color: '#FF2A2A' }}>
            🥊 Opponents
          </button>
          {pendingNoteDelete && (
            <div style={{
              position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 300,
              background: 'var(--text)', color: 'var(--bg)', fontSize: 13,
              padding: '9px 10px 9px 18px', borderRadius: 20, boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
              display: 'flex', alignItems: 'center', gap: 12,
            }}>
              Note deleted
              <button onClick={undoDeleteNote} style={{ background: 'none', border: 'none', color: 'var(--bg)', fontWeight: 700, cursor: 'pointer', fontSize: 13, padding: '4px 10px' }}>
                Undo
              </button>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <button onClick={goBackTab} className="btn btn-sm">← Back</button>
            <button type="button" className="btn btn-sm" aria-expanded={showTrainingTips} onClick={() => setShowTrainingTips(v => !v)}
              style={{ marginLeft: 'auto', border: '1px solid #E6B800', color: '#E6B800', fontWeight: 700 }}>💡 Training tips {showTrainingTips ? '▲' : '▼'}</button>
          </div>
          {showTrainingTips && (
            <div className="card" style={{ marginBottom: 12, border: '1px solid #E6B800', background: '#E6B8000F' }}>
              <div style={{ fontSize: 11, letterSpacing: 1, color: '#E6B800', fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>Training tip {TRAINING_TIPS.length > 1 ? `${(tipIdx % TRAINING_TIPS.length) + 1} of ${TRAINING_TIPS.length}` : ''}</div>
              <div style={{ fontSize: 15, lineHeight: 1.5 }}>{TRAINING_TIPS[tipIdx % TRAINING_TIPS.length]}</div>
              {TRAINING_TIPS.length > 1 && <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setTipIdx(i => i + 1)}>Next tip ▶</button>}
            </div>
          )}
          <div className="card" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Log a note</h2>
            <textarea value={newNoteText} onChange={e => setNewNoteText(e.target.value)}
              onFocus={() => setShowFullscreenNoteComposer(true)} onClick={() => setShowFullscreenNoteComposer(true)}
              placeholder="Write a note for yourself…" rows={3} readOnly
              style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)', resize: 'vertical', marginBottom: 8, cursor: 'pointer' }} />
            {/* Written notes on paper: snap a photo of the page and save it as a note (18+ only) */}
            {!uploadsBlocked && <div style={{ display: 'flex', gap: 8 }}>
              <input type="file" accept="image/*" capture="environment" id="note-scan-input" style={{ display: 'none' }}
                onChange={e => { if (!e.target.files?.[0]) return; handleNoteMediaSelect(e); e.target.value = ''; setShowFullscreenNoteComposer(true) }} />
              <label htmlFor="note-scan-input" className="btn btn-sm" style={{ cursor: 'pointer', flex: 1, justifyContent: 'center' }}>📷 Scan written notes</label>
              <input type="file" accept="image/*" id="note-scan-upload-input" style={{ display: 'none' }}
                onChange={e => { if (!e.target.files?.[0]) return; handleNoteMediaSelect(e); e.target.value = ''; setShowFullscreenNoteComposer(true) }} />
              <label htmlFor="note-scan-upload-input" className="btn btn-sm" style={{ cursor: 'pointer', flex: 1, justifyContent: 'center' }}>🖼️ Upload photo</label>
            </div>}
          </div>
          {myNotesLog.length === 0 ? (
            <div className="empty-state"><h3>No notes yet</h3></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* 🔍 search all my notes -- every word typed must appear in the note */}
              <input type="search" value={myNoteSearch} onChange={e => setMyNoteSearch(e.target.value)} placeholder="🔍 Search my notes…" aria-label="Search my notes"
                style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14 }} />
              {myNoteSearch.trim() && <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{myNotesLog.filter(n => myNoteMatches(n, myNoteSearch)).length} note{myNotesLog.filter(n => myNoteMatches(n, myNoteSearch)).length === 1 ? '' : 's'} match "{myNoteSearch.trim()}"</div>}
              {(myNoteSearch.trim() ? myNotesLog.filter(n => myNoteMatches(n, myNoteSearch)) : [...myNotesLog.filter(n => !isCompletedPdp(n)), ...(showDonePdpNotes ? myNotesLog.filter(isCompletedPdp) : [])]).map((note, ni, arr) => {
                const match = detectNoteCategory(note.note_text)
                const firstPdp = isCompletedPdp(note) && (ni === 0 || !isCompletedPdp(arr[ni - 1]))
                return (
                <div key={note.id} style={{ display: 'contents' }}>
                {firstPdp && <div style={{ fontSize: 12, fontWeight: 700, color: '#1D9E75', margin: '6px 0 -2px' }}>✅ Completed PDP tasks</div>}
                <div className="card" onClick={() => { setOpenNoteId(note.id); setOpenNoteDraft(note.note_text); openNoteMedia(note.media_storage_path) }} style={{ cursor: 'pointer', ...doneCardStyle(note) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <DoneTick note={note} onChange={u => setMyNotesLog(prev => prev.map(x => x.id === u.id ? u : x))} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4 }}>
                        {new Date(note.logged_at).toLocaleDateString('en-GB')} · {new Date(note.logged_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      {/* collapsed: just the first line (tap the note to read / edit it in full) */}
                      <div style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{String(note.note_text || '').split('\n')[0] || '(photo note)'}</div>
                      {note.media_storage_path && (
                        <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{note.media_type === 'video' ? '🎬 Video attached' : '📷 Photo attached'}</span>
                      )}
                      {note.session_date && <span style={{ display: 'block', fontSize: 11, color: '#E6B800', marginTop: 2 }}>📎 {note.session_label || 'Session'} · {fmtSessDay(note.session_date)}</span>}
                      {note.media_links?.length > 0 && <span style={{ display: 'block', fontSize: 11, color: '#E6B800', marginTop: 2 }}>🎬 {note.media_links.length} video{note.media_links.length === 1 ? '' : 's'} linked</span>}
                    </div>
                    <button onClick={e => { e.stopPropagation(); deleteNote(note.id) }} title="Delete note"
                      style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</button>
                  </div>
                  {match && (
                    <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        💡 Looks like a {match.label} entry
                      </span>
                      <button className="btn btn-sm" style={{ flexShrink: 0 }}
                        onClick={() => sendNoteToCategory(match, note.note_text)}>
                        Send to {match.label}
                      </button>
                    </div>
                  )}
                </div>
                </div>
                )
              })}
              {myNotesLog.some(isCompletedPdp) && (
                <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setShowDonePdpNotes(v => !v)}>
                  {showDonePdpNotes ? 'Hide completed PDP tasks ▲' : `✅ Completed PDP tasks (${myNotesLog.filter(isCompletedPdp).length}) ▼`}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {showFullscreenNoteComposer && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg)', zIndex: 200, display: 'flex', flexDirection: 'column', padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <button onClick={() => setShowFullscreenNoteComposer(false)} className="btn btn-sm">← Back</button>
            <h2 style={{ fontSize: 15, fontWeight: 600 }}>Write a note</h2>
            <button type="button" className="btn btn-sm" onClick={() => setNoteSessionPick(p => !p)}
              style={{ marginLeft: 'auto', border: `1px solid ${noteSession ? '#E6B800' : 'var(--border-strong)'}`, color: noteSession ? '#E6B800' : undefined, fontWeight: 700 }}>
              📎 {noteSession ? 'Change session' : 'Attach to session'}
            </button>
          </div>
          {noteSession && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: '8px 12px', borderRadius: 'var(--radius)', border: '1px solid #E6B800', background: '#E6B80014', fontSize: 14 }}>
              <span style={{ flex: 1 }}>📎 <b>{noteSession.label}</b> · {fmtSessDay(noteSession.date)}</span>
              <button type="button" aria-label="Remove session" onClick={() => setNoteSession(null)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
          )}
          <div style={{ marginBottom: 10 }}>
            <MediaLinks links={noteMedia} onChange={setNoteMedia} studentId={student?.id} text={newNoteText} date={noteSession?.date || new Date().toISOString()} />
          </div>
          {noteSessionPick && (
            <div style={{ maxHeight: '45vh', overflowY: 'auto', marginBottom: 10, padding: 8, borderRadius: 'var(--radius)', border: '1px solid var(--border-strong)', background: 'var(--bg-secondary)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 4px 8px' }}>Pick the session this note is about (last 3 weeks)</div>
              {(() => { const list = recentSessionsForNotes(); return list.length ? list.map(x => (
                <button key={x.date + (x.classId || '')} type="button" onClick={() => { setNoteSession({ date: x.date, classId: x.classId, label: x.label }); setNoteSessionPick(false) }}
                  style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 8, minHeight: 44, padding: '8px 10px', marginBottom: 4, borderRadius: 8, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', fontSize: 14, color: 'var(--text)',
                    border: `1px solid ${noteSession?.date === x.date && noteSession?.classId === x.classId ? '#E6B800' : 'var(--border)'}`, background: 'var(--bg)' }}>
                  <span style={{ width: 92, color: 'var(--text-secondary)', fontSize: 13 }}>{fmtSessDay(x.date)}</span>
                  <span style={{ flex: 1, fontWeight: 600 }}>{x.label}{x.time ? ` · ${x.time}` : ''}</span>
                  {x.attended && <span style={{ fontSize: 11, color: '#1D9E75' }}>✓ attended</span>}
                </button>
              )) : <div style={{ fontSize: 13, color: 'var(--text-tertiary)', padding: 6 }}>No sessions in the last 3 weeks.</div> })()}
            </div>
          )}
          <textarea autoFocus value={newNoteText} onChange={e => setNewNoteText(e.target.value)}
            placeholder={pendingNoteMedia ? 'Add a title or summary (optional)…' : 'Write a note for yourself…'}
            style={{ flex: 1, width: '100%', padding: 14, border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 15, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)', resize: 'none', marginBottom: 14 }} />

          {pendingNoteMedia && (
            <div style={{ position: 'relative', marginBottom: 14 }}>
              {pendingNoteMedia.type === 'video' ? (
                <video src={pendingNoteMedia.previewUrl} controls style={{ width: '100%', maxHeight: 200, borderRadius: 'var(--radius)' }} />
              ) : (
                <img src={pendingNoteMedia.previewUrl} alt="" style={{ width: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 'var(--radius)' }} />
              )}
              <button onClick={clearPendingNoteMedia} style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,0.6)', color: '#fff', border: 'none', borderRadius: '50%', width: 28, height: 28, cursor: 'pointer' }}>✕</button>
            </div>
          )}

          {!uploadsBlocked && <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input type="file" accept="image/*,video/*" capture="environment" onChange={handleNoteMediaSelect} style={{ display: 'none' }} id="note-camera-input" />
            <label htmlFor="note-camera-input" className="btn btn-sm" style={{ cursor: 'pointer', flex: 1, justifyContent: 'center' }}>📷 Take photo/video</label>
            <input type="file" accept="image/*,video/*" onChange={handleNoteMediaSelect} style={{ display: 'none' }} id="note-gallery-input" />
            <label htmlFor="note-gallery-input" className="btn btn-sm" style={{ cursor: 'pointer', flex: 1, justifyContent: 'center' }}>🖼️ Upload</label>
          </div>}

          <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={(!newNoteText.trim() && !pendingNoteMedia) || savingNote}
            onClick={async () => { await addNote(); setShowFullscreenNoteComposer(false) }}>
            {savingNote ? (uploadingNoteMedia ? 'Uploading…' : 'Saving…') : '+ Log note'}
          </button>
        </div>
      )}

      {openNoteId && (() => {
        const note = myNotesLog.find(n => n.id === openNoteId)
        if (!note) return null
        return (
          <div style={{ position: 'fixed', inset: 0, background: 'var(--bg)', zIndex: 200, display: 'flex', flexDirection: 'column', padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <button onClick={() => { setOpenNoteId(null); setOpenNoteMediaUrl(null) }} className="btn btn-sm">← Back</button>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>{new Date(note.logged_at).toLocaleDateString('en-GB')}</h2>
            </div>
            <textarea autoFocus value={openNoteDraft} onChange={e => setOpenNoteDraft(e.target.value)}
              style={{ flex: 1, width: '100%', padding: 14, border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 15, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)', resize: 'none', marginBottom: 14 }} />
            {note.media_storage_path && (
              openNoteMediaUrl ? (
                note.media_type === 'video' ? (
                  <video src={openNoteMediaUrl} controls style={{ width: '100%', maxHeight: 240, borderRadius: 'var(--radius)', marginBottom: 14 }} />
                ) : (
                  <img src={openNoteMediaUrl} alt="" style={{ width: '100%', maxHeight: 240, objectFit: 'contain', borderRadius: 'var(--radius)', marginBottom: 14 }} />
                )
              ) : (
                <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 14 }}>Loading attachment…</p>
              )
            )}
            <div style={{ marginBottom: 12 }}>
              <MediaLinks links={note.media_links} canEdit={note.author_role !== 'coach'} studentId={student?.id} text={openNoteDraft || note.note_text} date={note.session_date || note.logged_at}
                onChange={async l => { setMyNotesLog(prev => prev.map(x => x.id === note.id ? { ...x, media_links: l } : x)); const { error } = await supabase.from('athlete_notes_log').update({ media_links: l }).eq('id', note.id); if (error) alert('Could not save the link: ' + error.message) }} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => { setOpenNoteId(null); setOpenNoteMediaUrl(null) }}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={!openNoteDraft.trim() || savingNote}
                onClick={() => updateNote(note.id, openNoteDraft)}>
                {savingNote ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        )
      })()}

      {/* ── MTP (read-only summary — dedicated form will be integrated better later) ── */}
      {tab === 'tpt' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          {/* 📝 complete an MTP form yourself (same forms the coaches use; saved to your own record) */}
          {(() => {
            const boxer = student?.discipline === 'KRBA'
            const forms = [['/kickboxing-tpt?self=1', '🥋 Kickboxing MTP form'], ['/boxing-tpt?self=1', '🥊 Boxing MTP form']]
            if (boxer) forms.reverse()
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                {forms.map(([href, label], i) => (
                  <a key={href} href={href} className={i === 0 ? 'btn btn-primary' : 'btn'} style={{ justifyContent: 'center', padding: 12, fontSize: 14, textDecoration: 'none' }}>📝 {label}</a>
                ))}
              </div>
            )
          })()}
          {tptData.kickboxing.length === 0 && tptData.boxing.length === 0 ? (
            <div className="empty-state"><h3>No MTP assessments yet</h3><p>Fill one in above, or your coach will log one after an assessment</p></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {tptData.kickboxing[0] && (
                <div className="card">
                  <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>🥋 Kickboxing — {new Date(tptData.kickboxing[0].assessed_at).toLocaleDateString('en-GB')}</h3>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {tptData.kickboxing[0].weight_kg != null && `Weight: ${tptData.kickboxing[0].weight_kg}kg`}
                  </p>
                </div>
              )}
              {tptData.boxing[0] && (
                <div className="card">
                  <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>🥊 Boxing — {new Date(tptData.boxing[0].assessed_at).toLocaleDateString('en-GB')}</h3>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Assessment logged</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Whoop ── */}
      {tab === 'whoop' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>


          {/* Live heart rate + the connections ⚙ moved into the Check in menu (under Sweep the sheds) */}
          <div style={{ display: wearSettingsOpen ? 'flex' : 'none', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            {enabledProviders().map(p => {
              const conn = wearableConnections.find(c => c.provider === p.key)
              return (
                <div key={p.key} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, borderLeft: `3px solid ${p.colour}` }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}><AppEmoji e={p.icon} /> {p.label}</div>
                    {conn ? (
                      <div style={{ fontSize: 11, color: conn.status === 'needs_reauth' ? '#E24B4A' : '#1D9E75' }}>
                        {conn.status === 'needs_reauth' ? '⚠️ Needs reconnecting' : '✓ Connected'}
                        {conn.last_sync_at && <span style={{ color: 'var(--text-tertiary)' }}> · synced {new Date(conn.last_sync_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{p.blurb}</div>
                    )}
                    {conn?.body_data && (conn.body_data.weight_kg || conn.body_data.height_cm || conn.body_data.max_heart_rate) && (
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {conn.body_data.weight_kg ? `${conn.body_data.weight_kg}kg` : ''}{conn.body_data.height_cm ? ` · ${conn.body_data.height_cm}cm` : ''}{conn.body_data.max_heart_rate ? ` · max HR ${conn.body_data.max_heart_rate}` : ''}
                      </div>
                    )}
                  </div>
                  {p.kind === 'health_connect' ? (
                    !healthConnect.isAndroidApp() ? (
                      <span style={{ fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'right', maxWidth: 130 }}>{p.appOnlyNote}</span>
                    ) : (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className={conn ? 'btn btn-sm' : 'btn btn-primary btn-sm'} disabled={hcBusy} onClick={async () => {
                          setHcBusy(true)
                          try {
                            const avail = await healthConnect.isAvailable()
                            if (!avail.available) { alert(avail.status === 'update_required' ? 'Please update Health Connect from the Play Store, then try again.' : 'Health Connect isn\'t available on this phone. Install "Health Connect" from the Play Store (or check Settings → Health Connect) and try again.'); return }
                            const r = conn ? await healthConnect.sync({ days: 30 }) : await healthConnect.connect()
                            flashSaved(`📱 Synced ${r.days} days · ${r.workouts} workouts`)
                            loadConnections(student.id).then(setWearableConnections); loadDaily(student.id).then(setWearableDaily); loadWorkouts(student.id).then(setWhoopSessions)
                          } catch (err) { alert('Health Connect: ' + err.message) }
                          finally { setHcBusy(false) }
                        }}>{hcBusy ? 'Working…' : conn ? 'Sync now' : 'Connect →'}</button>
                        {conn && <button className="btn btn-sm" disabled={hcBusy} onClick={async () => {
                          if (!confirm(`Disconnect ${p.label}? Past data will stay, but new data will stop coming in.`)) return
                          await disconnectWearable(student.id, p.key); healthConnect.forget()
                          setWearableConnections(cs => cs.filter(c => c.provider !== p.key))
                        }}>Disconnect</button>}
                      </div>
                    )
                  ) : p.kind === 'ingest' ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className={conn ? 'btn btn-sm' : 'btn btn-primary btn-sm'} onClick={async () => {
                        try { const code = await getOrCreateLinkCode(p.key); setWearableSetup({ provider: p.key, code }); loadConnections(student.id).then(setWearableConnections) }
                        catch (err) { alert('Could not create your link code: ' + err.message) }
                      }}>{conn ? 'Set-up guide' : 'Set up →'}</button>
                      {conn && <button className="btn btn-sm" onClick={async () => {
                        if (!confirm(`Disconnect ${p.label}? Past data will stay. Your phone will stop being able to send new data until you set it up again.`)) return
                        await disconnectWearable(student.id, p.key)
                        setWearableConnections(cs => cs.filter(c => c.provider !== p.key))
                      }}>Disconnect</button>}
                    </div>
                  ) : conn && conn.status !== 'needs_reauth' ? (
                    <button className="btn btn-sm" onClick={async () => {
                      if (!confirm(`Disconnect ${p.label}? Past data will stay, but new data will stop coming in.`)) return
                      await disconnectWearable(student.id, p.key)
                      setWearableConnections(cs => cs.filter(c => c.provider !== p.key))
                    }}>Disconnect</button>
                  ) : (
                    <button className="btn btn-primary btn-sm" onClick={() => { window.location.href = p.connectUrl(student.id) }}>
                      {conn ? 'Reconnect' : 'Connect →'}
                    </button>
                  )}
                </div>
              )
            })}
            <p style={{ fontSize: 11, color: 'var(--text-tertiary)', padding: '0 4px' }}>
              More devices (Fitbit, Garmin, Oura) are on the way. Data appears shortly after each workout or sleep is processed — not live.
            </p>
          </div>

          {wearableSetup && (() => {
            const p = PROVIDERS[wearableSetup.provider]
            const code = wearableSetup.code
            const copy = async (text, what) => { try { await navigator.clipboard.writeText(text); flashSaved(`✓ ${what} copied`) } catch { prompt(`Copy this ${what}:`, text) } }
            return (
              <div onClick={() => setWearableSetup(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 250, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                <div className="card" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: 'calc(var(--kc-vh, 1vh) * 88)', overflowY: 'auto', borderRadius: '16px 16px 0 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}><AppEmoji e={p.icon} /> Set up {p.label}</h3>
                    <button className="btn btn-sm" onClick={() => setWearableSetup(null)}>✕</button>
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
                    {p.label} can't be linked with a login like Whoop — your phone has to send the data to the app. This takes about 5 minutes, once.
                  </p>
                  <div style={{ background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', padding: 10, marginBottom: 10 }}>
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Your private link code (don't share it)</div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <code style={{ fontSize: 12, wordBreak: 'break-all', flex: 1 }}>{code}</code>
                      <button className="btn btn-sm" onClick={() => copy(code, 'link code')}>Copy</button>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 6 }}>Send-to address</div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <code style={{ fontSize: 11, wordBreak: 'break-all', flex: 1 }}>{INGEST_URL}</code>
                      <button className="btn btn-sm" onClick={() => copy(INGEST_URL, 'address')}>Copy</button>
                    </div>
                  </div>
                  {wearableSetup.provider === 'apple_health' && (
                    <ol style={{ fontSize: 13, lineHeight: 1.6, paddingLeft: 20, margin: 0 }}>
                      <li>Open the <b>Shortcuts</b> app on your iPhone and tap <b>+</b> to make a new shortcut. Name it <b>KR Health Sync</b>.</li>
                      <li>Add the action <b>Find Health Samples</b>: Type <b>Steps</b>, Start Date <b>is today</b>. Then add <b>Calculate Statistics</b> → <b>Sum</b> of the samples. Rename the result <b>Steps</b> (tap the variable → Rename).</li>
                      <li>Add another <b>Find Health Samples</b>: Type <b>Sleep Analysis</b>, value <b>is Asleep</b>, Start Date <b>is in the last 1 day</b>. Add <b>Calculate Statistics</b> → <b>Sum</b> → rename it <b>SleepMinutes</b>.</li>
                      <li>Add <b>Find Health Samples</b>: Type <b>Resting Heart Rate</b>, Start Date <b>is today</b>, Limit <b>1</b>. Rename it <b>RestHR</b>.</li>
                      <li>Add <b>Dictionary</b> with these text keys: <b>token</b> = your link code above · <b>steps</b> = Steps · <b>sleep_minutes</b> = SleepMinutes · <b>resting_heart_rate</b> = RestHR · <b>vo2max</b> = VO2 Max.</li>
                      <li>Add <b>Get Contents of URL</b>: paste the send-to address above, Method <b>POST</b>, Request Body <b>JSON</b>, and choose the Dictionary as the body.</li>
                      <li>Tap ▶ once to test — allow Health access when asked. Then come back here: your steps should appear under Time outdoors within a minute.</li>
                      <li>Make it automatic: Shortcuts → <b>Automation</b> → <b>+</b> → <b>Time of Day</b> (e.g. 9:00am, daily) → run <b>KR Health Sync</b>, and turn <b>off</b> "Ask Before Running".</li>
                    </ol>
                  )}
                  <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 10 }}>
                    Only the totals you choose are sent (steps, sleep, resting heart rate). Nothing else from Health leaves your phone.
                  </p>
                </div>
              </div>
            )
          })()}

          {/* Live in the gym, heart rate vs team, last 7 days and session results moved to the results page (under MTP) */}
        </div>
      )}

      {/* ── Reports ── */}
      {tab === 'reports' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          {/* Results (was 'Reports'): all F2F results graphs + entries, then coach reports below */}
          <button type="button" className="btn btn-sm" onClick={() => setTab('fit2fight')} style={{ marginBottom: 12, marginLeft: 8 }}>🕸️ Performance overview</button>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>{sessions.length} sessions</p>
          {sessions.length === 0 ? (
            <div className="empty-state"><h3>No sessions yet</h3></div>
          ) : (
            <>
              {(() => {
                const sorted = [...sessions].sort((a,b) => new Date(a.session_date) - new Date(b.session_date))
                // Which specific metric each graph section corresponds
                // to, so the results list below always matches whichever
                // graph is currently displayed -- same order as the
                // GRAPH_SECTIONS list further down.
                const GRAPH_SECTION_KEYS = ['all', 'weight', 'watt_bike', 'running', 'bleep', 'grip', 'circuit', 'bodyweight', 'techniques', 'other']
                const GRAPH_SECTION_LABELS = ['All entries', 'Weight', 'Watt bike', 'Running', 'Bleep test', 'Grip test', 'Fixed load circuit', 'Bodyweight', 'Techniques', 'Other']
                function sessionMatchesGraphSection(s, key) {
                  switch (key) {
                    case 'all':        return true
                    case 'weight':     return !!(s.weight_before || s.weight_after)
                    case 'watt_bike':  return !!s.watt_bike
                    case 'running':    return !!s.running
                    case 'bleep':      return !!(s.test && Object.keys(s.test).some(k => k.toLowerCase().includes('bleep')))
                    case 'grip':       return !!(s.test && Object.keys(s.test).some(k => k.toLowerCase().includes('grip')))
                    case 'circuit':    return !!(s.test && Object.keys(s.test).some(k => k.toLowerCase().includes('fixed load circuit')))
                    case 'bodyweight': return !!s.bodyweight
                    case 'techniques': return Array.isArray(s.techniques?.sets) && s.techniques.sets.length > 0
                    // Anything logged that doesn't fit the named
                    // categories above -- Stretch flows, SnC, Other
                    // session, or a custom test name.
                    case 'other': {
                      const hasOtherPhysical = !!(s.stretch_flows || s.snc || s.other_session)
                      const hasOtherTest = !!(s.test && Object.keys(s.test).some(k => {
                        const kl = k.toLowerCase()
                        return !kl.includes('bleep') && !kl.includes('grip') && !kl.includes('fixed load circuit')
                      }))
                      return hasOtherPhysical || hasOtherTest
                    }
                    default:           return true
                  }
                }
                // Every entry matching this metric is kept -- a session
                // holding several metrics still shows up under each one
                // it genuinely has data for, nothing is ever dropped.
                const resultsListFiltered = sorted.filter(s => sessionMatchesGraphSection(s, GRAPH_SECTION_KEYS[resultsGraphSection])).reverse()
                const weightData = sorted.filter(s => s.weight_before || s.weight_after)
                const wattData = sorted.flatMap(s => toEntries(s.watt_bike)
                  .filter(e => Array.isArray(e.sets) && e.sets.length > 0)
                  .map(e => ({ id: s.id, session_date: s.session_date, watt_bike: e })))
                const runData = sorted.flatMap(s => toEntries(s.running)
                  .filter(e => Array.isArray(e.sets) && e.sets.length > 0)
                  .map(e => ({ id: s.id, session_date: s.session_date, running: e })))

                function LineChart({ data, lines, height=160, title, unit='' }) {
                  const [hidden, setHidden] = useState({})
                  const [chartPopup, setChartPopup] = useState(null)
                  const pressTimer = useRef(null)
                  const heldRef = useRef(false)
                  if (!data.length) return (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>{title}</div>
                      <div style={{
                        height, borderRadius: 'var(--radius)', border: '1px dashed var(--border-strong)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-secondary)',
                      }}>
                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: 0 }}>No data yet — log a session to see this graph fill in</p>
                      </div>
                    </div>
                  )
                  const visibleLines = lines.filter(l => !hidden[l.key])
                  const allVals = visibleLines.flatMap(l => data.map(d => d[l.key]).filter(v => v != null))
                  if (!allVals.length && visibleLines.length) return (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>{title}</div>
                      <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
                        {lines.map(l => <button key={l.key} onClick={() => setHidden(h => ({...h, [l.key]: !h[l.key]}))}
                          style={{ display:'flex', alignItems:'center', gap:6, padding:'6px 12px', borderRadius:20, border:`2px solid ${l.colour}`,
                            background: hidden[l.key] ? 'transparent' : l.colour+'25', cursor:'pointer', fontFamily:'var(--font-sans)',
                            opacity: hidden[l.key] ? 0.4 : 1 }}>
                          <div style={{ width:16, height:3, background: hidden[l.key] ? '#ccc' : l.colour, borderRadius:2 }}/>
                          <span style={{ fontSize:13, fontWeight:600, color: hidden[l.key] ? 'var(--text-tertiary)' : l.colour }}>{l.label}</span>
                        </button>)}
                      </div>
                    </div>
                  )
                  const minV = allVals.length ? Math.min(...allVals) * 0.95 : 0
                  const maxV = allVals.length ? Math.max(...allVals) * 1.05 : 100
                  const w = 500, h = height, pad = { t:20, r:20, b:30, l:45 }
                  const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b
                  const x = i => pad.l + (i / (data.length - 1 || 1)) * iw
                  const y = v => pad.t + ih - ((v - minV) / (maxV - minV || 1)) * ih
                  return (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>{title}</div>
                      <div className="hscroll-area" style={{ overflowX: 'auto' }}>
                        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', minWidth: 280, height: 'auto' }}>
                          {[0,0.25,0.5,0.75,1].map((t,i) => {
                            const yv = pad.t + ih * (1-t)
                            const val = (minV + (maxV-minV)*t).toFixed(1)
                            return <g key={i}>
                              <line x1={pad.l} x2={pad.l+iw} y1={yv} y2={yv} stroke="var(--border)" strokeWidth="0.5"/>
                              <text x={pad.l-4} y={yv+4} textAnchor="end" fontSize="9" fill="var(--text-tertiary)">{val}{unit}</text>
                            </g>
                          })}
                          {data.map((d,i) => (i % Math.max(1, Math.floor(data.length/5)) === 0) && (
                            <text key={i} x={x(i)} y={h-6} textAnchor="middle" fontSize="8" fill="var(--text-tertiary)">
                              {new Date(d.session_date).toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}
                            </text>
                          ))}
                          {lines.map(line => {
                            if (hidden[line.key]) return null
                            const pts = data.map((d,i) => d[line.key] != null ? `${x(i)},${y(d[line.key])}` : null).filter(Boolean)
                            if (pts.length < 1) return null
                            return <g key={line.key}>
                              {pts.length >= 2 && <polyline points={pts.join(' ')} fill="none" stroke={line.colour} strokeWidth="2" strokeLinejoin="round"/>}
                              {data.map((d,i) => d[line.key] != null && (
                                <g key={i}>
                                  <circle cx={x(i)} cy={y(d[line.key])} r="4" fill={line.colour} stroke="var(--bg)" strokeWidth="1.5" style={{ cursor: 'pointer', touchAction: 'none' }}
                                    onMouseEnter={() => setChartPopup({ x: x(i), y: y(d[line.key]), label: new Date(d.session_date).toLocaleDateString('en-GB'), value: `${d[line.key]}${unit}` })}
                                    onMouseLeave={() => setChartPopup(null)}
                                    onPointerDown={() => {
                                      heldRef.current = false
                                      pressTimer.current = setTimeout(() => {
                                        heldRef.current = true
                                        setChartPopup({ x: x(i), y: y(d[line.key]), label: new Date(d.session_date).toLocaleDateString('en-GB'), value: `${d[line.key]}${unit}` })
                                      }, 400)
                                    }}
                                    onPointerUp={() => {
                                      clearTimeout(pressTimer.current)
                                      if (heldRef.current) { setChartPopup(null); return }
                                      if (d.id == null) return
                                      const el = document.getElementById(`my-f2f-entry-${d.id}`)
                                      if (!el) return
                                      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                                      setHighlightedMyEntryId(d.id)
                                      setTimeout(() => setHighlightedMyEntryId(cur => cur === d.id ? null : cur), 2000)
                                    }}
                                    onPointerLeave={() => clearTimeout(pressTimer.current)}
                                  />
                                </g>
                              ))}
                            </g>
                          })}
                          {chartPopup && (
                            <g>
                              <rect x={chartPopup.x - 45} y={chartPopup.y - 38} width="90" height="30" rx="6" fill="var(--text)" opacity="0.9" />
                              <text x={chartPopup.x} y={chartPopup.y - 24} textAnchor="middle" fontSize="9" fill="var(--bg)">{chartPopup.label}</text>
                              <text x={chartPopup.x} y={chartPopup.y - 12} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--bg)">{chartPopup.value}</text>
                            </g>
                          )}
                        </svg>
                      </div>
                      <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginTop:10 }}>
                        {lines.map(l => (
                          <button key={l.key} onClick={() => setHidden(h => ({...h, [l.key]: !h[l.key]}))}
                            style={{ display:'flex', alignItems:'center', gap:6, padding:'6px 14px', borderRadius:20,
                              border:`2px solid ${l.colour}`, background: hidden[l.key] ? 'transparent' : l.colour+'20',
                              cursor:'pointer', fontFamily:'var(--font-sans)', opacity: hidden[l.key] ? 0.45 : 1,
                              transition:'opacity 0.15s' }}>
                            <div style={{ width:18, height:3, background: hidden[l.key] ? '#999' : l.colour, borderRadius:2 }}/>
                            <span style={{ fontSize:13, fontWeight:700, color: hidden[l.key] ? 'var(--text-tertiary)' : l.colour }}>{l.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                }

                const GRAPH_SECTIONS = [
                  { key: 'all', label: '📋 All entries' },
                  { key: 'weight', label: '⚖️ Weight' },
                  { key: 'watt_bike', label: '🚴 Watt bike' },
                  { key: 'running', label: '🏃 Running' },
                  { key: 'bleep', label: '🏃 Bleep test' },
                  { key: 'grip', label: '✊ Grip test' },
                  { key: 'circuit', label: '⭕ Fixed load circuit' },
                  { key: 'bodyweight', label: '💪 Bodyweight' },
                  { key: 'techniques', label: '🥋 Techniques' },
                  { key: 'other', label: '📦 Other' },
                ]
                function cycleGraphSection(direction) {
                  setResultsGraphSection(s => (s + direction + GRAPH_SECTIONS.length) % GRAPH_SECTIONS.length)
                }

                return (
                  <>
                    <div
                      onTouchStart={e => { resultsGraphSwipeStart.current = e.touches[0].clientX }}
                      onTouchEnd={e => {
                        if (resultsGraphSwipeStart.current == null) return
                        const delta = e.changedTouches[0].clientX - resultsGraphSwipeStart.current
                        if (Math.abs(delta) > 50) cycleGraphSection(delta < 0 ? 1 : -1)
                        resultsGraphSwipeStart.current = null
                      }}
                      style={{ marginBottom: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <button className="btn btn-sm" onClick={() => cycleGraphSection(-1)}>◀</button>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{GRAPH_SECTIONS[resultsGraphSection].label}</span>
                        <button className="btn btn-sm" onClick={() => cycleGraphSection(1)}>▶</button>
                      </div>
                    </div>

                    {resultsGraphSection === 0 && (
                      <div className="card" style={{ marginBottom: 12 }}>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                          📋 Every entry you've logged, regardless of category — use the ◀▶ arrows to jump to a specific category instead.
                        </p>
                      </div>
                    )}
                    {resultsGraphSection === 1 && (weightData.length > 1 ? (
                      <div className="card" style={{ marginBottom: 12, position: 'relative' }}>
                        <LineChart
                          data={weightData.map(s => ({ id: s.id, session_date: s.session_date, before: s.weight_before, after: s.weight_after }))}
                          lines={[
                            { key: 'before', label: 'Before', colour: '#378ADD' },
                            { key: 'after',  label: 'After',  colour: '#1D9E75' },
                          ]}
                          title="⚖️ Weight over time"
                          unit="kg"
                        />
                      </div>
                    ) : (
                      <div className="card" style={{ marginBottom: 12, textAlign: 'center', padding: 24 }}>
                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: 0 }}>No weight data yet — log a session to see this graph fill in</p>
                      </div>
                    ))}

                    <div style={{ display: resultsGraphSection === 2 ? 'block' : 'none' }}>
                    {(() => {
                      const SET_COLOURS = ['#E24B4A','#378ADD','#1D9E75','#EF9F27','#8B5CF6','#EC4899','#06B6D4','#84CC16','#F97316','#A855F7','#14B8A6','#EAB308']
                      const wattTypes = [...new Set(wattData.map(s => normalizeIntervalMode(s.watt_bike?.interval_mode || s.watt_bike?.type)).filter(Boolean))]
                      const filteredWatt = wattChartFilter === 'all' ? wattData : wattData.filter(s => normalizeIntervalMode(s.watt_bike?.interval_mode || s.watt_bike?.type) === wattChartFilter)
                      const maxSets = Math.max(1, ...filteredWatt.map(s => s.watt_bike?.sets?.length || 0))
                      const setLines = Array.from({length: maxSets}, (_,i) => ({
                        key: `set${i}`, label: `Set ${i+1}`, colour: SET_COLOURS[i % SET_COLOURS.length]
                      }))
                      const chartData = filteredWatt.map(s => {
                        const obj = { id: s.id, session_date: s.session_date }
                        ;(s.watt_bike?.sets || []).forEach((v,i) => { obj[`set${i}`] = (v && typeof v === 'object') ? v.wattage : v })
                        return obj
                      })
                      return (
                        <div className="card" style={{ marginBottom: 12, position: 'relative' }}>
                          {wattTypes.length > 1 && (
                            <div className="field" style={{ marginBottom: 10, maxWidth: 220 }}>
                              <label style={{ fontSize: 11 }}>Show</label>
                              <select value={wattChartFilter} onChange={e => setWattChartFilter(e.target.value)} style={{ fontSize: 12, padding: '5px 8px' }}>
                                <option value="all">All types</option>
                                {wattTypes.map(t => <option key={t} value={t}>{formatIntervalLabel(t)}</option>)}
                              </select>
                            </div>
                          )}
                          {chartData.length > 1
                            ? <LineChart data={chartData} lines={setLines} title="🚴 Watt bike — each set over time" unit="W" />
                            : <LineChart data={[]} lines={setLines} title="🚴 Watt bike — each set over time" unit="W" />}
                        </div>
                      )
                    })()}
                    </div>

                    <div style={{ display: resultsGraphSection === 3 ? 'block' : 'none' }}>
                    {(() => {
                      const SET_COLOURS = ['#E24B4A','#378ADD','#1D9E75','#EF9F27','#8B5CF6','#EC4899','#06B6D4','#84CC16']
                      // Run types as pills; sprints / distance runs = TIME (lower is better), interval runs = DISTANCE (higher is better)
                      const typeKey = e => `${e.category || 'Running'}::${e.test || ''}`
                      const typeLabel = k => { const [c, t] = k.split('::'); const short = { 'Timed Distance Run': 'Distance run', 'Timed Sprints': 'Sprint', 'Interval': 'Interval' }[c] || c; return t ? `${short} · ${shortInterval(t)}` : short }
                      const isDist = k => /^Interval::|distance over time|track distance/i.test(k)
                      const toSec = v => { if (v == null || v === '') return null; if (typeof v === 'object') v = v.value ?? v.time ?? null; const t = String(v).trim().toLowerCase(); if (/km|bpm|\bm\b/.test(t)) return null
                        let m; if ((m = t.match(/^(\d+):(\d{1,2}):(\d{1,2})/))) return +m[1] * 3600 + +m[2] * 60 + +m[3]
                        if ((m = t.match(/^(\d+):(\d{1,2}(?:\.\d+)?)/))) return +m[1] * 60 + +m[2]
                        if ((m = t.match(/^([\d.]+)\s*min/))) return +m[1] * 60
                        if ((m = t.match(/^([\d.]+)\s*s/))) return +m[1]
                        const n = parseFloat(t); return isNaN(n) ? null : n }
                      const toKm = v => { if (v == null || v === '') return null; if (typeof v === 'object') v = v.distance ?? v.value ?? null; const t = String(v).trim().toLowerCase(); const n = parseFloat(t); if (isNaN(n)) return null; return /\bm\b/.test(t) && !/km/.test(t) ? n / 1000 : n }
                      const types = [...new Set(runData.map(r => typeKey(r.running)))].filter(k => runData.some(r => typeKey(r.running) === k && (r.running.sets || []).some(v => (isDist(k) ? toKm(v) : toSec(v)) != null)))
                      const cur = types.includes(runChartFilter) ? runChartFilter : types[0]
                      const dist = cur ? isDist(cur) : false
                      const rows = runData.filter(r => typeKey(r.running) === cur)
                      const maxSets = Math.max(1, ...rows.map(r => r.running.sets?.length || 0))
                      const allSec = dist ? [] : rows.flatMap(r => (r.running.sets || []).map(toSec)).filter(v => v != null)
                      const inMin = !dist && Math.max(0, ...allSec) > 300
                      const val = v => dist ? toKm(v) : (toSec(v) == null ? null : inMin ? Math.round(toSec(v) / 6) / 10 : toSec(v))
                      const setLines = Array.from({ length: maxSets }, (_, i) => ({ key: `set${i}`, label: maxSets > 1 ? `Attempt ${i + 1}` : (dist ? 'Distance' : 'Time'), colour: SET_COLOURS[i % SET_COLOURS.length] }))
                      const chartData = rows.map(r => { const o = { id: r.id, session_date: r.session_date }; (r.running.sets || []).forEach((v, i) => { o[`set${i}`] = val(v) }); return o })
                      const best = (() => { const vs = chartData.flatMap(o => setLines.map(l => o[l.key])).filter(v => v != null); return vs.length ? (dist ? Math.max(...vs) : Math.min(...vs)) : null })()
                      return (
                        <div className="card" style={{ marginBottom: 12, position: 'relative' }}>
                          {types.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                              {types.map(k => <button key={k} type="button" onClick={() => setRunChartFilter(k)} className="btn btn-sm" style={{ fontSize: 11, borderRadius: 14, background: k === cur ? '#1D9E75' : undefined, color: k === cur ? '#fff' : undefined, borderColor: k === cur ? '#1D9E75' : undefined }}>{typeLabel(k)}</button>)}
                            </div>
                          )}
                          {cur && <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4 }}>{dist ? 'Distance covered — higher is better' : 'Time — lower is better'}{best != null ? ` · best ${best}${dist ? ' km' : inMin ? ' min' : ' sec'}` : ''}</div>}
                          <LineChart data={chartData.length > 1 ? chartData : []} lines={setLines} title={cur ? `🏃 ${typeLabel(cur)}` : '🏃 Running'} unit={dist ? 'km' : inMin ? 'min' : 'sec'} />
                        </div>
                      )
                    })()}
                    </div>

                    <div style={{ display: resultsGraphSection === 4 ? 'block' : 'none' }}>
                    {(() => {
                      const bleepData = sorted.filter(s => s.test && Object.keys(s.test).some(k => k.toLowerCase().includes('bleep')))
                        .map(s => {
                          const entry = Object.entries(s.test).find(([k]) => k.toLowerCase().includes('bleep'))
                          return { id: s.id, session_date: s.session_date, level: entry ? parseFloat(entry[1]) : null }
                        }).filter(s => s.level != null)
                      return (
                        <div className="card" style={{ marginBottom: 12, position: 'relative' }}>
                          <LineChart data={bleepData} lines={[{ key: 'level', label: 'Bleep test', colour: '#1D9E75' }]} title="🏃 Bleep test over time" unit="" />
                        </div>
                      )
                    })()}
                    </div>

                    <div style={{ display: resultsGraphSection === 5 ? 'block' : 'none' }}>
                    {(() => {
                      const gripData = sorted.filter(s => s.test && Object.keys(s.test).some(k => k.toLowerCase().includes('grip')))
                        .map(s => {
                          const left = Object.entries(s.test).find(([k]) => k.toLowerCase().includes('left') && k.toLowerCase().includes('grip'))
                          const right = Object.entries(s.test).find(([k]) => k.toLowerCase().includes('right') && k.toLowerCase().includes('grip'))
                          return { id: s.id, session_date: s.session_date, left: left ? parseFloat(left[1]) : null, right: right ? parseFloat(right[1]) : null }
                        }).filter(s => s.left != null || s.right != null)
                      return (
                        <div className="card" style={{ marginBottom: 12, position: 'relative' }}>
                          <LineChart data={gripData} lines={[{ key: 'left', label: 'Grip left', colour: '#378ADD' }, { key: 'right', label: 'Grip right', colour: '#E24B4A' }]} title="✊ Grip test over time" unit="kg" />
                        </div>
                      )
                    })()}
                    </div>

                    <div style={{ display: resultsGraphSection === 6 ? 'block' : 'none' }}>
                    {(() => {
                      const circuitData = sorted.filter(s => s.test && Object.keys(s.test).some(k => k.toLowerCase().includes('fixed load circuit')))
                        .map(s => {
                          const entry = Object.entries(s.test).find(([k]) => k.toLowerCase().includes('fixed load circuit'))
                          return { id: s.id, session_date: s.session_date, value: entry ? parseFloat(entry[1]) : null }
                        }).filter(s => s.value != null)
                      return (
                        <div className="card" style={{ marginBottom: 12, position: 'relative' }}>
                          <LineChart data={circuitData} lines={[{ key: 'value', label: 'Fixed load circuit', colour: '#854F0B' }]} title="⭕ Fixed load circuit over time" unit="" />
                        </div>
                      )
                    })()}
                    </div>

                    <div style={{ display: resultsGraphSection === 7 ? 'block' : 'none' }}>
                    {(() => {
                      const bwData = sorted.flatMap(s => toEntries(s.bodyweight)
                        .filter(e => Array.isArray(e.sets) && e.sets.length > 0)
                        .map(e => ({ id: s.id, session_date: s.session_date, bodyweight: e })))
                      const bwTypes = [...new Set(bwData.map(s => s.bodyweight?.type).filter(Boolean))]
                      const filteredBw = bwChartFilter === 'all' ? bwData : bwData.filter(s => s.bodyweight?.type === bwChartFilter)
                      const maxSets = Math.max(1, ...filteredBw.map(s => s.bodyweight?.sets?.length || 0))
                      const SET_COLOURS = ['#1D9E75','#378ADD','#E24B4A','#EF9F27','#8B5CF6','#EC4899']
                      const setLines = Array.from({length: maxSets}, (_,i) => ({ key: `set${i}`, label: `Set ${i+1}`, colour: SET_COLOURS[i % SET_COLOURS.length] }))
                      const chartData = filteredBw.map(s => {
                        const obj = { id: s.id, session_date: s.session_date }
                        ;(s.bodyweight?.sets || []).forEach((v,i) => { obj[`set${i}`] = parseFloat(v) })
                        return obj
                      })
                      return (
                        <div className="card" style={{ marginBottom: 12, position: 'relative' }}>
                          {bwTypes.length > 1 && (
                            <div className="field" style={{ marginBottom: 10, maxWidth: 220 }}>
                              <label style={{ fontSize: 11 }}>Show</label>
                              <select value={bwChartFilter} onChange={e => setBwChartFilter(e.target.value)} style={{ fontSize: 12, padding: '5px 8px' }}>
                                <option value="all">All exercises</option>
                                {bwTypes.map(t => <option key={t} value={t}>{t}</option>)}
                              </select>
                            </div>
                          )}
                          <LineChart data={chartData} lines={setLines} title="💪 Bodyweight — reps over time" unit=" reps" />
                        </div>
                      )
                    })()}
                    </div>

                    <div style={{ display: resultsGraphSection === 8 ? 'block' : 'none' }}>
                    {(() => {
                      const techData = sorted.filter(s => Array.isArray(s.techniques?.sets) && s.techniques.sets.length > 0)
                      const techTypes = [...new Set(techData.map(s => s.techniques?.type).filter(Boolean))]
                      const filteredTech = techChartFilter === 'all' ? techData : techData.filter(s => s.techniques?.type === techChartFilter)
                      const maxSets = Math.max(1, ...filteredTech.map(s => s.techniques?.sets?.length || 0))
                      const SET_COLOURS = ['#E24B4A','#378ADD','#1D9E75','#EF9F27','#8B5CF6','#EC4899']
                      const setLines = Array.from({length: maxSets}, (_,i) => ({ key: `set${i}`, label: `Set ${i+1}`, colour: SET_COLOURS[i % SET_COLOURS.length] }))
                      const chartData = filteredTech.map(s => {
                        const obj = { id: s.id, session_date: s.session_date }
                        ;(s.techniques?.sets || []).forEach((v,i) => { obj[`set${i}`] = parseFloat(v) })
                        return obj
                      })
                      return (
                        <div className="card" style={{ marginBottom: 12, position: 'relative' }}>
                          {techTypes.length > 1 && (
                            <div className="field" style={{ marginBottom: 10, maxWidth: 220 }}>
                              <label style={{ fontSize: 11 }}>Show</label>
                              <select value={techChartFilter} onChange={e => setTechChartFilter(e.target.value)} style={{ fontSize: 12, padding: '5px 8px' }}>
                                <option value="all">All techniques</option>
                                {techTypes.map(t => <option key={t} value={t}>{t}</option>)}
                              </select>
                            </div>
                          )}
                          <LineChart data={chartData} lines={setLines} title="🥋 Techniques — reps over time" unit=" reps" />
                        </div>
                      )
                    })()}
                    </div>

                    <div style={{ display: resultsGraphSection === 9 ? 'block' : 'none' }}>
                      <div className="card" style={{ marginBottom: 12 }}>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                          📦 Anything logged that doesn't fit the named categories — Stretch flows, SnC, Other session, or a custom test name. See the list below.
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {resultsListFiltered.length} {GRAPH_SECTION_LABELS[resultsGraphSection]} result{resultsListFiltered.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {resultsListFiltered.length === 0 ? (
                      <div className="empty-state"><p>No {GRAPH_SECTION_LABELS[resultsGraphSection]} results yet</p></div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {resultsListFiltered.map((s, i) => {
                          const change = s.weight_before && s.weight_after
                            ? (parseFloat(s.weight_after) - parseFloat(s.weight_before)).toFixed(1) : null
                          return (
                            <div key={i} id={`my-f2f-entry-${s.id}`} className="card" style={{
                              borderLeft: '3px solid #378ADD',
                              outline: highlightedMyEntryId === s.id ? '2px solid #EF9F27' : 'none',
                              transition: 'outline 0.3s',
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <span style={{ fontWeight: 600, fontSize: 13 }}>{new Date(s.session_date).toLocaleDateString('en-GB')}</span>
                                {(s.weight_before || s.weight_after) && (
                                  <div style={{ display: 'flex', gap: 10, fontSize: 12 }}>
                                    {s.weight_before && <span>⚖️ Before: <strong>{s.weight_before}kg</strong></span>}
                                    {s.weight_after && <span>After: <strong>{s.weight_after}kg</strong></span>}
                                    {change && <span style={{ fontWeight: 700, color: change < 0 ? '#1d9e75' : '#a32d2d' }}>{change > 0 ? '+' : ''}{change}kg</span>}
                                  </div>
                                )}
                              </div>
                              {s.running && toEntries(s.running).map((e, ei) => (
                                <p key={ei} style={{ fontSize: 12, margin: '4px 0' }}>
                                  {e.mode === 'suicide' ? `🏃 ${e.test || 'Suicides'} · best ${Math.max(...(e.sets || [0]))} m line · ${e.total_m ?? (e.sets || []).reduce((t, x) => t + suicideMetres(Number(x)), 0)} m total (${(e.sets || []).length} reps)` : <>🏃 {e.category || e.test || 'Running'}{(e.sets?.length) ? `: ${e.sets.map(v => { if (!v || typeof v !== 'object') return v; if (v.isRest) return 'rest'; return v.value ?? v.wattage }).join(', ')}` : ' logged'}</>}
                                </p>
                              ))}
                              {s.watt_bike && toEntries(s.watt_bike).map((e, ei) => (
                                <p key={ei} style={{ fontSize: 12, margin: '4px 0' }}>
                                  🚴 {formatIntervalLabel(normalizeIntervalMode(e.interval_mode || e.type)) || 'Watt bike'}{(e.sets?.length) ? `: ${e.sets.map(v => (v && typeof v === 'object') ? v.wattage : v).join(', ')}W` : ' logged'}
                                </p>
                              ))}
                              {s.bodyweight && toEntries(s.bodyweight).map((e, ei) => (
                                <p key={ei} style={{ fontSize: 12, margin: '4px 0' }}>
                                  💪 {e.type || 'Bodyweight'}{(e.sets?.length) ? `: ${e.sets.map(v => (v && typeof v === 'object') ? v.wattage : v).join(', ')}` : ' logged'}
                                </p>
                              ))}
                              {s.techniques && (
                                <p style={{ fontSize: 12, margin: '4px 0' }}>
                                  🥋 {s.techniques.type || 'Techniques'}{(s.techniques.sets?.length) ? `: ${s.techniques.sets.join(', ')} reps` : ' logged'}
                                </p>
                              )}
                              {Array.isArray(s.stretch_flows) && s.stretch_flows.some(Boolean) && (
                                <p style={{ fontSize: 12, margin: '4px 0' }}>🧘 Stretch flows: {s.stretch_flows.filter(Boolean).join(', ')}</p>
                              )}
                              {s.snc && toEntries(s.snc).map((e, ei) => (
                                <p key={ei} style={{ fontSize: 12, margin: '4px 0' }}>
                                  🏋️ {e.routine || 'SnC'}{(e.sets?.length) ? `: ${e.sets.join(', ')}` : ' logged'}
                                </p>
                              ))}
                              {s.other_session && toEntries(s.other_session).map((e, ei) => (
                                <p key={ei} style={{ fontSize: 12, margin: '4px 0' }}>
                                  📦 {e.type || 'Other session'}{(e.sets?.length) ? `: ${e.sets.join(', ')}` : ' logged'}
                                </p>
                              ))}
                              {s.test && Object.entries(s.test).map(([k, v]) => (
                                <p key={k} style={{ fontSize: 12, margin: '4px 0' }}>📊 {k}: <strong>{v}</strong></p>
                              ))}
                              {s.notes && <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '6px 0 0', fontStyle: 'italic' }}>{s.notes}</p>}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </>
                )
              })()}
            </>
          )}
          <h2 style={{ fontSize: 15, fontWeight: 600, margin: '20px 0 10px' }}>📄 Coach reports</h2>
          {myReports.length === 0 ? (
            <div className="empty-state"><h3>No coach reports yet</h3><p>Reports your coach sends will appear here</p></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {myReports.map(r => {
                const d = r.report_data
                const expanded = expandedReportId === r.id
                return (
                  <div key={r.id} className="card" style={{ cursor: 'pointer' }} onClick={() => setExpandedReportId(expanded ? null : r.id)}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>
                          {new Date(r.date_from).toLocaleDateString('en-GB')} – {new Date(r.date_to).toLocaleDateString('en-GB')}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Sent {new Date(r.sent_at).toLocaleDateString('en-GB')}</div>
                      </div>
                      <span style={{ fontSize: 12, color: colour }}>{expanded ? '▲ Hide' : '▼ View'}</span>
                    </div>
                    {expanded && (
                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8, marginBottom: 12 }}>
                          {[
                            { label: 'Total points', value: d.points?.total ?? 0, colour: colour },
                            { label: 'Class champ', value: `🏆 ${d.points?.champ ?? 0}x`, colour: '#EF9F27' },
                            { label: 'Sessions', value: d.sessions?.length ?? 0, colour: '#378ADD' },
                            { label: 'Weight change', value: d.weightChange ? `${d.weightChange > 0 ? '+' : ''}${d.weightChange}kg` : '—', colour: '#1D9E75' },
                          ].map(stat => (
                            <div key={stat.label} style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                              <div style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>{stat.label}</div>
                              <div style={{ fontSize: 16, fontWeight: 700, color: stat.colour }}>{stat.value}</div>
                            </div>
                          ))}
                        </div>
                        {d.points?.log?.length > 0 && (
                          <div style={{ marginBottom: 12 }}>
                            <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Points log ({d.points.log.length} entries)</p>
                            {d.points.log.slice(0, 10).map((p, i) => (
                              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '3px 0', borderBottom: '1px solid var(--border)' }}>
                                <span>{p.point_type}</span>
                                <span style={{ color: 'var(--text-tertiary)' }}>+{p.points_awarded} · {new Date(p.awarded_at).toLocaleDateString('en-GB')}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {(d.tptBox?.[0] || d.tptKb?.[0]) && (
                          <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>MTP assessments are included in this report's underlying data — view your MTP tab on the admin profile page for the full breakdown.</p>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Analysis ── */}
      {/* ── Fit II Fight ── */}
      {tab === 'fit2fight' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          <StatHeader label="Results" icon="/logos/neon/results.svg" />
          <div style={{ marginBottom: 14 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{sessions.length} sessions</p>
          </div>

          {student && (() => {
            const fromStr = radarDateFrom < SOFT_LAUNCH_DATE ? SOFT_LAUNCH_DATE : radarDateFrom, toStr = radarDateTo

            // Attendance % -- a clean, straightforward version (does not
            // replicate the exact-key/holiday-fallback logic the main
            // Attendance card uses, so this number may differ slightly
            // from that card if class changes/holidays are involved).
            const scheduledDaysInRange = new Set()
            assignedClasses.forEach(a => {
              if (specialFlagOf(a.classes)) return   // PTs / Leader registers counted separately
              const jsDays = DAY_TO_JS_DAYS[a.classes?.day_of_week] || []
              if (!jsDays.length) return
              const cursor = new Date(fromStr + 'T00:00:00')
              const end = new Date(toStr + 'T00:00:00')
              while (cursor <= end) {
                if (jsDays.includes(cursor.getDay()) && !isDateOnHoliday(cursor.toISOString().split('T')[0], holidays, [a.classes?.id], student.id)) {
                  scheduledDaysInRange.add(cursor.toISOString().split('T')[0])
                }
                cursor.setDate(cursor.getDate() + 1)
              }
            })
            const attendedDaysInRange = new Set(
              attendanceData.filter(a => a.session_date >= fromStr && a.session_date <= toStr && a.attendance_type !== 'absent' && a.attendance_type !== 'excused' && !specialClasses.some(c => c.id === a.class_id)).map(a => a.session_date)
            )
            const attendancePct = scheduledDaysInRange.size ? Math.round((attendedDaysInRange.size / scheduledDaysInRange.size) * 100) : null

            // F2F Results % -- combines every section-level and question-level
            // target set for this athlete (reusing the exact same logic that
            // powers the "X/Y" badges shown on each section elsewhere).
            let f2fDone = 0, f2fTarget = 0
            ;['physical', 'technique', 'tactical', 'mentality', 'wellbeing', 'test'].forEach(sectionKey => {
              const p = getSectionProgress(sectionKey)
              if (p) { f2fDone += p.done; f2fTarget += p.target }
            })
            const f2fPct = f2fTarget > 0 ? Math.round((f2fDone / f2fTarget) * 100) : null

            // PDP % -- uses the genuine "completed" flag on each scheduled
            // timetable item (coaches tick items off in the Weekly Timetable).
            const pdpEntriesInRange = PDP_TIMETABLE_SECTION_KEYS.flatMap(sectionKey =>
              Object.values((apData?.pdp_notes || {})[`__timetable_${sectionKey}`] || {})
            ).filter(e => e?.date >= fromStr && e?.date <= toStr)
            const pdpCompleted = pdpEntriesInRange.filter(e => e.completed)
            const pdpPct = pdpEntriesInRange.length ? Math.round((pdpCompleted.length / pdpEntriesInRange.length) * 100) : null

            // MTP % -- athlete's latest assessment vs the coach-set team
            // benchmark. Boxing (KRBA) and kickboxing (KR) each have their
            // own benchmark and field set, with direction-aware ratios
            // (some kickboxing fields like run times are "lower is
            // better", so those get an inverted ratio rather than being
            // averaged the wrong way round).
            // Uses the athlete's newest MTP of either form. With a coach benchmark for that form: score vs benchmark;
            // without one (e.g. no Kickboxing benchmark yet, or a PKA athlete): the form's own score out of 10.
            let ttpPct = null
            {
              const kb = tptData.kickboxing?.[0], bx = tptData.boxing?.[0]
              const useBx = bx && (!kb || String(bx.assessed_at) >= String(kb.assessed_at))
              const latest = useBx ? bx : kb
              const fields = useBx ? MTP_BENCHMARK_FIELDS : KB_MTP_FIELDS
              const bench = useBx ? ttpBenchmark : ttpBenchmarkKB
              if (latest && bench) {
                const ratios = fields.filter(f => latest[f] != null && bench[f] != null && bench[f] > 0 && latest[f] > 0)
                  .map(f => !useBx && KB_LOWER_IS_BETTER.includes(f) ? bench[f] / latest[f] : latest[f] / bench[f])
                if (ratios.length) ttpPct = Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100)
              }
              if (latest && ttpPct == null) {
                const vals = Object.entries(latest).filter(([k, v]) => typeof v === 'number' && v >= 0 && v <= 10 && !/(_kg|_cm|_s|_secs|time|count|reps)$/i.test(k)).map(([, v]) => v)
                if (vals.length) ttpPct = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10)
              }
            }

            const axes = [
              { label: 'Attendance', value: attendancePct, colour: '#378ADD' },
              { label: 'F2F Results', value: f2fPct, colour: '#EF9F27' },
              { label: 'PDP', value: pdpPct, colour: '#1D9E75' },
              { label: 'MTP', value: ttpPct, colour: '#E24B4A' },   // always shown -- 'No data' until a form is done; tap it to complete one
            ]

            // Breakdown data for each axis, shown when that axis is clicked.
            const SECTION_LABELS = { physical: 'Physical', technique: 'Technique', tactical: 'Tactical', mentality: 'Mentality', wellbeing: 'Foundation', test: 'Test' }
            const f2fBreakdown = ['physical', 'technique', 'tactical', 'mentality', 'wellbeing', 'test'].map(sectionKey => {
              const p = getSectionProgress(sectionKey)
              return { key: sectionKey, label: SECTION_LABELS[sectionKey], done: p?.done || 0, target: p?.target || 0, pct: p?.target ? Math.round((p.done / p.target) * 100) : null }
            }).filter(s => s.target > 0)

            const attendanceBreakdown = [...scheduledDaysInRange].sort().map(d => ({ date: d, attended: attendedDaysInRange.has(d) }))

            let ttpBreakdown = []
            if (student.discipline === 'KRBA' && ttpBenchmark && tptData.boxing?.[0]) {
              const latest = tptData.boxing[0]
              ttpBreakdown = MTP_BENCHMARK_FIELDS
                .filter(f => latest[f] != null && ttpBenchmark[f] != null && ttpBenchmark[f] > 0)
                .map(f => ({ key: f, label: f.replace(/_/g, ' '), value: latest[f], target: ttpBenchmark[f], pct: Math.round((latest[f] / ttpBenchmark[f]) * 100) }))
                .sort((a, b) => a.pct - b.pct)
            } else if (student.is_kr && ttpBenchmarkKB && tptData.kickboxing?.[0]) {
              const latest = tptData.kickboxing[0]
              ttpBreakdown = KB_MTP_FIELDS
                .filter(f => latest[f] != null && ttpBenchmarkKB[f] != null && ttpBenchmarkKB[f] > 0 && latest[f] > 0)
                .map(f => ({
                  key: f, label: f.replace(/_/g, ' '), value: latest[f], target: ttpBenchmarkKB[f],
                  pct: Math.round((KB_LOWER_IS_BETTER.includes(f) ? ttpBenchmarkKB[f] / latest[f] : latest[f] / ttpBenchmarkKB[f]) * 100),
                }))
                .sort((a, b) => a.pct - b.pct)
            }

            return (
              <div className="card" style={{ marginBottom: 14 }}>
                <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>🕸️ Performance Overview</h2>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>From</label>
                  <input type="date" value={radarDateFrom} min={SOFT_LAUNCH_DATE} onChange={e => {
                    const v = e.target.value < SOFT_LAUNCH_DATE ? SOFT_LAUNCH_DATE : e.target.value
                    setRadarDateFrom(v)
                  }} style={{ fontSize: 12 }} />
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>To</label>
                  <input type="date" value={radarDateTo} onChange={e => setRadarDateTo(e.target.value)} style={{ fontSize: 12 }} />
                </div>
                <RadarChart axes={axes} onAxisClick={label => setRadarDrilldown(d => d === label ? null : label)} activeLabel={radarDrilldown} />
                <p style={{ fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center', marginTop: -4, marginBottom: 8 }}>Tap an axis label to see the numbers behind it</p>

                {radarDrilldown === 'Attendance' && (
                  <div style={{ marginTop: 8, marginBottom: 8 }}>
                    <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Attendance — {attendedDaysInRange.size} of {scheduledDaysInRange.size} sessions</p>
                    {attendanceBreakdown.length === 0 ? (
                      <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No scheduled sessions in this range.</p>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {attendanceBreakdown.map(d => (
                          <span key={d.date} title={new Date(d.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                            style={{ fontSize: 11, padding: '4px 8px', borderRadius: 12, background: d.attended ? '#1D9E7520' : '#E24B4A20', color: d.attended ? '#1D9E75' : '#E24B4A', fontWeight: 600 }}>
                            {new Date(d.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} {d.attended ? '✓' : '✕'}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {radarDrilldown === 'F2F Results' && (
                  <div style={{ marginTop: 8, marginBottom: 8 }}>
                    <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>F2F Results by section</p>
                    <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 8 }}>Tap a section to see its target questions — tap a question for a quick way to log it, right here.</p>
                    {f2fBreakdown.length === 0 ? (
                      <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No targets set in any section yet.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {f2fBreakdown.map(s => {
                          const questionLabels = [...new Set(sectionTargets.filter(t => t.section_key === s.key && t.question_label).map(t => t.question_label))]
                          const expanded = f2fQuickLogSection === s.key
                          const todaysDateStr = new Date().toISOString().split('T')[0]
                          const todaysSessionRow = sessions.find(sn => sn.session_date === todaysDateStr)
                          return (
                            <div key={s.key}>
                              <div onClick={() => setF2fQuickLogSection(v => v === s.key ? null : s.key)}
                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '6px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', cursor: questionLabels.length ? 'pointer' : 'default' }}>
                                <span>{s.label}</span>
                                <span style={{ fontWeight: 600, color: '#EF9F27' }}>{s.done}/{s.target} ({s.pct}%)</span>
                              </div>
                              {expanded && questionLabels.length > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4, marginLeft: 10, paddingLeft: 8, borderLeft: '2px solid var(--border)' }}>
                                  {questionLabels.map(label => {
                                    const loggedToday = todaysSessionRow ? questionLogged(s.key, label, todaysSessionRow) : false
                                    const qExpanded = f2fQuickLogQuestion === `${s.key}::${label}`
                                    const isTest = s.key === 'test'
                                    const testCat = isTest ? TEST_CATEGORIES.find(c => c.label === label) : null
                                    const firstTestName = testCat?.tests?.[0]?.name
                                    const loggedTest = isTest && testCat ? testCat.tests.find(t => todaysSessionRow?.test?.[t.name] != null) : null
                                    return (
                                      <div key={label}>
                                        <div onClick={() => setF2fQuickLogQuestion(v => v === `${s.key}::${label}` ? null : `${s.key}::${label}`)}
                                          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '5px 8px', cursor: 'pointer' }}>
                                          <span>{label}</span>
                                          {loggedToday && (
                                            <span style={{ fontWeight: 600, color: '#1D9E75' }}>
                                              {loggedTest ? `✓ ${todaysSessionRow.test[loggedTest.name]} ${loggedTest.unit}` : '✓ Logged today'}
                                            </span>
                                          )}
                                        </div>
                                        {qExpanded && (
                                          <div style={{ padding: '6px 8px 10px 16px', display: 'flex', gap: 8, alignItems: 'center' }}>
                                            {isTest ? (
                                              <>
                                                <input type="text" inputMode="decimal" placeholder={firstTestName ? `${firstTestName} (${testCat.tests[0].unit})` : 'Value'}
                                                  value={f2fQuickLogTestValue} onChange={e => setF2fQuickLogTestValue(e.target.value)}
                                                  style={{ fontSize: 12, flex: 1 }} />
                                                <button className="btn btn-sm btn-primary" disabled={f2fQuickLogSaving || !f2fQuickLogTestValue}
                                                  onClick={() => firstTestName && quickLogTestValue(firstTestName, f2fQuickLogTestValue)}>Save</button>
                                              </>
                                            ) : (
                                              <button className="btn btn-sm btn-primary" disabled={f2fQuickLogSaving}
                                                onClick={() => quickLogTargetQuestion(s.key, label)}>✓ Log now</button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {radarDrilldown === 'PDP' && (
                  <div style={{ marginTop: 8, marginBottom: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <p style={{ fontSize: 12, fontWeight: 600 }}>PDP timetable items in this range</p>
                      <button className="btn btn-sm" onClick={() => setF2fQuickLogQuestion(v => v === 'pdp-add-note' ? null : 'pdp-add-note')}>
                        {f2fQuickLogQuestion === 'pdp-add-note' ? 'Cancel' : '+ Add note'}
                      </button>
                    </div>
                    {f2fQuickLogQuestion === 'pdp-add-note' && (
                      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                        <input type="text" value={newNoteText} onChange={e => setNewNoteText(e.target.value)} placeholder="Quick note…" style={{ fontSize: 12, flex: 1 }} />
                        <button className="btn btn-sm btn-primary" disabled={!newNoteText.trim() || savingNote}
                          onClick={() => addNote().then(() => setF2fQuickLogQuestion(null))}>{savingNote ? 'Saving…' : 'Save'}</button>
                      </div>
                    )}
                    {pdpEntriesInRange.length === 0 ? (
                      <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No PDP timetable items scheduled in this range.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {[...pdpEntriesInRange].sort((a, b) => a.date.localeCompare(b.date)).map((e, i) => (
                          <div key={i} onClick={() => setTab('pdp')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '6px 10px', background: e.completed ? '#1D9E7512' : 'var(--bg-secondary)', borderRadius: 'var(--radius)', cursor: 'pointer' }}>
                            <span style={{ textDecoration: e.completed ? 'line-through' : 'none', color: e.completed ? 'var(--text-tertiary)' : 'var(--text)' }}>
                              {new Date(e.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} — {e.item}
                            </span>
                            <span style={{ fontWeight: 600, color: e.completed ? '#1D9E75' : 'var(--text-tertiary)' }}>{e.completed ? '✓ Done' : 'Not done'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {radarDrilldown === 'MTP' && (
                  <div style={{ marginTop: 8, marginBottom: 8 }}>
                    <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>MTP by field vs benchmark</p>
                    {ttpBreakdown.length === 0 ? (
                      <div>
                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 8 }}>No MTP data yet.</p>
                        <a href={`/${student.is_kr ? 'kickboxing' : 'boxing'}-tpt`} className="btn btn-sm btn-primary">
                          📋 Complete MTP form
                        </a>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                        {ttpBreakdown.map(f => (
                          <div key={f.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '6px 10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', textTransform: 'capitalize' }}>
                            <span>{f.label}</span>
                            <span style={{ fontWeight: 600, color: f.pct >= 100 ? '#1D9E75' : '#E24B4A' }}>{f.value} / {f.target} ({f.pct}%)</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <details style={{ marginTop: 12 }}>
                  <summary style={{ fontSize: 12, fontWeight: 600, cursor: 'pointer', color: 'var(--text-secondary)' }}>How each axis is worked out</summary>
                  <ul style={{ fontSize: 12, color: 'var(--text-secondary)', paddingLeft: 18, lineHeight: 1.6, marginTop: 8 }}>
                    <li><strong>Attendance</strong>: sessions attended ÷ sessions scheduled in this date range{attendancePct == null && ' — no scheduled classes found in this range'}.</li>
                    <li><strong>F2F Results</strong>: combined progress across every target set for you (all sections), same as the badges shown on each section{f2fPct == null && ' — no targets set yet'}.</li>
                    <li><strong>PDP</strong>: % of your scheduled PDP timetable items your coach has ticked off as done{pdpPct == null && ' — no PDP timetable items in this range'}.</li>
                    <li><strong>MTP</strong>: your latest assessment vs the coach-set team benchmark{!ttpBenchmark && !ttpBenchmarkKB ? ' — no benchmark has been set yet for your discipline' : ttpPct == null ? ' — no benchmark set yet for your discipline, or no MTP assessment logged' : ''}.</li>
                  </ul>
                </details>
              </div>
            )
          })()}

          {/* Results entries (graphs + every logged entry) moved to the Results page (tab 'reports'). */}
          <button type="button" className="btn" onClick={() => setTab('reports')} style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}>📊 See all results →</button>

          {/* 🧪 Lab testing results (DIS and other providers) -- read-only for athletes */}
          {student?.id && <LabResults studentId={student.id} athleteUpload />}
          {/* 📋 MTP (moved here from the home tiles): results radar if a form has been done, then the form buttons */}
          {(() => {
            const rows = [...(tptData.kickboxing || []).map(r => ({ ...r, _d: 'Kickboxing' })), ...(tptData.boxing || []).map(r => ({ ...r, _d: 'Boxing' }))].filter(r => r.assessed_at)
              .sort((a, b) => String(a.assessed_at).localeCompare(String(b.assessed_at)))
            const boxer = student?.discipline === 'KRBA'
            const forms = [['/kickboxing-tpt?self=1', '🥋 Kickboxing MTP form'], ['/boxing-tpt?self=1', '🥊 Boxing MTP form']]
            if (boxer) forms.reverse()
            const buttons = (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                {forms.map(([href, label], i) => <a key={href} href={href} className={i === 0 ? 'btn btn-primary' : 'btn'} style={{ justifyContent: 'center', padding: 11, fontSize: 14, textDecoration: 'none' }}>📝 {label}</a>)}
              </div>
            )
            if (!rows.length) return (
              <div className="card" style={{ marginBottom: 12 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>📋 MTP</h3>
                <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No MTP assessment yet -- fill one in:</p>
                {buttons}
              </div>
            )
            const disc = (mtpDiscA && rows.some(r => r._d === mtpDiscA)) ? mtpDiscA : rows[rows.length - 1]._d
            const list = rows.filter(r => r._d === disc), latest = list[list.length - 1], prev = list[list.length - 2]
            const CATS = disc === 'Boxing' ? BOX_MTP_CATS : KB_MTP_CATS, Radar = disc === 'Boxing' ? BoxMtpRadar : KbMtpRadar
            const keys = Object.values(CATS).flat().map(c => c.key), total = keys.reduce((a, k) => a + (Number(latest[k]) || 0), 0)
            return (
              <div className="card" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', marginBottom: 4 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>📋 MTP results</h3>
                  <b style={{ fontSize: 16 }}>{total} / {keys.length * 10}</b>
                </div>
                {rows.some(r => r._d !== disc) && (
                  <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                    {['Kickboxing', 'Boxing'].filter(d => rows.some(r => r._d === d)).map(d => <button key={d} type="button" className={d === disc ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => setMtpDiscA(d)}>{d === 'Boxing' ? '🥊' : '🥋'} {d}</button>)}
                  </div>
                )}
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{disc} · {new Date(latest.assessed_at).toLocaleDateString('en-GB')}{prev ? ` (faint: ${new Date(prev.assessed_at).toLocaleDateString('en-GB')})` : ''}</div>
                <div style={{ display: 'flex', justifyContent: 'center' }}><Radar scores={latest} compare={prev || null} width={300} /></div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 8 }}>
                  {Object.keys(CATS).map(g => { const avg = (CATS[g].reduce((a, c) => a + (Number(latest[c.key]) || 0), 0) / CATS[g].length).toFixed(1), col = MTP_GROUP_COLOURS[g] || '#9A9A9A'
                    return <div key={g} style={{ background: col + '1f', borderRadius: 10, padding: '10px 6px', textAlign: 'center' }}><div style={{ fontSize: 20, fontWeight: 700, color: col }}>{avg}</div><div style={{ fontSize: 11, color: col }}>{g}</div></div> })}
                </div>
                {buttons}
              </div>
            )
          })()}

          {/* ❤️ heart rate: live in the gym, you vs team, last 7 days, session results (moved here from Wearables) */}
          <LiveHrTable title="❤️ Live in the gym" />
          {wearableConnections.length > 0 && (
            <>
              {/* Daily: sleep / recovery / resting HR / steps */}
              <AthleteWorkrate studentId={student?.id} maxHr={liveMaxHr} />
              {wearableDaily.length > 0 && (
<DailyCharts daily={wearableDaily}>
<div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ color: 'var(--text-tertiary)', fontSize: 10, textAlign: 'right' }}>
                          <th style={{ textAlign: 'left', padding: '2px 4px' }}>Day</th>
                          <th style={{ padding: '2px 4px' }}>Strain</th><th style={{ padding: '2px 4px' }}>Sleep</th><th style={{ padding: '2px 4px' }}>Recovery</th>
                          <th style={{ padding: '2px 4px' }}>Rest HR</th><th style={{ padding: '2px 4px' }}>HRV</th><th style={{ padding: '2px 4px' }}>Cals</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wearableDaily.slice(0, 7).map(d => (
                          <tr key={d.id} style={{ borderTop: '1px solid var(--border)', textAlign: 'right' }}>
                            <td style={{ textAlign: 'left', padding: '4px' }}>{new Date(d.day + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                            <td style={{ padding: '4px', fontWeight: 600, color: '#1D9E75' }}>{d.day_strain != null ? Number(d.day_strain).toFixed(1) : '—'}</td>
                            <td style={{ padding: '4px' }}>{fmtSleep(d.sleep_seconds)}</td>
                            <td style={{ padding: '4px', fontWeight: 600, color: d.recovery_score == null ? undefined : d.recovery_score >= 67 ? '#1D9E75' : d.recovery_score >= 34 ? '#EF9F27' : '#E24B4A' }}>{d.recovery_score != null ? `${Math.round(d.recovery_score)}%` : '—'}</td>
                            <td style={{ padding: '4px' }}>{d.resting_heart_rate ?? '—'}</td>
                            <td style={{ padding: '4px' }}>{d.hrv != null ? Math.round(d.hrv) : '—'}</td>
                            <td style={{ padding: '4px' }}>{d.active_calories != null ? Math.round(d.active_calories).toLocaleString() : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
</DailyCharts>
              )}

              {(whoopSessions.length + appHrSessions.length) === 0 ? (
                <div className="empty-state"><h3>No workouts yet</h3><p>Summaries appear here shortly after each completed workout</p></div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* all sessions hidden until 'Session results' is pressed */}
                  <button type="button" className="btn" style={{ justifyContent: 'center', padding: 11 }} onClick={() => setSessionsShown(v => !v)} aria-expanded={sessionsShown}>{sessionsShown ? '▲ Hide session results' : `▼ Session results (${whoopSessions.length + appHrSessions.length})`}</button>
                  {sessionsShown && [...whoopSessions, ...appHrSessions].sort((a, b) => String(b.start_time || '').localeCompare(String(a.start_time || ''))).map(s => <WorkoutCard key={s.id} s={s} maxHr={liveMaxHr} providerName={PROVIDERS?.[s.provider]?.label} providerColour={PROVIDERS?.[s.provider]?.colour} />)}
                </div>
              )}
            </>
          )}
          {/* 📊 my report -- the sections my coach has shared */}
          {student?.id && <button type="button" onClick={() => setShowMyReport(true)}
            style={{ width: '100%', height: 54, margin: '18px 0 8px', border: 'none', cursor: 'pointer', clipPath: 'polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%)', background: '#F5C542', color: '#0A0A0A', fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 900, fontSize: 22, letterSpacing: 1 }}>
            📊 MY REPORT
          </button>}
          {showMyReport && <AthleteReport studentId={student.id} studentName={`${student.members?.first_name || ''} ${student.members?.last_name || ''}`.trim()} mode="athlete" onClose={() => setShowMyReport(false)} />}
        </div>
      )}

      {/* ── Points ── */}
      {tab === 'points' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
            <button onClick={() => setShowOverallPos(v => !v)} className="card" style={{ flex: 1, textAlign: 'center', cursor: 'pointer', border: 'none', fontFamily: 'var(--font-sans)', background: 'var(--bg-secondary)' }}
              title={showOverallPos ? 'Showing overall position — tap for position in house' : 'Showing position in house — tap for overall position'}>
              <div style={{ fontSize: 24, fontWeight: 700, color: colour }}>{showOverallPos ? `#${overallPosition || '—'}` : `#${positionInHouse || '—'}`}</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{showOverallPos ? 'Overall position' : 'Position in house'}</div>
            </button>
            <button onClick={() => setShowIndividualPct(v => !v)} className="card" style={{ flex: 1, textAlign: 'center', cursor: 'pointer', border: 'none', fontFamily: 'var(--font-sans)', background: 'var(--bg-secondary)' }}
              title={showIndividualPct ? 'Showing % of all individual points — tap to show points' : 'Showing individual points — tap to show % of total'}>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#1d9e75' }}>{showIndividualPct ? `${individualPointsPct ?? 0}%` : (student?.individual_points || 0)}</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{showIndividualPct ? '% of total individual points' : 'Individual points'}</div>
            </button>
          </div>
          <div className="card" style={{ padding: 0 }}>
            {points.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 13 }}>No points yet</div>
            ) : (
              <table>
                <thead><tr><th>Date</th><th>Reason</th><th style={{ textAlign: 'right' }}>Points</th></tr></thead>
                <tbody>
                  {points.map((p,i) => (
                    <tr key={i}>
                      <td style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{new Date(p.awarded_at).toLocaleDateString('en-GB')}</td>
                      <td style={{ fontSize: 13 }}>{p.point_type}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, fontSize: 13, color: p.points_awarded < 0 ? '#a32d2d' : '#1d9e75' }}>
                        {p.points_awarded > 0 ? '+' : ''}{p.points_awarded}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── Find athlete ── */}
      {tab === 'search' && (
        <div>
          <button onClick={goBackTab} className="btn btn-sm" style={{ marginBottom: 12 }}>← Back</button>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>Search for any athlete by name</p>
          <AthleteSearch />
        </div>
      )}
    </div>
  )
}

function AthleteSearch() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [claimingId, setClaimingId] = useState(null)

  useEffect(() => {
    if (query.length < 2) { setResults([]); return }
    const t = setTimeout(async () => {
      const { data: found, error: rpcErr } = await supabase.rpc('kc_search_athletes', { q: query })
      if (!rpcErr) {
        setResults((found || []).map(r => ({ id: r.id, student_ref: r.student_ref, pka_belt: r.pka_belt, krba_level: r.krba_level, discipline: r.discipline, house_name: r.house_name, member_id: r.member_id,
          members: { id: r.member_id, first_name: r.first_name, last_name: r.last_name, birth_year: r.birth_year, date_of_birth: r.birth_year ? `${r.birth_year}-01-01` : null } })))
        return
      }
      const { data: memberData } = await supabasePublic
        .from('members').select('id, first_name, last_name, date_of_birth')
        .or(`first_name.ilike.%${query}%,last_name.ilike.%${query}%`)
        .neq('status', 'stopped').neq('status', 'not_started').limit(8)
      if (!memberData?.length) { setResults([]); return }
      const { data: athletes } = await supabasePublic
        .from('students').select('id, student_ref, pka_belt, krba_level, discipline, house_name, member_id')
        .in('member_id', memberData.map(m => m.id))
      const merged = (athletes || []).map(s => ({ ...s, members: memberData.find(m => m.id === s.member_id) }))
      setResults(merged)
    }, 200)
    return () => clearTimeout(t)
  }, [query])

  // Linking a profile: confirm it's really you -- the athlete's date of birth must match the club's
  // records (or your login email must match the profile's email). Staff logins are refused by the server.
  const [confirmFor, setConfirmFor] = useState(null)   // the student being claimed
  const [confirmDob, setConfirmDob] = useState('')
  const [confirmSure, setConfirmSure] = useState(false)
  function claimProfile(s) { setConfirmFor(s); setConfirmDob(''); setConfirmSure(false) }
  async function doClaim() {
    const s = confirmFor
    if (!s) return
    setClaimingId(s.id)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/.netlify/functions/link-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ studentId: s.id, dob: confirmDob || null }),
      })
      const data = await res.json()
      if (data.success) {
        setConfirmFor(null)
        alert('Linked! Reloading your profile…')
        window.location.href = '/athlete-app'
      } else {
        alert('Error: ' + data.error)
      }
    } catch (e) {
      alert('Failed to link profile')
    }
    setClaimingId(null)
  }

  return (
    <div>
      {confirmFor && (
        <div onClick={() => setConfirmFor(null)} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="card" onClick={e => e.stopPropagation()} role="dialog" aria-label="Confirm this is you" style={{ width: '100%', maxWidth: 380 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Is this you?</h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
              You're linking this login to <b>{confirmFor.members?.first_name} {confirmFor.members?.last_name}</b>. Only do this if it's your own profile (or your child's, if you're their parent).
            </p>
            <label htmlFor="claim-dob" style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>{confirmFor.members?.first_name}'s date of birth</label>
            <input id="claim-dob" type="date" value={confirmDob} onChange={e => setConfirmDob(e.target.value)} max={new Date().toISOString().slice(0, 10)}
              style={{ width: '100%', boxSizing: 'border-box', padding: '9px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 15, marginBottom: 10 }} />
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, marginBottom: 14, cursor: 'pointer' }}>
              <input type="checkbox" checked={confirmSure} onChange={e => setConfirmSure(e.target.checked)} style={{ marginTop: 2 }} />
              <span>Yes, this is my profile (or my child's).</span>
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={!confirmSure || !confirmDob || claimingId} onClick={doClaim}>{claimingId ? 'Linking…' : 'Link my login'}</button>
              <button type="button" className="btn" onClick={() => setConfirmFor(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      <input value={query} onChange={e => setQuery(e.target.value)}
        placeholder="Type name to find athlete…" autoFocus
        style={{ width: '100%', padding: '12px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 15, background: 'var(--bg-secondary)', color: 'var(--text)', marginBottom: 10 }} />
      {query.length >= 2 && results.length === 0 && (
        <p style={{ fontSize: 13, color: 'var(--text-tertiary)', textAlign: 'center' }}>No athletes found</p>
      )}
      {(() => {
        const names = results.map(s => `${s.members?.first_name} ${s.members?.last_name}`.toLowerCase())
        const hasDuplicateName = new Set(names).size !== names.length
        return hasDuplicateName ? (
          <p style={{ fontSize: 12, color: '#EF9F27', background: '#EF9F2715', padding: '8px 10px', borderRadius: 'var(--radius)', marginBottom: 8 }}>
            ⚠️ More than one person with this name — check the date of birth carefully before choosing.
          </p>
        ) : null
      })()}
      {results.map(s => {
        const m = s.members
        return (
          <div key={s.id}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px',
              border: '1px solid var(--border)', borderRadius: 'var(--radius)',
              marginBottom: 8, background: 'var(--bg)' }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--bg-secondary)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700, flexShrink: 0 }}>
              {m?.first_name?.[0]}{m?.last_name?.[0]}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{m?.first_name} {m?.last_name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {s.student_ref} · {s.discipline} · {s.pka_belt || s.krba_level || '—'}
                {m?.birth_year ? ` · born ${m.birth_year}` : m?.date_of_birth ? ` · DOB ${new Date(m.date_of_birth).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
              </div>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => claimProfile(s)} disabled={claimingId === s.id}>
              {claimingId === s.id ? 'Linking…' : 'This is me'}
            </button>
          </div>
        )
      })}
    </div>
  )
}

function WwCard({ sec, coachItems, mine, onAdd, onRemove }) {
  const [text, setText] = useState('')
  return (
    <div className="card" style={{ borderLeft: `3px solid ${sec.colour}`, minWidth: 0 }}>
      <h3 style={{ fontSize: 13, fontWeight: 600, color: sec.colour, margin: '0 0 8px' }}>{sec.label}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {!coachItems.length && !mine.length && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', fontStyle: 'italic', margin: 0 }}>Nothing here yet</p>}
        {coachItems.map((item, i) => (
          <div key={'c' + i} style={{ background: sec.colour + '15', borderRadius: 'var(--radius)', padding: '6px 10px' }}>
            <span style={{ color: sec.colour, fontSize: 12 }}>{item}</span>
          </div>
        ))}
        {mine.map((item, i) => (
          <div key={'m' + i} style={{ background: sec.colour + '0d', border: `1px dashed ${sec.colour}66`, borderRadius: 'var(--radius)', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: sec.colour, fontSize: 12, flex: 1 }}>{item}</span>
            <button type="button" onClick={() => { if (confirm(`Remove "${item}"?`)) onRemove(item) }} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 12 }}>✕</button>
          </div>
        ))}
      </div>
      <form onSubmit={e => { e.preventDefault(); if (text.trim()) { onAdd(text); setText('') } }} style={{ display: 'flex', gap: 4, marginTop: 8 }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="+ Add your own" style={{ flex: 1, minWidth: 0, fontSize: 12 }} />
        {text.trim() && <button type="submit" className="btn btn-sm">Add</button>}
      </form>
    </div>
  )
}
