import { useState, useEffect, Fragment, useRef } from 'react'
import GradingResults from '../components/crm/GradingResults.jsx'
import { printCertificates, loadCertLayout, DEFAULT_CERT_LAYOUT } from '../lib/printCertificates.js'
import MoneyIn from '../components/crm/MoneyIn.jsx'
import KcIcon from '../components/shared/KcIcon.jsx'
import WaIcon from '../components/shared/WaIcon.jsx'
import EnquiryToDo, { EnquiryFunnel, speedBadge } from '../components/crm/EnquiryToDo.jsx'
import GradingSlots from '../components/crm/GradingSlots.jsx'
import { sessionGroups, isTrainingRow } from '../lib/sessionGroups.js'
import { mainFirst } from '../lib/mainClass.js'
import GradingRequestSheet from '../components/shared/GradingRequestSheet.jsx'
import BbbcLine from '../components/shared/BbbcLine.jsx'
import { beltStyle } from '../lib/beltColours.js'
import { saveSetting, saveErrorText } from '../lib/saveSetting.js'
import PhoneText from '../components/shared/PhoneText.jsx'
import { useNavigate } from 'react-router-dom'
import StockPanel from '../components/crm/StockPanel.jsx'
import LevelUpPanel from '../components/crm/LevelUpPanel.jsx'
import CampaignsPanel from '../components/crm/CampaignsPanel.jsx'
import PostsPanel from '../components/crm/PostsPanel.jsx'
import WinBackPanel from '../components/crm/WinBackPanel.jsx'
import MarketingReport from '../components/crm/MarketingReport.jsx'
import AdminPushToggle from '../components/shared/AdminPushToggle.jsx'
import AwardsPanel from '../components/crm/AwardsPanel.jsx'
import { INTEREST_GROUPS, interestOf, nextDateForDay, introOf } from '../lib/enquiryInterest.js'
import { viewAsVenueScope } from '../lib/viewAsScope.js'
import ParentRequestsPanel from '../components/parent/ParentRequestsPanel.jsx'
import EnquirySendTemplates, { DEFAULT_ENQUIRY_TEMPLATES, upgradeStarterTemplates, kindOf, whatsappHref, personaliseEnquiry, ACTIVE_TPL_KEY } from '../components/crm/EnquiryTemplates.jsx'
import MessagePrompt, { recipientFromStudent } from '../components/crm/MessagePrompt.jsx'
import { isDateOnHoliday } from '../lib/attendanceDays.js'
import { studentProfileLink } from '../lib/studentLinks.js'
import { useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { isPastAssignment } from '../lib/classAssignments.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { useBackableTab } from '../hooks/useBackableTab.js'
import { useSyncedPreference } from '../hooks/useSyncedPreference.js'
import { matchesSearch } from '../lib/searchMatch.js'
import * as XLSXModule from 'xlsx'
// Some bundlers wrap a CommonJS module like xlsx so the actual exports
// (read, utils, writeFile, ...) end up nested under a .default property
// instead of directly on the imported namespace -- which one actually
// happens can differ between a local dev build and the deployed
// production build. Checking for .utils and falling back to .default
// makes this work correctly either way, rather than assuming one shape
// and silently breaking on whichever bundler produces the other.
const XLSX = XLSXModule.utils ? XLSXModule : XLSXModule.default
import Trackers from './Trackers.jsx'

// Loosely finds the "name" and "amount" columns in an uploaded
// spreadsheet, since bank/standing-order exports vary a lot in
// their exact headers.
const NAME_HEADER_HINTS = ['name', 'description', 'reference', 'payer', 'payee', 'details', 'narrative']
const AMOUNT_HEADER_HINTS = ['amount', 'credit', 'value', 'paid', 'total']

function detectColumns(rows) {
  if (!rows.length) return { nameKey: null, amountKey: null }
  const headers = Object.keys(rows[0])
  const nameKey = headers.find(h => NAME_HEADER_HINTS.some(hint => h.toLowerCase().includes(hint))) || headers[0]
  const amountKey = headers.find(h => AMOUNT_HEADER_HINTS.some(hint => h.toLowerCase().includes(hint)))
    || headers.find(h => h !== nameKey && rows.some(r => !isNaN(parseFloat(r[h]))))
  return { nameKey, amountKey }
}

function normalizeName(s) {
  // Turn anything that isn't a letter into a SPACE (not delete it) so
  // hyphenated names like "Ellis-Jay" split into separate words instead
  // of getting squashed into "ellisjay" -- a bank export writing it as
  // "Ellis Jay" would otherwise never be able to match.
  return (s || '').toString().trim().toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

const TITLE_WORDS = new Set(['mr', 'mrs', 'miss', 'ms', 'mx', 'dr'])

function wordsOf(s) {
  return normalizeName(s).split(' ').filter(w => w && !TITLE_WORDS.has(w))
}

// Bulk-send options for a set of selected people -- Email (true BCC,
// one message, everyone included) and Text/SMS (comma-joined numbers,
// works well on iOS and most Android browsers as a group text) both
// genuinely support addressing everyone at once. WhatsApp does NOT --
// there's no bulk/broadcast mechanism via a simple link, wa.me only
// ever opens a chat with exactly one number -- so instead of pretending
// otherwise, this shows a small list letting the sender quickly click
// through each person in turn, with the message already pre-filled
// for each one (saves searching for each contact + retyping the
// message, even though it's still one tap per person).
// Opens from the checkbox-selection bulk-action area on Birthdays and
// Missed Training -- lets you pick one of the existing templates and
// sends it (personalised per recipient via placeholderFn) to everyone
// selected who has a real email on file, one at a time.
function TemplateSendModal({ templates, recipients, placeholderFn, onClose, sendRealEmail }) {
  const [selectedIdx, setSelectedIdx] = useState(null)
  const [sending, setSending] = useState(false)
  const [sentCount, setSentCount] = useState(null)
  const withEmail = recipients.filter(r => r.email)

  async function handleSend() {
    if (selectedIdx == null) return
    setSending(true)
    const template = templates[selectedIdx]
    let successCount = 0
    for (const r of withEmail) {
      const body = placeholderFn(template.body || '', r)
      const ok = await sendRealEmail(r.email, template.label || 'Message from KR Centre', body, true, template.image_data_url || null, template.image_filename || null)
      if (ok) successCount++
    }
    setSending(false)
    setSentCount(successCount)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <div className="card" style={{ width: '100%', maxWidth: 420, padding: 16 }} onClick={e => e.stopPropagation()}>
        {sentCount != null ? (
          <>
            <p style={{ fontSize: 14, marginBottom: 14 }}>✅ Sent to {sentCount} of {withEmail.length} selected{withEmail.length < recipients.length ? ` (${recipients.length - withEmail.length} had no email on file)` : ''}.</p>
            <button className="btn btn-primary" onClick={onClose}>Done</button>
          </>
        ) : (
          <>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Send to {recipients.length} selected</h3>
            {withEmail.length < recipients.length && (
              <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 8 }}>{recipients.length - withEmail.length} of these have no email on file and will be skipped.</p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12, maxHeight: 260, overflowY: 'auto' }}>
              {templates.map((t, i) => (
                <div key={i} onClick={() => setSelectedIdx(i)}
                  style={{
                    padding: 8, borderRadius: 'var(--radius)', cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'center',
                    background: selectedIdx === i ? '#378ADD20' : 'var(--bg-secondary)',
                    border: selectedIdx === i ? '2px solid #378ADD' : '1px solid var(--border)',
                  }}>
                  {t.image_data_url && <img src={t.image_data_url} alt="" style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{t.label || `Template ${i + 1}`}</div>
                    <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                      {t.body || 'No message set yet'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" disabled={selectedIdx == null || sending || withEmail.length === 0} onClick={handleSend}>{sending ? 'Sending…' : 'Send'}</button>
              <button className="btn" onClick={onClose}>Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function BulkSendOptions({ people, subjectText, bodyText, noun = 'people' }) {
  const [showWhatsapp, setShowWhatsapp] = useState(false)
  const emailPeople = people.filter(p => p.email)
  const phonePeople = people.filter(p => p.phone)
  const subject = encodeURIComponent(subjectText)
  const body = encodeURIComponent(bodyText)
  // UK-centric default: wa.me needs full international digits with no
  // leading 0/+ -- converts a local "07..." number to "447...".
  const toWhatsappNumber = phone => {
    const digits = phone.replace(/[^0-9]/g, '')
    return digits.startsWith('0') ? '44' + digits.slice(1) : digits
  }
  return (
    <div style={{ display: 'flex', gap: 8, position: 'relative' }}>
      <a className="btn btn-sm btn-primary"
        href={emailPeople.length ? `mailto:?bcc=${emailPeople.map(p => p.email).join(',')}&subject=${subject}&body=${body}` : undefined}
        onClick={e => { if (!emailPeople.length) { e.preventDefault(); alert(`None of the selected ${noun} have a real email on file.`) } }}>
        ✉️ Email ({emailPeople.length})
      </a>
      <a className="btn btn-sm"
        href={phonePeople.length ? `sms:${phonePeople.map(p => p.phone).join(',')}?body=${body}` : undefined}
        onClick={e => { if (!phonePeople.length) { e.preventDefault(); alert(`None of the selected ${noun} have a phone number on file.`) } }}>
        📱 Text ({phonePeople.length})
      </a>
      <button type="button" className="btn btn-sm" disabled={!phonePeople.length} onClick={() => setShowWhatsapp(v => !v)}>
        💬 WhatsApp ({phonePeople.length})
      </button>
      {showWhatsapp && (
        <div className="card" style={{ position: 'absolute', top: '110%', right: 0, zIndex: 20, width: 260, maxHeight: 280, overflowY: 'auto', padding: 10 }}>
          <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 8 }}>
            WhatsApp can't send to everyone in one go — tap a name to open a chat with them, message already filled in.
          </p>
          {phonePeople.map((p, i) => (
            <a key={i} href={`https://wa.me/${toWhatsappNumber(p.phone)}?text=${body}`} target="_blank" rel="noreferrer"
              style={{ display: 'block', padding: '6px 2px', fontSize: 12, borderBottom: i < phonePeople.length - 1 ? '1px solid var(--border)' : 'none' }}>
              💬 {p.name}
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

// Same age-banded PKA grade order used on the Grading expression form --
// duplicated here (not imported) to match the existing pattern in this
// codebase of small constant tables being local to each file that needs
// them (see TEST_CATEGORIES in AthleteApp.jsx/AthleteProfiles.jsx).
const PKA_GRADE_ORDERS = {
  'Tiny Tots (3-5 years)': ['Ungraded', 'Red', 'Yellow', 'Yellow tag', 'Orange', 'Orange tag', 'Green', 'Green tag', 'Blue', 'Blue tag', 'Purple', 'Purple tag', 'Brown', 'Brown tag', 'Black', 'Black 2nd Dan', 'Black 3rd Dan'],
  'Small Soldiers (6-8 years)': ['Ungraded', 'Red', 'Yellow', 'Orange', 'Green', 'Blue', 'Blue tag', 'Purple', 'Purple tag', 'Brown', 'Brown tag', 'Black', 'Black 2nd Dan', 'Black 3rd Dan'],
  'Junior Jedi (9-13 years)': ['Ungraded', 'Red', 'Yellow', 'Orange', 'Green', 'Blue', 'Purple', 'Purple tag', 'Brown', 'Brown tag', 'Black', 'Black 2nd Dan', 'Black 3rd Dan'],
  'Adults (14+)': ['Ungraded', 'Red', 'Yellow', 'Orange', 'Green', 'Blue', 'Purple', 'Brown', 'Black', 'Black 2nd Dan', 'Black 3rd Dan'],
}
const PKA_BAND_ORDER = ['Tiny Tots (3-5 years)', 'Small Soldiers (6-8 years)', 'Junior Jedi (9-13 years)', 'Adults (14+)', 'KRBA']

function ageFromDOB(dob) {
  if (!dob) return null
  return Math.floor((Date.now() - new Date(dob)) / (365.25 * 24 * 60 * 60 * 1000))
}
function ageBandFor(dob) {
  const age = ageFromDOB(dob)
  if (age == null) return 'Adults (14+)'
  if (age <= 5) return 'Tiny Tots (3-5 years)'
  if (age <= 8) return 'Small Soldiers (6-8 years)'
  if (age <= 13) return 'Junior Jedi (9-13 years)'
  return 'Adults (14+)'
}
function beltOrderIndex(discipline, ageBand, beltName, krbaLevels) {
  const order = discipline === 'PKA' ? (PKA_GRADE_ORDERS[ageBand] || []) : (krbaLevels || [])
  const idx = order.indexOf(beltName)
  return idx === -1 ? 999 : idx
}
function beltSizeFor(dob, rule) {
  const age = ageFromDOB(dob)
  if (age == null) return rule.over_size
  return age < rule.threshold_age ? rule.under_size : rule.over_size
}

// The redesigned targeted-send flow for a notice: pick a method, pick
// recipients from the full student list, then either send
// immediately, schedule it for a later time, or set it up to repeat
// to the same list on an interval. Scheduled/recurring sends are
// written to notice_sends and fired later by the send-scheduled-
// notices cron job -- nobody needs to keep the app open for those.
//
// Defined at module level (not nested inside CRM's render) since it
// holds its own interactive state (search text, selected checkboxes)
// that must survive CRM re-rendering, which happens often given how
// large that component is.
function NoticeTargetedSend({ notice, students, sendRealEmail, studentFullName }) {
  const [open, setOpen] = useState(false)
  const [method, setMethod] = useState('email')
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [sendMode, setSendMode] = useState('now') // 'now' | 'schedule' | 'recurring'
  const [scheduleAt, setScheduleAt] = useState('')
  const [repeatInterval, setRepeatInterval] = useState('weekly')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  if (!open) {
    return <button className="btn btn-sm" style={{ marginBottom: 14 }} onClick={() => setOpen(true)}>🎯 Send to specific students</button>
  }

  const filtered = students.filter(s => matchesSearch(search, studentFullName(s)))
  const messageBody = notice.message_text || `Check out our upcoming notice: ${notice.title}`

  async function handleSend() {
    const ids = [...selectedIds]
    if (ids.length === 0) { alert('Select at least one student first.'); return }
    setSending(true)
    setResult(null)

    if (sendMode === 'now') {
      let sent = 0, skipped = 0
      for (const sid of ids) {
        const s = students.find(x => x.id === sid)
        const email = s?.members?.email && !s.members.email.includes('@kr-centre.placeholder') ? s.members.email : null
        if (!email) { skipped++; continue }
        const text = messageBody.replace(/\{name\}/gi, s.members?.first_name || '')
        const ok = await sendRealEmail(email, notice.title, text, true)
        if (ok) sent++; else skipped++
      }
      setResult(`Sent to ${sent} student${sent === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped (no email on file, or send failed)` : ''}`)
    } else {
      const { error } = await supabase.from('notice_sends').insert({
        course_id: notice.id,
        method: 'email',
        student_ids: ids,
        subject: notice.title,
        message_text: messageBody,
        send_at: sendMode === 'schedule' ? new Date(scheduleAt).toISOString() : new Date().toISOString(),
        repeat_interval: sendMode === 'recurring' ? repeatInterval : 'none',
      })
      if (error) setResult('Error: ' + error.message)
      else setResult(sendMode === 'schedule' ? `Scheduled for ${new Date(scheduleAt).toLocaleString('en-GB')}` : `Set up to send every ${repeatInterval === 'weekly' ? 'week' : 'month'} to this list, starting now`)
    }
    setSending(false)
  }

  return (
    <div className="card" style={{ background: 'var(--bg-secondary)', marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <p style={{ fontSize: 12, fontWeight: 600 }}>🎯 Send to specific students</p>
        <button className="btn btn-sm" onClick={() => setOpen(false)}>Close</button>
      </div>

      <label style={{ fontSize: 11, fontWeight: 600, display: 'block', marginBottom: 4 }}>Method</label>
      <select value={method} onChange={e => setMethod(e.target.value)} style={{ width: '100%', fontSize: 13, marginBottom: 10 }}>
        <option value="email">Email</option>
      </select>
      <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: -6, marginBottom: 10 }}>
        Only email can be sent directly to a chosen list from here — text/WhatsApp need your phone's own share menu (use "Send details" above for those instead).
      </p>

      <input type="text" placeholder="🔍 Search by name…" value={search} onChange={e => setSearch(e.target.value)} style={{ width: '100%', fontSize: 13, marginBottom: 8 }} />
      <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 6, marginBottom: 10 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, padding: '6px 8px', borderBottom: '1px solid var(--border)', fontWeight: 600 }}>
          <input type="checkbox" checked={filtered.length > 0 && filtered.every(s => selectedIds.has(s.id))}
            onChange={e => setSelectedIds(prev => {
              const next = new Set(prev)
              filtered.forEach(s => e.target.checked ? next.add(s.id) : next.delete(s.id))
              return next
            })} />
          Select all ({filtered.length})
        </label>
        {filtered.map(s => (
          <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, padding: '4px 8px' }}>
            <input type="checkbox" checked={selectedIds.has(s.id)} onChange={e => setSelectedIds(prev => {
              const next = new Set(prev)
              if (e.target.checked) next.add(s.id); else next.delete(s.id)
              return next
            })} />
            {studentFullName(s)}
          </label>
        ))}
      </div>
      <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 10 }}>{selectedIds.size} selected</p>

      <label style={{ fontSize: 11, fontWeight: 600, display: 'block', marginBottom: 4 }}>When</label>
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        {[['now', 'Send now'], ['schedule', 'Schedule'], ['recurring', 'Repeat to this list']].map(([val, label]) => (
          <button key={val} className={sendMode === val ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => setSendMode(val)}>{label}</button>
        ))}
      </div>
      {sendMode === 'schedule' && (
        <input type="datetime-local" value={scheduleAt} onChange={e => setScheduleAt(e.target.value)} style={{ width: '100%', fontSize: 13, marginBottom: 10 }} />
      )}
      {sendMode === 'recurring' && (
        <select value={repeatInterval} onChange={e => setRepeatInterval(e.target.value)} style={{ width: '100%', fontSize: 13, marginBottom: 10 }}>
          <option value="weekly">Every week</option>
          <option value="monthly">Every month</option>
        </select>
      )}

      <button className="btn btn-sm btn-primary" style={{ width: '100%', justifyContent: 'center' }}
        disabled={sending || selectedIds.size === 0 || (sendMode === 'schedule' && !scheduleAt)}
        onClick={handleSend}>
        {sending ? 'Sending…' : sendMode === 'now' ? `✉️ Send now to ${selectedIds.size}` : sendMode === 'schedule' ? '🕐 Schedule send' : '🔁 Set up recurring send'}
      </button>
      {result && <p style={{ fontSize: 12, color: result.startsWith('Error') ? '#E24B4A' : 'var(--text-secondary)', marginTop: 8 }}>{result}</p>}
    </div>
  )
}

export default function CRM() {
  const navigate = useNavigate()
  // Supabase caps any unpaginated query at 1000 rows by default -- the
  // members table already has 986 rows, close enough to that limit
  // that a plain unpaginated fetch risks silently truncating and
  // undercounting as soon as a few more members join. This pages
  // through in batches of 1000 until a batch comes back short,
  // guaranteeing every row is actually fetched regardless of table size.
  async function fetchAllRows(buildQuery) {
    const pageSize = 1000
    let allRows = []
    let from = 0
    while (true) {
      const { data, error } = await buildQuery().range(from, from + pageSize - 1)
      if (error) { console.error('Pagination fetch error:', error); break }
      allRows = allRows.concat(data || [])
      if (!data || data.length < pageSize) break
      from += pageSize
    }
    return allRows
  }
  const { isAdmin, isHeadCoach, viewAs, viewAsStudentIds, profile } = useAuth()
  // Admin "View as": your admin access is unchanged underneath, so narrow the CRM's lists to what
  // the viewed person can really see (their students / their venue) -- matches the database for them
  const previewVenues = useRef(null)
  useEffect(() => { viewAsVenueScope(viewAs).then(sc => { previewVenues.current = sc ? sc.venues : null }) }, [viewAs?.id])
  const inPreview = sid => !viewAsStudentIds || viewAsStudentIds.has(sid)
  // Head Coach: his venue's CRM -- enquiries (venue-limited in the database) and the tabs whose data
  // is already limited to his students. Club inbox, payments, gradings, notices etc. stay hidden.
  const HEAD_COACH_TABS = ['enquiries', 'missed_training', 'stopped_training', 'standing_orders', 'trackers', 'birthdays']
  // /crm?tab=trackers (Dashboard tile) opens that tab, loading what it needs
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab')
    if (!t) return
    setTab(t)
    if (t === 'trackers') { loadEnquiries(); loadLeadSources(); loadJoinsVsStops(); loadTrainedPerDay() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [msgList, setMsgList] = useSyncedPreference('crm_messages_list', 'all')   // Messages tab: 'all' | 'birthdays'
  const [soPillOpen, setSoPillOpen] = useState(null)   // standing orders: 'venue' | 'group' pill open
  const [pastListsOpen, setPastListsOpen] = useState(false)
  const [showAdhocHelp, setShowAdhocHelp] = useState(false)   // ad-hoc keywords: explanation behind the ?
  const [soTplOpen, setSoTplOpen] = useState(null)   // standing orders templates: null = folded on a phone, open on the PC
  const [enqFull, setEnqFull] = useState({})   // phone: enquiries opened to the full card (⋯)
  const [enqPhoneW, setEnqPhoneW] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches)
  useEffect(() => { const mq = window.matchMedia('(max-width: 640px)'), on = () => setEnqPhoneW(mq.matches); mq.addEventListener?.('change', on); return () => mq.removeEventListener?.('change', on) }, [])
  const [enqEvents, setEnqEvents] = useState({})   // enquiry id -> history (loaded when 🕘 History is pressed)
  const [enqPillOpen, setEnqPillOpen] = useState(null)   // 'method' | 'stage' -- which enquiry filter pill is open
  const [enqVenue, setEnqVenue] = useState('all')
  const [enqSearch, setEnqSearch] = useState('')   // Enquiries search: name, phone, email, who it's for, notes   // admin's venue filter on enquiries
  const location = useLocation()
  const DEFAULT_TAB_ORDER = ['standing_orders', 'missed_training', 'stopped_training', 'grading_requests', 'birthdays', 'enquiries', 'trackers', 'messages', 'email', 'courses', 'parent_requests', 'sell', 'sales', 'stock', 'level_up', 'awards', 'marketing', 'posts', 'winback', 'mreport']
  const [tabOrder, setTabOrder] = useSyncedPreference('crm_tab_order', DEFAULT_TAB_ORDER)
  // Adds any newly-introduced tab that predates a saved order, and
  // drops any that no longer exist, rather than silently hiding/
  // crashing on a stale list -- runs once the (possibly synced-from-
  // another-device) value is actually in place.
  useEffect(() => {
    const stillValid = tabOrder.filter(k => DEFAULT_TAB_ORDER.includes(k))
    const missing = DEFAULT_TAB_ORDER.filter(k => !stillValid.includes(k))
    if (missing.length > 0 || stillValid.length !== tabOrder.length) {
      setTabOrder([...stillValid, ...missing])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabOrder])
  // Opens on whichever tab is actually first in the (possibly
  // reordered) tab order, rather than a hardcoded 'standing_orders' --
  // previously always opened there regardless of how the tabs had
  // been dragged around, since this default never looked at tabOrder
  // at all.
  const [tab, setTab] = useBackableTab(new URLSearchParams(window.location.search).get('dropbox') ? 'posts' : tabOrder[0])   // back from connecting Dropbox -> Posts > Library
  useEffect(() => { if (isHeadCoach && !HEAD_COACH_TABS.includes(tab)) setTab('enquiries') }, [isHeadCoach, tab])
  const [draggingTab, setDraggingTab] = useState(null)
  const tabHoldTimerRef = useRef(null)
  const tabDragStartXRef = useRef(0)

  // Deep-link support -- Forms.jsx sends people here with a specific
  // tab pre-selected (e.g. "View" on a Grading Expression response
  // jumps straight to the richer admin view here instead of a generic
  // response modal). Only acts once on arrival, not on every render.
  useEffect(() => {
    const initialTab = location.state?.initialTab
    if (!initialTab) return
    setTab(initialTab)
    if (initialTab === 'grading_requests') loadGradingRequests()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [students, setStudents] = useState([])
  const [payerLinks, setPayerLinks] = useState([])
  const [payments, setPayments] = useState([]) // parsed from the uploaded file: [{ name, amount, raw }]
  const [adhocKeywords, setAdhocKeywords] = useState(['level up'])
  const [adhocKeywordDraft, setAdhocKeywordDraft] = useState('')
  const [pastUploads, setPastUploads] = useState([]) // [{ id, uploaded_at, filename }] -- history list, not the full payments
  const [activeUploadId, setActiveUploadId] = useState(null) // which past upload (if any) is currently loaded
  const [lastAction, setLastAction] = useState(null) // { label, undo } -- covers every undoable action on this page, not just dismiss
  const [unmatchedSearch, setUnmatchedSearch] = useState('')
  const [unpaidSearch, setUnpaidSearch] = useState('')
  const [paidSearch, setPaidSearch] = useState('')
  const [addingNoteForStudent, setAddingNoteForStudent] = useState(null) // student object, or null
  const [athleteNotesByStudent, setAthleteNotesByStudent] = useState({}) // student_id -> [{id, note_text, created_at}], newest first
  const [quickNoteDraft, setQuickNoteDraft] = useState('')
  const [savingQuickNote, setSavingQuickNote] = useState(false)
  const [loading, setLoading] = useState(false)
  const [draggedPayment, setDraggedPayment] = useState(null)
  const [dragOverStudentId, setDragOverStudentId] = useState(null)
  const [selectedPaymentIdx, setSelectedPaymentIdx] = useState(null) // click-to-select alternative to drag & drop
  const [venueFilter, setVenueFilter] = useState('all') // all | krcentre_pka | derbymoore | moorways | krba
  const [missedTraining, setMissedTraining] = useState([]) // computed list, loaded on first visit to that tab
  const [stoppedStudents, setStoppedStudents] = useState([])
  const [stoppedLoaded, setStoppedLoaded] = useState(false)
  const [stoppedLoading, setStoppedLoading] = useState(false)
  const [selectedStopped, setSelectedStopped] = useState(new Set())
  const [stoppedSearch, setStoppedSearch] = useState('')
  const [holidayModalFor, setHolidayModalFor] = useState(null) // { id, name } of the student currently being given a holiday, or null
  const [confirmStopFor, setConfirmStopFor] = useState(null) // { memberId, studentId, name } currently confirming a "mark as stopped" action, or null
  const [stoppingInProgress, setStoppingInProgress] = useState(false)
  const [holidayForm, setHolidayForm] = useState({ name: '', start_date: '', end_date: '' })
  const [savingHoliday, setSavingHoliday] = useState(false)
  const [missedTrainingLoaded, setMissedTrainingLoaded] = useState(false)
  // Missed training filters -- remembered per person, reopen on their last choice
  const [mtGroup, setMtGroup] = useSyncedPreference('crm_missed_training_group', 'all')
  const [mtClass, setMtClass] = useSyncedPreference('crm_missed_training_class', 'all')
  const [bulkHoliday, setBulkHoliday] = useState(null)   // { name, start_date, end_date } while the bulk-holiday form is open
  const [savingBulkHoliday, setSavingBulkHoliday] = useState(false)
  const [mtShowHoliday, setMtShowHoliday] = useState(false)
  const [missedTrainingLoading, setMissedTrainingLoading] = useState(false)
  const [selectedMissed, setSelectedMissed] = useState(new Set())
  const [autoSendMissedTraining, setAutoSendMissedTraining] = useState(false)
  const [showMissedTrainingHelp, setShowMissedTrainingHelp] = useState(false)
  const [mtTemplates, setMtTemplates] = useState([
    { label: 'Template 1', body: '' },
    { label: 'Template 2', body: '' },
    { label: 'Template 3', body: '' },
    { label: 'Template 4', body: '' },
    { label: 'Template 5', body: '' },
  ])
  const [mtEditingIdx, setMtEditingIdx] = useState(null)
  const [mtTemplateDraft, setMtTemplateDraft] = useState({ label: '', body: '' })
  const [mtSavingTemplate, setMtSavingTemplate] = useState(false)
  const [mtSelectedTemplateIdx, setMtSelectedTemplateIdx] = useState(null)
  const [mtRecipientId, setMtRecipientId] = useState(null)
  const [mtRecipientSearch, setMtRecipientSearch] = useState('')
  const [birthdays, setBirthdays] = useState([]) // computed list, loaded on first visit to that tab
  const [birthdaysLoaded, setBirthdaysLoaded] = useState(false)
  const [enquiries, setEnquiries] = useState([])
  const [enquiriesLoaded, setEnquiriesLoaded] = useState(false)
  // 📥 banner at the top: enquiries still at the first stage (refreshes every minute and after any change)
  const [enqToContact, setEnqToContact] = useState({ count: 0, today: 0 })
  useEffect(() => {
    let stop = false
    const today = new Date().toISOString().slice(0, 10)
    const load = () => supabase.from('enquiries').select('id, enquiry_date').eq('status', 'not_started')
      .then(({ data, error }) => { if (!stop && !error) setEnqToContact({ count: data.length, today: data.filter(e => e.enquiry_date === today).length }) })
    load()
    const t = setInterval(load, 60000)
    return () => { stop = true; clearInterval(t) }
  }, [enquiries])
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState('all')
  const [enquiryMethodFilter, setEnquiryMethodFilter] = useState('all')
  const [leadSources, setLeadSources] = useState([])
  const [leadSourcesLoaded, setLeadSourcesLoaded] = useState(false)
  const [leadRange, setLeadRange] = useState('12m')   // 'Where they found us': last 3 months / 12 months / all time
  const [joinsStopsMembers, setJoinsStopsMembers] = useState([])
  const [joinsStopsLoaded, setJoinsStopsLoaded] = useState(false)
  const [trackersStats, setTrackersStats] = useState(null)
  // One shared breakdown selection for all 5 stat cards AND the graph
  // together -- holding any card cycles this same index, so e.g.
  // selecting PKA on one card shows PKA everywhere at once, rather
  // than each card being independently toggleable.
  const [trackersBreakdownIndex, setTrackersBreakdownIndex] = useState(0)
  const trackersHoldTimerRef = useRef(null)
  const trackersHoldFiredRef = useRef(false)
  const TRACKERS_BREAKDOWN_STEPS = [
    { key: 'all', label: null }, // null label means "use the card's own default label"
    { key: 'pka', label: 'PKA' },
    { key: 'krCentrePka', label: 'KR Centre PKA' },
    { key: 'derbyMoore', label: 'Derby Moore' },
    { key: 'moorways', label: 'Moorways' },
    { key: 'noClass', label: 'No class / pending' },
    { key: 'kr', label: 'KR' },
    { key: 'krba', label: 'KRBA' },
  ]
  function handleTrackersCardHoldDown() {
    trackersHoldFiredRef.current = false
    trackersHoldTimerRef.current = setTimeout(() => {
      trackersHoldFiredRef.current = true
      setTrackersBreakdownIndex(i => (i + 1) % TRACKERS_BREAKDOWN_STEPS.length)
    }, 450)
  }
  function handleTrackersCardHoldUp() {
    clearTimeout(trackersHoldTimerRef.current)
  }
  // A separate, unfiltered fetch just for the group lookup used by the
  // graph filter below -- the existing `students` state only keeps
  // active members, which would wrongly exclude Stopped members from
  // ever showing up in a filtered "Stopped" series.
  const [studentsForBreakdown, setStudentsForBreakdown] = useState([])
  useEffect(() => {
    fetchAllRows(() => supabase.from('students').select('id, member_id, discipline, is_kr, class_schedule, members(first_name, last_name)')).then(data => setStudentsForBreakdown(data))
  }, [])
  const [trainedPerDay, setTrainedPerDay] = useState([])
  const [chartClassesById, setChartClassesById] = useState({})
  const [attendanceRowsForChart, setAttendanceRowsForChart] = useState([]) // raw rows (with student_id), so the chart can re-filter per-group rather than only using the pre-aggregated by-day totals
  const [trainedPerDayLoaded, setTrainedPerDayLoaded] = useState(false)
  const [showNewEnquiryForm, setShowNewEnquiryForm] = useState(false)
  const [editingEnquiryId, setEditingEnquiryId] = useState(null)
  const [enquirySectionsOpen, setEnquirySectionsOpen] = useState({})   // all sections start collapsed
  // Enquiries: hold a card to select several, then send a template to them
  const [enqSel, setEnqSel] = useState([])
  const [enqSendOpen, setEnqSendOpen] = useState(false)
  const [parentReqCount, setParentReqCount] = useState(0)
  useEffect(() => {
    Promise.all([
      supabase.from('absence_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('contact_update_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ]).then(([a, c]) => setParentReqCount((a.count || 0) + (c.count || 0))).catch(() => {})
  }, [])
  const [enqTemplatesOpen, setEnqTemplatesOpen] = useState(false)
  const [enquiryTemplates, setEnquiryTemplates] = useState(DEFAULT_ENQUIRY_TEMPLATES)
  const enqHold = useRef(null)
  const enqHoldFired = useRef(false)
  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'crm_enquiry_message_templates').maybeSingle()
      .then(({ data }) => {
        if (!(Array.isArray(data?.value) && data.value.length)) return
        const { next, changed } = upgradeStarterTemplates(data.value)   // starter wording -> {who} style
        setEnquiryTemplates(next)
        if (changed) supabase.from('settings').upsert({ key: 'crm_enquiry_message_templates', value: next }, { onConflict: 'key' })
      })
  }, [])
  async function saveEnquiryTemplates(nextEnquiryOnes) {
    // the enquiry windows edit only the Enquiry group -- keep New starter / Stopped templates
    const next = [...enquiryTemplates.filter(t => kindOf(t) !== 'enquiry'), ...nextEnquiryOnes]
    setEnquiryTemplates(next)
    const error = await saveSetting('crm_enquiry_message_templates', next)
    if (error) alert('Could not save templates: ' + saveErrorText(error))
  }
  // 📋 history line on an enquiry (who did what, when)
  async function logEnquiryEvent(enqId, kind, detail) {
    const by = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || null
    const row = { enquiry_id: enqId, kind, detail: detail || null, by_name: by, created_at: new Date().toISOString() }
    setEnqEvents(m => m[enqId] ? { ...m, [enqId]: [row, ...m[enqId]] } : m)
    await supabase.from('enquiry_events').insert(row).then(() => {}, () => {})
  }
  // ✉️📞 any contact from the app (call / WhatsApp / text / template / "done another way"): counts as a contact,
  // a new enquiry moves to Contacted, it's logged, and the next follow-up is set for 3 days' time
  async function contactEnquiry(enq, kind, detail) {
    const now = new Date().toISOString()
    const nextStatus = enq.status === 'not_started' ? 'contacted' : enq.status
    const next = (enq.contact_count || 0) + 1
    const followUp = ['trial_booked'].includes(nextStatus) ? null : new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10)
    const patch = { contact_count: next, last_contacted_at: now, status: nextStatus, next_follow_up: followUp, updated_at: now }
    setEnquiries(prev => prev.map(e => e.id === enq.id ? { ...e, ...patch } : e))   // shows straight away
    let { error } = await supabase.from('enquiries').update(patch).eq('id', enq.id)
    if (error && /next_follow_up/.test(error.message)) { delete patch.next_follow_up; ({ error } = await supabase.from('enquiries').update(patch).eq('id', enq.id)) }
    logEnquiryEvent(enq.id, kind, detail || ({ call: 'Called', whatsapp: 'WhatsApp', text: 'Text', outside: 'Contacted outside the app', template: 'Template sent', email: 'Email' })[kind])
  }
  async function patchEnquiry(enq, patch, kind, detail) {
    setEnquiries(prev => prev.map(e => e.id === enq.id ? { ...e, ...patch } : e))
    const { error } = await supabase.from('enquiries').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', enq.id)
    if (error) return alert('Could not save: ' + error.message + (/next_follow_up|duplicate_of/.test(error.message) ? ' (run supabase_enquiry_automation.sql)' : ''))
    if (kind) logEnquiryEvent(enq.id, kind, detail)
  }
  async function loadEnquiryHistory(enqId) {
    if (enqEvents[enqId]) return setEnqEvents(m => { const x = { ...m }; delete x[enqId]; return x })   // second press hides it
    const { data } = await supabase.from('enquiry_events').select('*').eq('enquiry_id', enqId).order('created_at', { ascending: false }).limit(50)
    setEnqEvents(m => ({ ...m, [enqId]: data || [] }))
  }
  // duplicate: fold this enquiry's notes into the earlier one, then remove this one
  async function mergeEnquiryInto(dup) {
    const orig = enquiries.find(e => e.id === dup.duplicate_of)
    if (!orig) return alert("The earlier enquiry isn't in this list.")
    if (!confirm(`Merge into ${orig.name}'s earlier enquiry? Its notes are added there and this copy is removed.`)) return
    const notes = [orig.notes, dup.notes ? `(${dup.enquiry_date || ''} ${dup.contact_method || ''}) ${dup.notes}` : ''].filter(Boolean).join('\n')
    await supabase.from('enquiries').update({ notes, contact_email: orig.contact_email || dup.contact_email, contact_phone: orig.contact_phone || dup.contact_phone }).eq('id', orig.id)
    await supabase.from('enquiries').delete().eq('id', dup.id)
    setEnquiries(prev => prev.filter(e => e.id !== dup.id).map(e => e.id === orig.id ? { ...e, notes } : e))
    logEnquiryEvent(orig.id, 'note', `Merged a duplicate enquiry (${dup.contact_method || 'enquiry'} ${dup.enquiry_date || ''})`)
  }
  // A template sent: counts as a contact, and a new enquiry moves to Contacted
  async function enquiryTemplateSent(enq) { await contactEnquiry(enq, 'template') }
  const [viewingEnquiry, setViewingEnquiry] = useState(null)
  const [expandedEnquiryId, setExpandedEnquiryId] = useState(null)
  const [contactPopupFor, setContactPopupFor] = useState(null)
  const [standingOrderCheckMonth, setStandingOrderCheckMonth] = useState(null)
  const [enquiryDraft, setEnquiryDraft] = useState(null)
  const [savingEnquiry, setSavingEnquiry] = useState(false)
  const [linkingEnquiryId, setLinkingEnquiryId] = useState(null)
  const [memberLinkSearch, setMemberLinkSearch] = useState('')
  const [memberLinkResults, setMemberLinkResults] = useState([])
  const [importingFacebookLeads, setImportingFacebookLeads] = useState(false)
  const [facebookImportResult, setFacebookImportResult] = useState(null)
  const [emailingEnquiry, setEmailingEnquiry] = useState(null)
  const [enquiryEmailDraft, setEnquiryEmailDraft] = useState(null)
  const [sendingEnquiryEmail, setSendingEnquiryEmail] = useState(false)
  const [deletingEmailUid, setDeletingEmailUid] = useState(null)
  const [markingContactedUid, setMarkingContactedUid] = useState(null)
  const [selectedBirthdays, setSelectedBirthdays] = useState(new Set())
  const [showBdSendModal, setShowBdSendModal] = useState(false)
  const [showMtSendModal, setShowMtSendModal] = useState(false)
  const [autoSendBirthdays, setAutoSendBirthdays] = useState(false)
  const [showBirthdaysHelp, setShowBirthdaysHelp] = useState(false)
  const [bdTemplates, setBdTemplates] = useState([
    { label: 'Template 1', body: '' },
    { label: 'Template 2', body: '' },
    { label: 'Template 3', body: '' },
    { label: 'Template 4', body: '' },
    { label: 'Template 5', body: '' },
  ])
  const [bdEditingIdx, setBdEditingIdx] = useState(null)
  const [bdTemplateDraft, setBdTemplateDraft] = useState({ label: '', body: '' })
  const [bdSavingTemplate, setBdSavingTemplate] = useState(false)
  const [bdSelectedTemplateIdx, setBdSelectedTemplateIdx] = useState(null)
  const [bdRecipientId, setBdRecipientId] = useState(null)
  const [bdRecipientSearch, setBdRecipientSearch] = useState('')
  const [showMessagesHelp, setShowMessagesHelp] = useState(false)
  const [msgSelectedStudentIds, setMsgSelectedStudentIds] = useState(() => new Set())
  const [msgNameSearch, setMsgNameSearch] = useState('')
  const [msgBatchSending, setMsgBatchSending] = useState(false)
  const [msgTemplates, setMsgTemplates] = useState([
    { label: 'Template 1', body: '' },
    { label: 'Template 2', body: '' },
    { label: 'Template 3', body: '' },
    { label: 'Template 4', body: '' },
    { label: 'Template 5', body: '' },
  ])
  const [msgEditingIdx, setMsgEditingIdx] = useState(null)
  const [msgTemplateDraft, setMsgTemplateDraft] = useState({ label: '', body: '' })
  const [msgSavingTemplate, setMsgSavingTemplate] = useState(false)
  const [msgSelectedTemplateIdx, setMsgSelectedTemplateIdx] = useState(null)
  const [messagesSortKey, setMessagesSortKey] = useState('name')
  const [messagesGroupFilter, setMessagesGroupFilter] = useState('')
  const [messagesGroupFilterOpen, setMessagesGroupFilterOpen] = useState(false)
  const [inboxLoaded, setInboxLoaded] = useState(false)
  const [inboxLoading, setInboxLoading] = useState(false)
  const [inboxMessages, setInboxMessages] = useState([])
  const [emailFolder, setEmailFolder] = useState('INBOX') // 'INBOX' | 'Contacted' | 'Notes'
  const [addedToEnquiriesUids, setAddedToEnquiriesUids] = useState(() => new Set()) // session-only marker, turns the row green after a successful "Add to Enquiries"
  const [pendingDeleteUids, setPendingDeleteUids] = useState(() => new Set())
  const pendingDeleteTimers = useRef({})
  const [autoChecking, setAutoChecking] = useState(false)
  const [pendingMoveUids, setPendingMoveUids] = useState(() => new Set())
  const pendingMoveTimers = useRef({})
  const [pendingContactUids, setPendingContactUids] = useState(() => new Set())
  const pendingContactTimers = useRef({})
  const [inboxError, setInboxError] = useState(null)
  const [testEmailStatus, setTestEmailStatus] = useState(null) // null | 'sending' | 'sent' | 'error'
  const [openMessage, setOpenMessage] = useState(null) // full message detail once loaded, or null
  const [openMessageLoading, setOpenMessageLoading] = useState(false)
  const [openMessageError, setOpenMessageError] = useState(null)
  const [replyDraft, setReplyDraft] = useState(null) // { to, subject, body } while composing, or null
  const [replySending, setReplySending] = useState(false)
  const [messagesSortDir, setMessagesSortDir] = useState('asc')
  const [courses, setCourses] = useState([])
  const [coursesLoaded, setCoursesLoaded] = useState(false)
  const [editingCourse, setEditingCourse] = useState(null) // {} for new, or the course object
  const [courseForm, setCourseForm] = useState({ title: '', description: '', poster_url: '', start_date: '', end_date: '', location: '', price: '', message_text: '', repeat_type: 'none', repeat_count: 8, repeat_ends: 'count', repeat_until: '' })
  const [courseInterest, setCourseInterest] = useState({}) // course_id -> array of responses
  const [loadingInterestFor, setLoadingInterestFor] = useState(null)
  const [savingCourse, setSavingCourse] = useState(false)
  const [uploadingPoster, setUploadingPoster] = useState(false)
  const [expandedCourseId, setExpandedCourseId] = useState(null)
  const [showUploadHelp, setShowUploadHelp] = useState(false)
  const [templates, setTemplates] = useState([
    { label: 'Template 1', body: '' },
    { label: 'Template 2', body: '' },
    { label: 'Template 3', body: '' },
    { label: 'Template 4', body: '' },
    { label: 'Template 5', body: '' },
  ])
  const [templatesLoaded, setTemplatesLoaded] = useState(false)
  const [editingTemplateIdx, setEditingTemplateIdx] = useState(null) // index being edited, or null
  const [templateDraft, setTemplateDraft] = useState({ label: '', body: '' })
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [selectedTemplateIdx, setSelectedTemplateIdx] = useState(null)
  const [templateRecipientId, setTemplateRecipientId] = useState(null) // student id chosen to send the selected template to
  const [templateRecipientSearch, setTemplateRecipientSearch] = useState('')
  const [showStoppedHelp, setShowStoppedHelp] = useState(false)
  const [stTemplates, setStTemplates] = useState([
    { label: 'Template 1', body: '' },
    { label: 'Template 2', body: '' },
    { label: 'Template 3', body: '' },
    { label: 'Template 4', body: '' },
    { label: 'Template 5', body: '' },
  ])
  const [stEditingIdx, setStEditingIdx] = useState(null)
  const [stTemplateDraft, setStTemplateDraft] = useState({ label: '', body: '' })
  const [stSavingTemplate, setStSavingTemplate] = useState(false)
  const [stSelectedTemplateIdx, setStSelectedTemplateIdx] = useState(null)
  const [stRecipientId, setStRecipientId] = useState(null)
  const [stRecipientSearch, setStRecipientSearch] = useState('')

  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'crm_payment_reminder_templates').single()
      .then(({ data }) => {
        if (Array.isArray(data?.value) && data.value.length === 5) setTemplates(data.value)
        setTemplatesLoaded(true)
      })
    supabase.from('settings').select('value').eq('key', 'crm_missed_training_templates').single()
      .then(({ data }) => {
        if (Array.isArray(data?.value) && data.value.length === 5) setMtTemplates(data.value)
      })
    supabase.from('settings').select('value').eq('key', 'crm_birthday_templates').single()
      .then(({ data }) => {
        if (Array.isArray(data?.value) && data.value.length === 5) setBdTemplates(data.value)
      })
    supabase.from('settings').select('value').eq('key', 'crm_general_message_templates').single()
      .then(({ data }) => {
        if (Array.isArray(data?.value) && data.value.length === 5) setMsgTemplates(data.value)
      })
    supabase.from('settings').select('value').eq('key', 'crm_stopped_training_templates').single()
      .then(({ data }) => {
        if (Array.isArray(data?.value) && data.value.length === 5) setStTemplates(data.value)
      })
  }, [])

  async function saveTemplate(idx) {
    setSavingTemplate(true)
    const updated = templates.map((t, i) => i === idx ? { ...templateDraft } : t)
    const { error } = await supabase.from('settings').upsert({ key: 'crm_payment_reminder_templates', value: updated }, { onConflict: 'key' })
    setSavingTemplate(false)
    if (error) { alert('Error saving template: ' + error.message); return }
    setTemplates(updated)
    setEditingTemplateIdx(null)
  }

  // Reads a chosen image file into a data URL, stored directly in the
  // template object (same simple approach used for photo markers in
  // View IT) -- small marketing/reminder images only, not meant for
  // large files.
  function handleTemplateImageChange(e, setDraft) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setDraft(d => ({ ...d, image_data_url: reader.result, image_filename: file.name }))
    reader.readAsDataURL(file)
  }

  async function saveMtTemplate(idx) {
    setMtSavingTemplate(true)
    const updated = mtTemplates.map((t, i) => i === idx ? { ...mtTemplateDraft } : t)
    const { error } = await supabase.from('settings').upsert({ key: 'crm_missed_training_templates', value: updated }, { onConflict: 'key' })
    setMtSavingTemplate(false)
    if (error) { alert('Error saving template: ' + error.message); return }
    setMtTemplates(updated)
    setMtEditingIdx(null)
  }

  async function saveStTemplate(idx) {
    setStSavingTemplate(true)
    const updated = stTemplates.map((t, i) => i === idx ? { ...stTemplateDraft } : t)
    const { error } = await supabase.from('settings').upsert({ key: 'crm_stopped_training_templates', value: updated }, { onConflict: 'key' })
    setStSavingTemplate(false)
    if (error) { alert('Error saving template: ' + error.message); return }
    setStTemplates(updated)
    setStEditingIdx(null)
  }

  async function saveBdTemplate(idx) {
    setBdSavingTemplate(true)
    const updated = bdTemplates.map((t, i) => i === idx ? { ...bdTemplateDraft } : t)
    const { error } = await supabase.from('settings').upsert({ key: 'crm_birthday_templates', value: updated }, { onConflict: 'key' })
    setBdSavingTemplate(false)
    if (error) { alert('Error saving template: ' + error.message); return }
    setBdTemplates(updated)
    setBdEditingIdx(null)
  }

  async function saveMsgTemplate(idx) {
    setMsgSavingTemplate(true)
    const updated = msgTemplates.map((t, i) => i === idx ? { ...msgTemplateDraft } : t)
    const { error } = await supabase.from('settings').upsert({ key: 'crm_general_message_templates', value: updated }, { onConflict: 'key' })
    setMsgSavingTemplate(false)
    if (error) { alert('Error saving template: ' + error.message); return }
    setMsgTemplates(updated)
    setMsgEditingIdx(null)
  }

  async function loadCourses() {
    const { data } = await supabase.from('courses').select('*').order('start_date', { ascending: true })
    setCourses(data || [])
    setCoursesLoaded(true)
  }

  function startEditCourse(course) {
    setEditingCourse(course || {})
    setCourseForm(course
      ? { title: course.title, description: course.description || '', poster_url: course.poster_url || '', start_date: course.start_date, end_date: course.end_date || '', location: course.location || '', price: course.price || '', message_text: course.message_text || '', repeat_type: 'none', repeat_count: 8, repeat_ends: 'count', repeat_until: '' }
      : { title: '', description: '', poster_url: '', start_date: '', end_date: '', location: '', price: '', message_text: '', repeat_type: 'none', repeat_count: 8, repeat_ends: 'count', repeat_until: '' })
  }

  async function uploadCoursePoster(file) {
    setUploadingPoster(true)
    const path = `courses/${Date.now()}-${file.name}`
    const { error } = await supabase.storage.from('athlete-media').upload(path, file)
    if (!error) {
      const { data: urlData } = supabase.storage.from('athlete-media').getPublicUrl(path)
      setCourseForm(f => ({ ...f, poster_url: urlData.publicUrl }))
    } else {
      alert('Error uploading poster: ' + error.message)
    }
    setUploadingPoster(false)
  }

  async function saveCourse() {
    if (!courseForm.title || !courseForm.start_date) { alert('Please fill in at least a title and start date.'); return }
    if (courseForm.repeat_type !== 'none' && courseForm.repeat_ends === 'until' && !courseForm.repeat_until) {
      alert('Please pick an end date for the repeat, or switch it to "After N occurrences".')
      return
    }
    setSavingCourse(true)
    const { repeat_type, repeat_count, repeat_ends, repeat_until, ...base } = courseForm
    const payload = { ...base, end_date: base.end_date || null }
    let error

    if (editingCourse?.id) {
      ;({ error } = await supabase.from('courses').update(payload).eq('id', editingCourse.id))
    } else if (repeat_type === 'none') {
      ;({ error } = await supabase.from('courses').insert(payload))
    } else {
      // Repeating notices are generated as several real, independent
      // rows up front (rather than one row with "repeat" metadata),
      // so every other part of the app that already reads from the
      // courses table (calendar etc.) just sees normal individual
      // notices with no extra logic needed anywhere else.
      const groupId = crypto.randomUUID()
      const startBase = new Date(payload.start_date + 'T00:00:00')
      const endBase = payload.end_date ? new Date(payload.end_date + 'T00:00:00') : null
      function occurrenceDate(i) {
        const s = new Date(startBase)
        const e = endBase ? new Date(endBase) : null
        if (repeat_type === 'daily') { s.setDate(s.getDate() + i); if (e) e.setDate(e.getDate() + i) }
        else if (repeat_type === 'weekly') { s.setDate(s.getDate() + i * 7); if (e) e.setDate(e.getDate() + i * 7) }
        else if (repeat_type === 'monthly') { s.setMonth(s.getMonth() + i); if (e) e.setMonth(e.getMonth() + i) }
        else if (repeat_type === 'yearly') { s.setFullYear(s.getFullYear() + i); if (e) e.setFullYear(e.getFullYear() + i) }
        return { s, e }
      }
      // "Ends on a date" needs the actual occurrence count worked out
      // first, since the insert below builds a fixed-length array --
      // counts forward from the start date until an occurrence would
      // land past the chosen end date.
      let count
      if (repeat_ends === 'until') {
        const until = new Date(repeat_until + 'T00:00:00')
        count = 0
        while (occurrenceDate(count).s <= until && count < 260) count++ // 260 ~= 5 years of weekly notices, a sane upper bound against a mistyped far-future date
      } else {
        count = Math.max(1, repeat_count || 1)
      }
      const rows = Array.from({ length: count }, (_, i) => {
        const { s, e } = occurrenceDate(i)
        return { ...payload, start_date: s.toISOString().split('T')[0], end_date: e ? e.toISOString().split('T')[0] : null, recurring_group_id: groupId }
      })
      ;({ error } = await supabase.from('courses').insert(rows))
    }

    setSavingCourse(false)
    if (error) { alert('Error saving notice: ' + error.message); return }
    setEditingCourse(null)
    await loadCourses()
  }

  async function deleteCourse(id) {
    if (!confirm('Delete this course?')) return
    const { error } = await supabase.from('courses').delete().eq('id', id)
    if (error) { alert('Error deleting course: ' + error.message); return }
    setCourses(prev => prev.filter(c => c.id !== id))
  }

  const [gradingRequests, setGradingRequests] = useState([])
  const [gradingLoaded, setGradingLoaded] = useState(false)
  const [gradingLoading, setGradingLoading] = useState(false)
  const [approvingGradingId, setApprovingGradingId] = useState(null)
  const [gradingMsg, setGradingMsg] = useState(null)       // recipients for the 'grading approved' message
  const [gradingSel, setGradingSel] = useState([])          // ticked requests (group approve / message)
  // who a grading message goes to: the parent for a child, the student for an adult (contact from the form if needed)
  const gradingRecipient = r => {
    let extra = {}; try { extra = JSON.parse(r.notes || '{}') } catch { /* */ }
    const base = r.students ? recipientFromStudent(r.students) : { id: r.id, name: r.name || '', enquiry_for: { self: true, greeting: String(r.name || '').split(' ')[0] } }
    return { ...base, id: r.id, contact_phone: base.contact_phone || extra.contact_phone || r.phone || null, contact_email: base.contact_email || extra.contact_email || r.email || null }
  }
  const [gradingView, setGradingView] = useState('requests') // 'requests' | 'list'
  // grading list: drop-down filters on each column + which grading (date) it's for
  const [gradingCol, setGradingCol] = useState({ date: 'next', current: '', gradingFor: '', cls: '', coach: '', approved: '' })
  const [nextGradingDate, setNextGradingDate] = useState('')       // settings.grading_next_date -- new requests are filed under it
  const [editGradingDate, setEditGradingDate] = useState(null)
  const [gradingQ, setGradingQ] = useState('')               // type to search (name) -- both views
  const [gradingOkF, setGradingOkF] = useState('all')        // 'all' | 'waiting' (not OK'd) | 'ok' (coach OK'd)
  const [gradingApprF, setGradingApprF] = useState('all')    // 'all' | 'approved' | 'not' (admin approval)
  const [showSlots, setShowSlots] = useState(false)
  const [certLayoutOpen, setCertLayoutOpen] = useState(false), [certLayout, setCertLayout] = useState(null)   // 🏅 certificate positions   // 🕘 grading time slots panel
  const [gradeActionsOpen, setGradeActionsOpen] = useState(false), [gradeFilterOpen, setGradeFilterOpen] = useState(null)   // 📱 folded grading actions / filter pills
  const [gradingPaidF, setGradingPaidF] = useState('all')    // 'all' | 'paid' | 'unpaid' (grading fee)
  const [gradingSheet, setGradingSheet] = useState(null)     // request opened by tapping it
  const gradingNameOf = r => (r.students?.members ? `${r.students.members.first_name} ${r.students.members.last_name}` : (r.student_name || r.name || '')).toLowerCase()
  const gradingPass = r => (!gradingQ.trim() || gradingNameOf(r).includes(gradingQ.trim().toLowerCase()))
    && (gradingOkF === 'all' || (gradingOkF === 'ok' ? !!r.coach_ok : !r.coach_ok))
    && (gradingApprF === 'all' || (gradingApprF === 'approved' ? !!r.coach_approved : !r.coach_approved))
    && (gradingPaidF === 'all' || (gradingPaidF === 'paid' ? !!(r.fee && r.fee.paid + 0.001 >= r.fee.price && r.fee.price > 0) : !(r.fee && r.fee.paid + 0.001 >= r.fee.price && r.fee.price > 0)))
  const [resultsFor, setResultsFor] = useState(null)   // ✓ Grading done: the grading being recorded
  const [openGradingGroups, setOpenGradingGroups] = useState({})   // requests grouped by grading date, closed until pressed
  function gradingDateGroups() {
    const fmt = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB')
    const groups = {}
    // named lists (🥋 Black belt grading) first, then by date
    gradingRequests.filter(gradingPass).filter(r => !r.completed_at).forEach(r => { const k = r.grading_list ? `list:${r.grading_list}` : (r.grading_date || 'none'); (groups[k] ||= []).push(r) })
    return Object.entries(groups).sort(([a], [b]) => a.startsWith('list:') ? -1 : b.startsWith('list:') ? 1 : a === 'none' ? 1 : b === 'none' ? -1 : b.localeCompare(a))
      .map(([k, rows]) => {
        const listName = k.startsWith('list:') ? k.slice(5) : null, d = listName ? rows.find(r => r.grading_date)?.grading_date : null
        return { key: k, rows, listName, waiting: rows.filter(r => !r.coach_approved).length,
          label: listName ? `🥋 ${listName} · ${d ? fmt(d) : 'date TBC'}` : k === 'none' ? 'Next grading · date TBC' : `${fmt(k)} Grading` }
      })
  }
  // move ticked requests to the Black belt list / back to the next normal grading
  async function moveGradings(ids, toList) {
    if (!ids.length) return alert('Tick the requests to move first.')
    const patch = toList ? { grading_list: toList, grading_date: gradingRequests.find(r => r.grading_list === toList && r.grading_date)?.grading_date || null }
      : { grading_list: null, grading_date: nextGradingDate || null }
    const { error } = await supabase.from('grading_expressions').update(patch).in('id', ids)
    if (error) return alert('Could not move: ' + error.message + (/grading_list/.test(error.message) ? ' (run supabase_grading_black_list.sql)' : ''))
    setGradingRequests(prev => prev.map(r => ids.includes(r.id) ? { ...r, ...patch } : r))
    setGradingSel([])
  }
  // set (or change) the date of a named list -- everyone on it, and new requests that join it
  async function setListDate(listName) {
    const cur = gradingRequests.find(r => r.grading_list === listName && r.grading_date)?.grading_date || ''
    const d = prompt(`Date for the ${listName} (YYYY-MM-DD, blank = date TBC):`, cur)
    if (d == null) return
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d.trim())) return alert('Use the format YYYY-MM-DD, e.g. 2027-03-20')
    const v = d.trim() || null
    const { error } = await supabase.from('grading_expressions').update({ grading_date: v }).eq('grading_list', listName)
    if (error) return alert('Could not save: ' + error.message)
    await supabase.from('settings').upsert({ key: 'grading_black_date', value: v || '' }, { onConflict: 'key' })
    setGradingRequests(prev => prev.map(r => r.grading_list === listName ? { ...r, grading_date: v } : r))
  }
  const [gradingDisciplineFilter, setGradingDisciplineFilter] = useState('all')
  const [gradingApprovedOnly, setGradingApprovedOnly] = useState(false)
  const [gradingSelected, setGradingSelected] = useState({}) // id -> bool, defaults to selected
  const [krbaLevelsForGrading, setKrbaLevelsForGrading] = useState([])
  const [beltSizeRule, setBeltSizeRule] = useState({ threshold_age: 10, under_size: '240', over_size: '280' })
  const [editingBeltSizeRule, setEditingBeltSizeRule] = useState(false)
  const [beltStock, setBeltStock] = useState([]) // [{ size, belt, qty }]
  const [savingBeltSettings, setSavingBeltSettings] = useState(false)
  const [showBeltStock, setShowBeltStock] = useState(false)
  const [showOrderForm, setShowOrderForm] = useState(false)

  // Grading form: the name / age typed (saved in notes) -- shown when the request isn't linked to a student
  function gradingTypedName(r) { try { const n = typeof r.notes === 'string' ? JSON.parse(r.notes) : r.notes; return n?.name ? `${n.name}${n.age ? ` (age ${n.age})` : ''}` : null } catch { return null } }
  const [gradingLinking, setGradingLinking] = useState(null)   // { id, q, results }
  const [gradingEdit, setGradingEdit] = useState(null)         // { id, current_belt, grading_for } -- fixing a wrong grade
  async function saveGradingEdit() {
    const ge = gradingEdit
    if (!ge?.grading_for) return alert('Choose the grade they are grading for.')
    const { error } = await supabase.from('grading_expressions').update({ current_belt: ge.current_belt || null, grading_for: ge.grading_for }).eq('id', ge.id)
    if (error) return alert('Could not save: ' + error.message)
    setGradingRequests(prev => prev.map(r => r.id === ge.id ? { ...r, current_belt: ge.current_belt || null, grading_for: ge.grading_for } : r))
    setGradingEdit(null)
  }
  async function searchGradingLink(q) {
    setGradingLinking(g => ({ ...g, q }))
    if (q.trim().length < 2) return setGradingLinking(g => ({ ...g, results: [] }))
    const { data } = await supabase.from('students').select('id, discipline, pka_belt, members!inner(first_name, last_name, date_of_birth)')
      .or(`first_name.ilike.%${q.trim()}%,last_name.ilike.%${q.trim()}%`, { referencedTable: 'members' }).limit(8)
    setGradingLinking(g => g && g.q === q ? { ...g, results: data || [] } : g)
  }
  async function linkGradingStudent(reqId, studentId) {
    const { error } = await supabase.from('grading_expressions').update({ student_id: studentId }).eq('id', reqId)
    if (error) return alert('Could not link: ' + error.message)
    setGradingLinking(null); loadGradingRequests()
  }

  async function loadGradingRequests() {
    setGradingLoading(true)
    const cutoff = new Date()
    cutoff.setMonth(cutoff.getMonth() - 3)
    const cutoffStr = cutoff.toISOString().split('T')[0]

    const [{ data, error }, { data: settingsRows }] = await Promise.all([
      supabase
        .from('grading_expressions')
        .select('*, students(*, members(first_name, last_name, date_of_birth, email, phone))')
        .order('created_at', { ascending: false }),
      supabase.from('settings').select('key,value').in('key', ['krba_levels', 'grading_belt_size_rule', 'grading_belt_stock', 'grading_next_date']),
    ])
    if (error) { alert('Error loading grading requests: ' + error.message); setGradingLoading(false); return }

    const sm = Object.fromEntries((settingsRows || []).map(r => [r.key, r.value]))
    setKrbaLevelsForGrading(sm.krba_levels || [])
    if (sm.grading_belt_size_rule) setBeltSizeRule(sm.grading_belt_size_rule)
    setBeltStock(sm.grading_belt_stock || [])
    setNextGradingDate(typeof sm.grading_next_date === 'string' ? sm.grading_next_date : (sm.grading_next_date?.date || ''))

    const enriched = await Promise.all((data || []).map(async (r) => {
      if (!r.student_id) return { ...r, attendanceCount: null }
      const { count } = await supabase.from('attendance').select('*', { count: 'exact', head: true })
        .eq('student_id', r.student_id).gte('session_date', cutoffStr)
      return { ...r, attendanceCount: count ?? 0 }
    }))

    // which class(es) each student trains in, and who teaches them
    const sids = [...new Set(enriched.map(r => r.student_id).filter(Boolean))]
    let byStudent = {}
    if (sids.length) {
      const { data: asg } = await supabase.from('student_class_assignments').select('*, classes(name, day_of_week, start_time, instructor, age_category, discipline)').in('student_id', sids)
      const today = new Date().toISOString().split('T')[0]
      ;(asg || []).filter(a => a.classes && (!a.start_date || a.start_date <= today) && (!a.end_date || a.end_date >= today) && !/register/i.test(a.classes.name || ''))
        .forEach(a => { (byStudent[a.student_id] ||= []).push(a.classes) })
    }
    enriched.forEach(r => { r.trainClasses = mainFirst(byStudent[r.student_id] || [], r.students) })   // main lesson first
    // 💷 grading fee paid? (bookings taken in Sell -> Gradings, courses & Level Up)
    const gids = enriched.map(r => r.id)
    if (gids.length) {
      const { data: fb } = await supabase.from('fee_bookings').select('id, price, grading_request_id, fee_payments(amount)').in('grading_request_id', gids)
      const feeBy = Object.fromEntries((fb || []).map(b => [b.grading_request_id, { price: Number(b.price), paid: (b.fee_payments || []).reduce((n, p) => n + Number(p.amount || 0), 0), refunded: (b.fee_payments || []).filter(p => Number(p.amount) < 0).reduce((n, p) => n - Number(p.amount || 0), 0) }]))
      enriched.forEach(r => { r.fee = feeBy[r.id] || null })
    }
    setGradingRequests(enriched)
    setGradingSelected(Object.fromEntries(enriched.map(r => [r.id, true])))
    setGradingLoaded(true)
    setGradingLoading(false)
  }

  async function saveBeltSizeRule(rule) {
    setSavingBeltSettings(true)
    const { error } = await supabase.from('settings').upsert({ key: 'grading_belt_size_rule', value: rule }, { onConflict: 'key' })
    setSavingBeltSettings(false)
    if (error) { alert('Error saving: ' + error.message); return }
    setBeltSizeRule(rule)
    setEditingBeltSizeRule(false)
  }

  async function saveBeltStock(stock) {
    setSavingBeltSettings(true)
    const { error } = await supabase.from('settings').upsert({ key: 'grading_belt_stock', value: stock }, { onConflict: 'key' })
    setSavingBeltSettings(false)
    if (error) { alert('Error saving: ' + error.message); return }
    setBeltStock(stock)
  }

  // Builds the flat, sortable/groupable row list the Grading list view,
  // exports and printouts all share -- one place computing name/age/
  // band/belt-order/size so every output stays consistent with the others.
  function computeGradingRows() {
    return gradingRequests
      .filter(r => gradingDisciplineFilter === 'all' || r.discipline === gradingDisciplineFilter)
      .filter(r => !gradingApprovedOnly || r.coach_approved)
      .map(r => {
        const m = r.students?.members
        const dob = m?.date_of_birth
        const band = r.discipline === 'PKA' ? ageBandFor(dob) : 'KRBA'
        const orderIdx = beltOrderIndex(r.discipline, band, r.grading_for, krbaLevelsForGrading)
        // double (or more) grades: they need EVERY belt they pass -- e.g. Yellow -> Green = Orange + Green
        const order = r.discipline === 'PKA' ? (PKA_GRADE_ORDERS[band] || []) : []
        const ci = order.indexOf(r.current_belt), gi = order.indexOf(r.grading_for)
        const beltsNeeded = ci >= 0 && gi > ci + 1 ? order.slice(ci + 1, gi + 1) : [r.grading_for]
        return {
          ...r,
          beltsNeeded,
          clsLabel: (r.trainClasses || []).slice(0, 1).map(c => `${String(c.day_of_week || '').includes('/') ? c.day_of_week : (c.day_of_week || '').slice(0, 3)} ${String(c.start_time || '').slice(0, 5)} ${c.name}${c.age_category ? ` (${c.age_category})` : ''}`.trim()).join(''),   // main lesson
          coachLabel: (r.trainClasses || [])[0]?.instructor || '',
          name: m ? `${m.first_name} ${m.last_name}` : (gradingTypedName(r) || 'Unknown student'),
          age: ageFromDOB(dob),
          band,
          orderIdx,
          size: beltSizeFor(dob, beltSizeRule),
        }
      })
      .filter(gradingPass)
      .filter(r => {
        const f = gradingCol, d = f.date === 'next' ? nextGradingDate : f.date
        if (d === 'list:black') { if (r.grading_list !== 'Black belt grading') return false }
        else if (d && d !== 'all') { if (r.grading_list || (r.grading_date || '') !== (d === 'none' ? '' : d)) return false }
        if (f.current && (r.current_belt || '—') !== f.current) return false
        if (f.gradingFor && r.grading_for !== f.gradingFor) return false
        if (f.cls && !r.clsLabel.split(', ').includes(f.cls)) return false
        if (f.coach && !r.coachLabel.split(', ').includes(f.coach)) return false
        if (f.approved && (r.coach_approved ? 'yes' : 'no') !== f.approved) return false
        return true
      })
      .sort((a, b) => {
        const bandDiff = PKA_BAND_ORDER.indexOf(a.band) - PKA_BAND_ORDER.indexOf(b.band)
        if (bandDiff !== 0) return bandDiff
        return a.orderIdx - b.orderIdx
      })
  }

  function computeBeltTally(rows) {
    const tally = {}
    rows.forEach(r => {
      for (const belt of (r.beltsNeeded?.length ? r.beltsNeeded : [r.grading_for])) {   // double grades: one of each belt
        const key = `${r.size}__${belt}`
        if (!tally[key]) tally[key] = { size: r.size, belt, qty: 0, doubles: 0 }
        tally[key].qty++
        if ((r.beltsNeeded || []).length > 1) tally[key].doubles++
      }
    })
    return Object.values(tally).sort((a, b) => a.size.localeCompare(b.size) || a.belt.localeCompare(b.belt))
  }

  // the list's current filters as words, for titles / file names (e.g. "Coach GD · 21/11/2026")
  function gradingListTitleBits() {
    const d = gradingCol.date === 'next' ? nextGradingDate : (['all', 'none'].includes(gradingCol.date) ? '' : gradingCol.date)
    return [gradingCol.coach && `Coach ${gradingCol.coach}`, gradingCol.cls, d && new Date(d + 'T12:00:00').toLocaleDateString('en-GB')].filter(Boolean)
  }
  function exportGradingList(rows) {
    if (!rows.length) return alert('No students selected.')
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(rows.map(r => ({
      Name: r.name, Age: r.age ?? '', 'Age group': r.band, Discipline: r.discipline,
      'Current belt': r.current_belt || '', 'Grading for': r.grading_for, 'Belt size': r.size,
      Class: r.clsLabel || '', Coach: r.coachLabel || '',
      'Grading date': r.grading_date ? new Date(r.grading_date + 'T12:00:00').toLocaleDateString('en-GB') : '',
      Approved: r.coach_approved ? 'Yes' : 'No',
    })))
    XLSX.utils.book_append_sheet(wb, ws, 'Grading list')
    const bits = gradingListTitleBits().join('_').replace(/[^a-z0-9]+/gi, '_')
    XLSX.writeFile(wb, `grading_list${bits ? '_' + bits : ''}_${new Date().toISOString().split('T')[0]}.xlsx`)
  }
  // 📤 Send the selected requests to the coaches: each coach sees the ones from their own classes on
  // their Dashboard and OKs them (coach_ok). Admin still approves + messages the students as before.
  async function sendGradingToCoaches(rows) {
    const toSend = rows.filter(r => !r.coach_ok)
    if (!toSend.length) return alert(rows.length ? 'The coaches have already OK\'d all of these.' : 'No students selected.')
    const coaches = [...new Set(toSend.flatMap(r => (r.coachLabel || '').split(', ').filter(Boolean)))]
    if (!confirm(`Send ${toSend.length} grading request${toSend.length === 1 ? '' : 's'} to the coaches${coaches.length ? ` (${coaches.join(', ')})` : ''} to OK?\n\nEach coach sees the students from their own classes on their Dashboard.`)) return
    const now = new Date().toISOString()
    const { error } = await supabase.from('grading_expressions').update({ sent_to_coach_at: now }).in('id', toSend.map(r => r.id))
    if (error) return alert('Could not send: ' + error.message + (/sent_to_coach/.test(error.message) ? ' (run supabase_grading_coach_ok.sql first)' : ''))
    setGradingRequests(prev => prev.map(r => toSend.some(t => t.id === r.id) ? { ...r, sent_to_coach_at: now } : r))
    alert(`📤 Sent ${toSend.length} to the coaches.`)
  }
  // printable / save-as-PDF list of the selected students (e.g. one coach's students)
  function printGradingSelected(rows) {
    if (!rows.length) return alert('No students selected.')
    const esc = v => String(v ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
    const title = ['Grading list', ...gradingListTitleBits()].join(' — ')
    printGradingWindow(title, `<h1>${esc(title)}</h1><p>${rows.length} student${rows.length === 1 ? '' : 's'}</p>
      <table><tr><th>Name</th><th>Age</th><th>Current</th><th>Grading for</th><th>Class</th><th>Coach</th><th>Approved</th></tr>
      ${rows.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.age ?? '')}</td><td>${esc(r.current_belt || '—')}</td><td><b>${esc(r.grading_for)}</b></td><td>${esc(r.clsLabel || '')}</td><td>${esc(r.coachLabel || '')}</td><td>${r.coach_approved ? '✓' : ''}</td></tr>`).join('')}
      </table>`)
  }

  function exportOrderForm(rows) {
    const tally = computeBeltTally(rows)
    const stockMap = Object.fromEntries(beltStock.map(s => [`${s.size}__${s.belt}`, s.qty]))
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(tally.map(t => {
      const inStock = stockMap[`${t.size}__${t.belt}`] || 0
      return { Size: t.size, Belt: t.belt, Needed: t.qty, 'Of which double grades': t.doubles || '', 'In stock': inStock, 'To order': Math.max(0, t.qty - inStock) }
    }))
    XLSX.utils.book_append_sheet(wb, ws, 'Belt order form')
    XLSX.writeFile(wb, `belt_order_form_${new Date().toISOString().split('T')[0]}.xlsx`)
  }

  function printGradingWindow(title, bodyHtml) {
    const win = window.open('', '_blank')
    if (!win) { alert('Please allow pop-ups to print.'); return }
    win.document.write(`<html><head><title>${title}</title><style>
      body{font-family:sans-serif;padding:24px;color:#111;}
      h1{font-size:18px;margin-bottom:4px;} h2{font-size:14px;margin-top:24px;border-bottom:1px solid #ccc;padding-bottom:4px;}
      table{width:100%;border-collapse:collapse;margin-top:8px;}
      th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;font-size:12px;}
      th{background:#f0f0f0;}
    </style></head><body>${bodyHtml}</body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  // 🖨️ Examiners form -- the PKA "Grading Examiner's Form" layout: landscape, club / date / examiner across the top,
  // No · Name · Licence No · Last Grade · Grade Taken · Basics · Evasion · Power · 1–16 · Balance · Sparring · Speed · Result,
  // 29 rows a page (more students = more pages; blank rows to fill each page)
  async function printExaminersForm(rows, groupTitle = null) {
    const esc = v => String(v ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
    let club = 'KR Centre'
    try { const { data } = await supabase.from('settings').select('value').eq('key', 'club_name').maybeSingle(); if (data?.value) club = String(data.value).replace(/^"|"$/g, '') } catch { /* */ }
    const gd = rows.find(r => r.grading_date)?.grading_date || nextGradingDate
    const date = gd ? new Date(gd + 'T12:00:00').toLocaleDateString('en-GB') : ''
    // one sheet (or more) per age group, as before -- each group starts on a new page, numbering from 1
    const PER = 29, pages = []
    // a time slot's form = one group titled with the slot; otherwise one per age group
    const bands = groupTitle ? [groupTitle] : [...new Set(rows.map(r => r.band))]
    ;(bands.length ? bands : ['']).forEach(band => {
      const list = groupTitle ? rows : rows.filter(r => r.band === band)
      for (let i = 0; i < Math.max(list.length, 1); i += PER) pages.push({ band, start: i, list: list.slice(i, i + PER), part: Math.floor(i / PER) + 1, parts: Math.ceil(Math.max(list.length, 1) / PER) })
    })
    const nums = Array.from({ length: 16 }, (_, i) => i + 1)
    const head = `<tr class="h"><th class="no">No</th><th class="nm">Name</th><th class="sm">License<br>No</th><th class="gr">Last<br>Grade</th><th class="gr">Grade<br>Taken</th>
      <th class="sm">Basics</th><th class="sm">Evasion</th><th>Power</th>${nums.map(n => `<th class="n">${n}</th>`).join('')}<th class="sm">Balance</th><th class="sm">Sparring</th><th>Speed</th><th>Result</th></tr>`
    const body = pages.map(pg => {
      const list = pg.list
      const lines = Array.from({ length: PER }, (_, k) => {
        const r = list[k], n = pg.start + k + 1
        return `<tr><td class="no">${n}</td><td class="nm">${r ? esc(r.name) : ''}</td><td></td><td class="gr">${r ? esc(r.current_belt || '') : ''}</td><td class="gr">${r ? esc(r.grading_for || '') : ''}</td>
          <td></td><td></td><td></td>${nums.map(() => '<td></td>').join('')}<td></td><td></td><td></td><td></td></tr>`
      }).join('')
      return `<div class="page">${pg.band ? `<div class="grp">${esc(pg.band)}${pg.parts > 1 ? ` (${pg.part} of ${pg.parts})` : ''}</div>` : ''}<table>
        <tr class="top"><td colspan="6">NAME OF CLUB : <b>${esc(club)}</b></td><td colspan="8">DATE : <b>${esc(date)}</b></td><td colspan="14">EXAMINER’S NAME :</td></tr>
        ${head}${lines}</table><div class="foot">Grading Examiner’s Form${pg.band ? ` · ${esc(pg.band)}` : ''}</div></div>`
    }).join('')
    const win = window.open('', '_blank')
    if (!win) { alert('Please allow pop-ups to print.'); return }
    win.document.write(`<html><head><title>Grading Examiner's Form</title><style>
      @page { size: A4 landscape; margin: 10mm; }
      body { font-family: Arial, sans-serif; color: #000; margin: 0; }
      .page { page-break-after: always; } .page:last-child { page-break-after: auto; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      td, th { border: 1px solid #000; font-size: 9px; padding: 1px 3px; height: 15px; overflow: hidden; }
      td.nm, td.gr { font-size: 8.5px; line-height: 1.05; white-space: normal; word-break: break-word; }
      tr.top td { font-size: 11px; height: 26px; }
      tr.h th { font-weight: normal; font-size: 8px; text-align: center; line-height: 1.1; height: 22px; }
      th.no, td.no { width: 18px; text-align: left; } th.nm, td.nm { width: 19%; text-align: left; } th.gr { width: 7.5%; } th.sm { width: 4.6%; } th.n { width: 14px; font-size: 8.5px; }
      .foot { font-size: 9px; margin-top: 14px; }
      .grp { font-size: 13px; font-weight: bold; margin: 0 0 4px; }
    </style></head><body>${body}</body></html>`)
    win.document.close(); win.focus()
    setTimeout(() => win.print(), 400)
  }

  // 🏅 every certificate in one go (a certificate per belt for double grades), on the PKA certificate layout
  async function printAllCertificates(rows, test = false) {
    const certs = rows.flatMap(r => (r.beltsNeeded?.length ? r.beltsNeeded : [r.grading_for]).map(b => ({ name: r.name, belt: b, date: r.grading_date || nextGradingDate || null })))
    if (!certs.length && !test) return alert('Select the students first.')
    if (!test && !confirm(`Print ${certs.length} certificate${certs.length === 1 ? '' : 's'} (one per page, A5 landscape)?\n\nLoad the certificate paper face up the right way round first. Tip: do a test print first if you've not checked the positions.`)) return
    const layout = await loadCertLayout()
    printCertificates(test ? [certs[0] || { name: 'Leonardo Pang', belt: 'Purple', date: nextGradingDate || null }] : certs, layout, { test })
  }
  function printCertificateList(rows) {
    // double (or more) grades get a certificate for EVERY belt they pass (e.g. Orange AND Green)
    const esc = v => String(v ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
    const lines = rows.flatMap(r => (r.beltsNeeded?.length ? r.beltsNeeded : [r.grading_for]).map((b, i, all) => ({ name: r.name, belt: b, note: all.length > 1 ? `double grade (${i + 1} of ${all.length})` : '' })))
    let html = `<h1>Certificates to print</h1><p>${lines.length} certificate${lines.length === 1 ? '' : 's'} for ${rows.length} student${rows.length === 1 ? '' : 's'}</p><table><thead><tr><th>Name</th><th>New belt</th><th></th></tr></thead><tbody>`
    html += lines.map(l => `<tr><td>${esc(l.name)}</td><td>${esc(l.belt)}</td><td>${esc(l.note)}</td></tr>`).join('')
    html += '</tbody></table>'
    printGradingWindow('Certificate list', html)
  }


  async function approveGrading(id, quiet = false) {
    setApprovingGradingId(id)
    const by = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || 'Admin'
    let { error } = await supabase.from('grading_expressions').update({ coach_approved: true, coach_approved_by: by, coach_approved_at: new Date().toISOString() }).eq('id', id)
    if (error && /coach_approved_(by|at)/.test(error.message || '')) ({ error } = await supabase.from('grading_expressions').update({ coach_approved: true }).eq('id', id))
    setApprovingGradingId(null)
    if (error) { alert('Error approving: ' + error.message); return false }
    setGradingRequests(prev => prev.map(r => r.id === id ? { ...r, coach_approved: true, coach_approved_by: by } : r))
    // offer the 'grading approved' message straight away (not when approving a group -- that asks once at the end)
    if (!quiet) { const r = gradingRequests.find(x => x.id === id); if (r) setGradingMsg([gradingRecipient(r)]) }
    return true
  }
  async function approveSelectedGradings() {
    const picked = gradingRequests.filter(r => gradingSel.includes(r.id))
    for (const r of picked) if (!r.coach_approved) { const ok = await approveGrading(r.id, true); if (!ok) return }
    setGradingMsg(picked.map(gradingRecipient)); setGradingSel([])
  }

  async function deleteGradingRequest(id) {
    if (!confirm('Delete this grading request? This cannot be undone.')) return
    const { error } = await supabase.from('grading_expressions').delete().eq('id', id)
    if (error) { alert('Error deleting: ' + error.message); return }
    setGradingRequests(prev => prev.filter(r => r.id !== id))
  }

  async function loadCourseInterest(courseId) {
    setLoadingInterestFor(courseId)
    const { data } = await supabase.from('course_interest').select('*').eq('course_id', courseId).order('submitted_at', { ascending: false })
    const rows = data || []

    // Try to match each respondent to an existing student (this form is
    // open/anonymous -- just a name + email/phone typed in -- so there's
    // no guaranteed link). Email match first, then phone. If exactly one
    // member matches, pull their attendance for the last 3 months.
    const cutoff = new Date()
    cutoff.setMonth(cutoff.getMonth() - 3)
    const cutoffStr = cutoff.toISOString().split('T')[0]

    const enriched = await Promise.all(rows.map(async (r) => {
      let matches = []
      if (r.email) {
        const { data: m } = await supabase.from('members').select('id, first_name, last_name, students(id)').ilike('email', r.email)
        matches = m || []
      }
      if (matches.length === 0 && r.phone) {
        const { data: m } = await supabase.from('members').select('id, first_name, last_name, students(id)').eq('phone', r.phone)
        matches = m || []
      }
      if (matches.length !== 1) return { ...r, attendanceCount: null } // no match, or ambiguous -- treat as not an existing student
      const studentIds = (matches[0].students || []).map(s => s.id)
      if (studentIds.length === 0) return { ...r, attendanceCount: 0 }
      const { count } = await supabase.from('attendance').select('*', { count: 'exact', head: true })
        .in('student_id', studentIds).gte('session_date', cutoffStr)
      return { ...r, attendanceCount: count ?? 0 }
    }))

    setCourseInterest(prev => ({ ...prev, [courseId]: enriched }))
    setLoadingInterestFor(null)
  }

  async function confirmAttendance(interestId, courseId) {
    const { error } = await supabase.from('course_interest')
      .update({ status: 'confirmed', confirmed_at: new Date().toISOString() }).eq('id', interestId)
    if (error) { alert('Error confirming: ' + error.message); return }
    setCourseInterest(prev => ({
      ...prev,
      [courseId]: (prev[courseId] || []).map(r => r.id === interestId ? { ...r, status: 'confirmed', confirmed_at: new Date().toISOString() } : r),
    }))
  }

  useEffect(() => { loadData() }, [])

  // Runs any in-flight "deleted/moved/contacted, undo?" actions
  // immediately if this page/component ever unmounts mid-countdown
  // (e.g. navigating away), rather than silently discarding them.
  // Switching app or locking the phone pauses the page, so a delete / move still waiting out its
  // undo seconds never happened (the email came back). Do them straight away when the app is hidden.
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState !== 'hidden') return
      ;[pendingDeleteTimers, pendingMoveTimers, pendingContactTimers].forEach(ref =>
        Object.values(ref.current).forEach(({ timerId, run }) => { clearTimeout(timerId); run() }))
    }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', flush)
    return () => { document.removeEventListener('visibilitychange', flush); window.removeEventListener('pagehide', flush) }
  }, [])
  useEffect(() => () => {
    // Unmounting (e.g. navigating away from this page) used to just
    // cancel any pending delete/move/mark-contacted action outright --
    // silently discarding it as if it never happened, with no error or
    // confirmation either way. Now runs each one immediately instead,
    // so navigating away within the undo window doesn't lose the action.
    Object.values(pendingDeleteTimers.current).forEach(({ timerId, run }) => { clearTimeout(timerId); run() })
    Object.values(pendingMoveTimers.current).forEach(({ timerId, run }) => { clearTimeout(timerId); run() })
    Object.values(pendingContactTimers.current).forEach(({ timerId, run }) => { clearTimeout(timerId); run() })
  }, [])

  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'standing_order_adhoc_keywords').maybeSingle()
      .then(({ data }) => { if (data?.value?.length) setAdhocKeywords(data.value) })
  }, [])

  // Loads the data these three reminder banners need eagerly, rather
  // than waiting for someone to click into those tabs first -- the
  // whole point of a reminder is that it's visible without having to
  // go looking for it. Runs once students are available (missed
  // training / birthdays are both computed from that array).
  useEffect(() => {
    if (students.length === 0) return
    if (!missedTrainingLoaded) loadMissedTraining()
    if (!birthdaysLoaded) loadBirthdays()
  }, [students.length])

  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'standing_order_check_last_done').maybeSingle()
      .then(({ data }) => setStandingOrderCheckMonth(data?.value || null))
  }, [])

  async function markStandingOrderCheckDone() {
    const thisMonth = new Date().toISOString().slice(0, 7) // 'YYYY-MM'
    await supabase.from('settings').upsert({ key: 'standing_order_check_last_done', value: thisMonth }, { onConflict: 'key' })
    setStandingOrderCheckMonth(thisMonth)
  }

  async function saveAdhocKeywords(next) {
    setAdhocKeywords(next)
    await supabase.from('settings').upsert({ key: 'standing_order_adhoc_keywords', value: next }, { onConflict: 'key' })
  }
  const [soVenue, setSoVenue] = useState('kr-centre')   // staff: whose statements (separate lists)
  useEffect(() => { loadPastUploads(); setPayments([]); setActiveUploadId(null) }, [soVenue])

  async function loadPastUploads() {
    // Each venue has its OWN list of statements -- never mixed. Staff choose the venue (KR Centre by
    // default); a head coach only ever has his own venue's (the database limits it).
    let q = supabase.from('standing_order_uploads').select('*').order('uploaded_at', { ascending: false }).limit(30)
    if (!isHeadCoach) q = soVenue === 'kr-centre' ? q.or('venue.is.null,venue.eq.kr-centre') : q.eq('venue', soVenue)
    let { data, error } = await q
    if (error && soVenue === 'kr-centre') ({ data } = await supabase.from('standing_order_uploads').select('id, uploaded_at, filename').order('uploaded_at', { ascending: false }).limit(30))
    let up = data || []
    if (viewAs) { const sc = await viewAsVenueScope(viewAs); up = up.filter(u => sc?.venues?.has(u.venue)) }
    setPastUploads(up)
  }

  async function openPastUpload(id) {
    const { data, error } = await supabase.from('standing_order_uploads').select('payments').eq('id', id).single()
    if (error) { alert('Error opening this list: ' + error.message); return }
    setPayments(data.payments || [])
    setSelectedPaymentIdx(null)
    setActiveUploadId(id)
    setLastAction(null)
  }

  async function saveQuickNote() {
    if (!addingNoteForStudent || !quickNoteDraft.trim()) return
    setSavingQuickNote(true)
    const { data, error } = await supabase.from('athlete_notes_log').insert({
      student_id: addingNoteForStudent.id, note_text: quickNoteDraft.trim(), author_role: 'coach', visible_to_athlete: false,
    }).select().single()
    setSavingQuickNote(false)
    if (error) { alert('Error saving note: ' + error.message); return }
    setAthleteNotesByStudent(prev => ({
      ...prev,
      [addingNoteForStudent.id]: [data, ...(prev[addingNoteForStudent.id] || [])],
    }))
    setQuickNoteDraft('')
  }

  // Standing order check extras:
  //  • "Pays other coach" (students.pays_coach) -- they pay a coach directly; own list per coach, kept month to month
  //  • "Paid cash" -- this month only (settings 'standing_order_cash_paid' = { 'YYYY-MM': [student ids] })
  const [payCoachOptions, setPayCoachOptions] = useState(['Sara', 'Adele', 'Mark', 'George'])
  const [cashPaid, setCashPaid] = useState({})
  useEffect(() => {
    supabase.from('settings').select('key, value').in('key', ['pays_coach_options', 'standing_order_cash_paid']).then(({ data }) => {
      for (const r of data || []) {
        if (r.key === 'pays_coach_options' && Array.isArray(r.value) && r.value.length) setPayCoachOptions(r.value)
        if (r.key === 'standing_order_cash_paid' && r.value && typeof r.value === 'object') setCashPaid(r.value)
      }
    })
  }, [])
  const cashMonth = new Date().toISOString().slice(0, 7)
  async function setPaysCoach(studentId, coach) {
    const prior = students.find(x => x.id === studentId)?.pays_coach ?? null
    const { error } = await supabase.from('students').update({ pays_coach: coach }).eq('id', studentId)
    if (error) { alert('Could not save: ' + error.message + (/pays_coach/.test(error.message) ? '\n\n(Has supabase_standing_order_extras.sql been run?)' : '')); return }
    setStudents(prev => prev.map(x => x.id === studentId ? { ...x, pays_coach: coach } : x))
    setLastAction({ label: coach ? `Moved to "Pays ${coach}"` : 'Back to the main lists', undo: async () => {
      await supabase.from('students').update({ pays_coach: prior }).eq('id', studentId)
      setStudents(prev => prev.map(x => x.id === studentId ? { ...x, pays_coach: prior } : x))
    } })
  }
  async function setCash(studentId, paid) {
    const list = new Set(cashPaid[cashMonth] || [])
    paid ? list.add(studentId) : list.delete(studentId)
    const next = { ...cashPaid, [cashMonth]: [...list] }
    setCashPaid(next)
    const { error } = await supabase.from('settings').upsert({ key: 'standing_order_cash_paid', value: next }, { onConflict: 'key' })
    if (error) alert('Could not save: ' + error.message)
  }

  async function markSponsored(studentId, sponsored) {
    const priorValue = students.find(s => s.id === studentId)?.sponsored ?? false
    const { error } = await supabase.from('students').update({ sponsored }).eq('id', studentId)
    if (error) { alert('Error updating: ' + error.message); return }
    setStudents(prev => prev.map(s => s.id === studentId ? { ...s, sponsored } : s))
    setLastAction({
      label: sponsored ? 'Marked as sponsored' : 'Unmarked as sponsored',
      undo: async () => {
        await supabase.from('students').update({ sponsored: priorValue }).eq('id', studentId)
        setStudents(prev => prev.map(s => s.id === studentId ? { ...s, sponsored: priorValue } : s))
      },
    })
  }

  // Opens the device's native share sheet (Messages, WhatsApp, Email, etc.)
  // pre-filled with the given text. Falls back to copying to clipboard
  // on browsers/desktops without Web Share support. Empty text is
  // rejected up front -- navigator.share() throws for an empty/blank
  // string (no valid share data), and that error was previously
  // swallowed silently by the same catch used for "user cancelled",
  // making an empty template look identical to a working share sheet
  // that simply didn't open.
  // Opens the device's native share sheet (Messages, WhatsApp, Email, etc.)
  // pre-filled with the given text. Falls back to copying to clipboard
  // on browsers/desktops without Web Share support. Empty text is
  // rejected up front -- navigator.share() throws for an empty/blank
  // string (no valid share data), and that error was previously
  // swallowed silently by the same catch used for "user cancelled",
  // making an empty template look identical to a working share sheet
  // that simply didn't open.
  async function shareText(text) {
    if (!text || !text.trim()) {
      alert("This message is empty — add some text to the template first.")
      return
    }
    if (navigator.share) {
      try {
        await navigator.share({ text })
      } catch (e) {
        // AbortError = the person closed the share sheet themselves,
        // nothing to report. Anything else is a real failure worth
        // surfacing rather than silently swallowing.
        if (e.name !== 'AbortError') {
          console.error('Share failed:', e)
          alert('Could not open the share sheet: ' + (e.message || e.name))
        }
      }
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      alert('Share isn\'t supported on this browser — message copied to clipboard instead.')
    } catch {
      alert(text)
    }
  }

  // Loads the club mailbox's recent inbox via IMAP (list-inbox.js) --
  // also doubles as a straightforward way to check the mailbox
  // credentials are actually working, since a failure here surfaces a
  // clear error (e.g. wrong password) rather than needing to guess.
  async function loadInbox(folder = emailFolder) {
    setInboxLoading(true)
    setInboxError(null)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      const res = await fetch(`/.netlify/functions/list-inbox?folder=${encodeURIComponent(folder)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const result = await res.json()
      if (!res.ok || result.error) {
        setInboxError(result.error || res.statusText)
      } else {
        setInboxMessages(result.messages || [])
      }
    } catch (e) {
      setInboxError(e.message)
    }
    setInboxLoaded(true)
    setInboxLoading(false)
  }

  function switchEmailFolder(folder) {
    setEmailFolder(folder)
    setAddedToEnquiriesUids(new Set())
    loadInbox(folder)
  }

  // Sends a real test email to the club's own address -- a quick,
  // unambiguous way to confirm the SMTP side (sending) is working,
  // separate from the IMAP side (reading) that loadInbox checks.
  async function sendTestEmail() {
    setTestEmailStatus('sending')
    const ok = await sendRealEmail(
      'info@derbykickboxing.org.uk',
      'Test email from the app',
      `This is a test email sent from the CRM's Email tab at ${new Date().toLocaleString('en-GB')}, to confirm sending is working correctly.`
    )
    setTestEmailStatus(ok ? 'sent' : 'error')
  }

  // Opens a single inbox message, fetching its full body on demand
  // (the list view only ever loads headers, to keep it fast).
  // Some senders' emails include their own raw delivery headers
  // (Return-Path, Received, DKIM-Signature etc.) as if they were part
  // of the message body -- either a bug on the sending side, or (as
  // seen with a long DKIM signature) headers that fold across many
  // physical lines, which broke an earlier, simpler per-line check.
  // RFC822 headers reliably end at the first truly blank line no
  // matter how many lines they span, so that's the boundary used here
  // -- checking for several recognisable header field names before it
  // (rather than validating every line) means folded/wrapped headers
  // no longer trip this up.
  function stripLeadingRawHeaders(body) {
    if (!body) return body
    const blankLineIdx = body.search(/\r?\n\s*\r?\n/)
    if (blankLineIdx === -1) return body
    const headerChunk = body.slice(0, blankLineIdx)
    const knownHeaders = ['Return-Path:', 'Delivered-To:', 'Received:', 'DKIM-Signature:', 'Message-Id:', 'Message-ID:', 'X-Mailer:', 'Content-Type:', 'Content-Transfer-Encoding:', 'MIME-Version:', 'Envelope-to:', 'Envelope-from:', 'X-PHP-Script:', 'X-Spam-Status:', 'X-Spam-Score:']
    const matches = knownHeaders.filter(h => headerChunk.includes(h)).length
    if (matches < 3) return body
    const stripped = body.slice(blankLineIdx).replace(/^(\r?\n\s*)+/, '')
    return stripped.trim() ? stripped : "(This message's content couldn't be separated from its headers -- the raw text has been hidden rather than shown as-is.)"
  }

  async function openInboxMessage(uid) {
    setOpenMessage({ uid }) // shows the modal immediately with a loading state
    setOpenMessageLoading(true)
    setOpenMessageError(null)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      const res = await fetch(`/.netlify/functions/list-inbox?uid=${uid}&folder=${encodeURIComponent(emailFolder)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const result = await res.json()
      if (!res.ok || result.error) {
        setOpenMessageError(result.error || res.statusText)
      } else {
        const listEntry = inboxMessages.find(m => m.uid === uid)
        setOpenMessage({ ...result.message, body: stripLeadingRawHeaders(result.message.body), flagged: listEntry?.flagged || false })
      }
    } catch (e) {
      setOpenMessageError(e.message)
    }
    setOpenMessageLoading(false)
  }

  // Next/previous just move through the same ordered list already
  // showing on screen -- no need to re-fetch the whole inbox.
  function goToAdjacentMessage(direction) {
    if (!openMessage?.uid || inboxMessages.length === 0) return
    const idx = inboxMessages.findIndex(m => m.uid === openMessage.uid)
    if (idx === -1) return
    const nextIdx = idx + direction
    if (nextIdx < 0 || nextIdx >= inboxMessages.length) return
    setReplyDraft(null)
    openInboxMessage(inboxMessages[nextIdx].uid)
  }

  async function toggleStarOpenMessage() {
    if (!openMessage?.uid) return
    const newStarred = !openMessage.flagged
    setOpenMessage(prev => ({ ...prev, flagged: newStarred })) // optimistic
    setInboxMessages(prev => prev.map(m => m.uid === openMessage.uid ? { ...m, flagged: newStarred } : m))
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData?.session?.access_token
    const res = await fetch('/.netlify/functions/star-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ uid: openMessage.uid, starred: newStarred }),
    })
    if (!res.ok) {
      // revert on failure
      setOpenMessage(prev => ({ ...prev, flagged: !newStarred }))
      setInboxMessages(prev => prev.map(m => m.uid === openMessage.uid ? { ...m, flagged: !newStarred } : m))
    }
  }

  // Deletes the message from the actual mailbox via IMAP (not just
  // hiding it in this view) -- the delete-email function already
  // existed but was never wired up to anything in the UI.
  async function deleteOpenMessage() {
    if (!openMessage?.uid) return
    if (!confirm('Delete this email? This removes it from the mailbox permanently.')) return
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData?.session?.access_token
    const res = await fetch('/.netlify/functions/delete-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ uid: openMessage.uid, folder: emailFolder }),
    })
    const result = await res.json()
    if (!res.ok || result.error) { alert('Error deleting: ' + (result.error || res.statusText)); return }
    setInboxMessages(prev => prev.filter(m => m.uid !== openMessage.uid))
    setOpenMessage(null)
  }

  // A UK phone number found anywhere in the message body, so a
  // Text/Call button can appear without needing a structured "phone"
  // field on the email itself. Matches mobiles (07...) and landlines
  // (01/02/03...) alike -- both start with 0 (or +44) followed by 9-10
  // more digits, with optional spaces/dashes between groups (e.g.
  // "01332 123456", "0116-496 0123", "+44 7856 513738"). Text
  // messages/calls don't really apply to a landline, but the button
  // still shows for click-to-call convenience.
  function extractPhoneNumber(text) {
    if (!text) return null
    const match = text.match(/(?:\+44\s?|0)(?:\d[\s-]?){9,10}/)
    return match ? match[0].replace(/[\s-]/g, '') : null
  }

  // Adds (or updates) this sender as an Enquiries entry marked
  // "Contacted" -- a manual equivalent to the automatic add-on-inbox-
  // load, for explicitly logging that this exact email was dealt with.
  async function moveEmailToFolder(uid, targetFolder, sourceFolder = emailFolder) {
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData?.session?.access_token
    const res = await fetch('/.netlify/functions/move-email', {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ uid, targetFolder, sourceFolder }),
    })
    const result = await res.json().catch(() => ({}))
    if (!res.ok || result.error) throw new Error(result.error || res.statusText || 'Unknown error')
    return true
  }

  // Mark Contacted now uses the same undo window as Delete/Move to
  // Notes -- the row shows "Marked contacted" + Undo for a few
  // seconds; the actual Enquiries insert + IMAP folder move only
  // happen once that window passes uncancelled, and the email then
  // disappears from the main list (same as a move to Notes does).
  // Just the Enquiries insert/update, no folder move -- for emails
  // already sitting in Contacted/Notes (moving them again doesn't make
  // sense), separate from markContactedForMessage below which does both
  // together for a fresh Inbox message.
  // Website enquiry form emails ("… | Website Enquiry") arrive with the visitor's name and
  // email glued together in the sender, but the body has a clean line:
  //   ENQUIRY BY: Emilia Buxton, <emilia.buxton@gmail.com>, 07700 900000
  //   SUBJECT: Ladies Only Kickboxing Classes
  //   Message Body: …
  // Returns { name, email, phone, subject, message } or null.
  function parseWebsiteEnquiry(body) {
    if (!body) return null
    const m = body.match(/ENQUIRY BY:\s*([^,<\n]*?)\s*,\s*<?\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\s*>?\s*(?:,\s*([+0-9][0-9 ()-]{7,}))?/i)
    if (!m) return null
    const subj = body.match(/SUBJECT:\s*(.+)/i)
    const msgBody = body.match(/Message Body:([\s\S]*)/i)
    const msgText = msgBody ? msgBody[1].replace(/(^|\n)\s*--[\s\S]*$/, '').replace(/This e-mail was sent from[\s\S]*$/i, '').trim() : ''
    return {
      name: m[1].trim() || null,
      email: m[2].trim().toLowerCase(),
      phone: m[3] ? m[3].replace(/[\s()-]/g, '') : null,
      subject: subj ? subj[1].trim() : null,
      message: msgText || null,
    }
  }
  // Website schedule bookings ("New booking for event: Ladies Only"):
  //   User: Suraiyah lewis / Mail: name@x.com / Mail: 07514985769 / Event: Ladies Only / Day: Sunday / Time: 11.00 - 12.00
  function parseBookingEmail(body) {
    if (!body || !/Booking details/i.test(body)) return null
    const field = k => { const m = body.match(new RegExp(k + '\\s*:\\s*([^\\n]+)', 'i')); return m ? m[1].trim() : null }
    const email = (body.match(/Mail\s*:\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i) || [])[1] || null
    const phone = (body.match(/Mail\s*:\s*([+0-9][0-9 ()-]{7,})/i) || [])[1] || null
    if (!email && !phone) return null
    const event = field('Event'), day = field('Day'), time = field('Time'), where = field('Description 1')
    return {
      name: field('User'), email: email ? email.toLowerCase() : null, phone: phone ? phone.replace(/[\s()-]/g, '') : null,
      notes: `Booked online: ${[event, day && time ? `${day} ${time}` : day || time, where].filter(Boolean).join(', ')}`,
      booking: true,
      intro: { day, label: [event, day && time ? `${day} ${time}` : day || time, where].filter(Boolean).join(', ') },
    }
  }
  async function fetchMessageBody(msg) {
    if (msg.body !== undefined) return msg.body || ''
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData?.session?.access_token
    const res = await fetch(`/.netlify/functions/list-inbox?uid=${msg.uid}&folder=${encodeURIComponent(emailFolder)}`, { headers: { Authorization: `Bearer ${accessToken}` } })
    const result = await res.json()
    return result.message?.body || ''
  }
  // The enquiry fields for an email: website-form details when present, otherwise the sender
  async function enquiryDetailsFromEmail(msg) {
    const body = await fetchMessageBody(msg)
    const web = parseWebsiteEnquiry(body)
    const notesBase = msg.subject ? `From email: "${msg.subject}"` : 'From email'
    const booking = !web ? parseBookingEmail(body) : null
    if (booking) return {
      name: booking.name || booking.email?.split('@')[0] || 'Website booking', email: booking.email || msg.from, phone: booking.phone,
      notes: booking.notes, status: 'trial_booked',   // they've booked a session -> straight to Trial booked
      intro: booking.intro ? { intro_label: booking.intro.label, intro_date: nextDateForDay(booking.intro.day, msg.date ? new Date(msg.date) : new Date()) } : null,
      oldEmail: msg.from && booking.email && msg.from.toLowerCase() !== booking.email ? msg.from : null,
    }
    if (web) return {
      name: web.name || msg.fromName || web.email.split('@')[0], email: web.email, phone: web.phone || extractPhoneNumber(body),
      notes: web.subject ? `Website enquiry: ${web.subject}${web.message ? ` — ${web.message}` : ''}` : notesBase,
      // the scrambled address an earlier import may have saved (name glued onto the email)
      oldEmail: msg.from && msg.from.toLowerCase() !== web.email ? msg.from : null,
    }
    return { name: msg.fromName || msg.from.split('@')[0], email: msg.from, phone: extractPhoneNumber(body), notes: notesBase, oldEmail: null }
  }
  // Emailing / booking only ever moves an enquiry FORWARD (never back from Trial booked, Attended or Joined)
  function nextEnquiryStatus(current, hint) {
    const ORDER = ['not_started', 'contacted', 'trial_booked', 'attended', 'joined']
    const target = hint || 'contacted'
    if (!current || current === 'waiting_list' || current === 'not_interested' || String(current).startsWith('sent_')) return current || target
    return ORDER.indexOf(current) >= ORDER.indexOf(target) ? current : target
  }
  // Find an existing enquiry for this email -- including one saved earlier with the scrambled address
  // Same email but is it the same PERSON? Families share an email/phone (a second child, siblings),
  // so a different name means a NEW enquiry rather than updating someone else's.
  function samePersonAsEnquiry(existing, d) {
    if (!existing) return false
    const clean = n => String(n || '').toLowerCase().replace(/\b(mr|mrs|miss|ms|dr|mx)\.?\s+/g, '').replace(/[^a-z\s'-]/g, ' ').trim()
    const a = clean(existing.name), b = clean(d.name)
    if (!a || !b || /^\|/.test(existing.name || '') || existing.name === 'Unknown') return true   // no usable name: treat as the same
    const fa = a.split(/\s+/)[0], fb = b.split(/\s+/)[0]
    return a === b || fa === fb || a.includes(b) || b.includes(a)
  }

  async function findEnquiryForEmail(d) {
    // 1. exact address; 2. a saved address that ENDS with it (website emails glued the name onto
    // the front, e.g. 'AdamKowalewskima.kowalewska@yahoo.com'); 3. the scrambled sender itself.
    // Never errors on duplicates -- takes the most recent match.
    const pick = async q => { const { data } = await q.order('updated_at', { ascending: false }).limit(1); return data?.[0] || null }
    const cols = 'id, contact_phone, name, status, contact_email'
    const esc = v => String(v).replace(/[%_]/g, m => '\\' + m)
    return (await pick(supabase.from('enquiries').select(cols).ilike('contact_email', esc(d.email))))
      || (d.email ? await pick(supabase.from('enquiries').select(cols).ilike('contact_email', '%' + esc(d.email))) : null)
      || (d.oldEmail ? await pick(supabase.from('enquiries').select(cols).ilike('contact_email', esc(d.oldEmail))) : null)
  }



  // Re-reads recent website enquiry / booking emails (Inbox + Contacted) and repairs enquiries that
  // were saved with the scrambled sender: real name, clean email, phone number. Never moves status back.
  const [repairing, setRepairing] = useState(false)
  async function repairWebsiteEnquiries() {
    setRepairing(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      let fixed = 0, checked = 0, failed = 0
      for (const folder of ['INBOX', 'Contacted']) {
        const res = await fetch(`/.netlify/functions/list-inbox?folder=${encodeURIComponent(folder)}&limit=300`, { headers: { Authorization: `Bearer ${accessToken}` } })
        const result = await res.json()
        if (!res.ok || result.error) throw new Error(`${folder}: ${result.error || res.statusText}`)
        const msgs = (result.messages || []).filter(m => /website enquiry|new booking for event/i.test(m.subject || ''))
        for (const m of msgs) {
          checked++
          try {
          const r = await fetch(`/.netlify/functions/list-inbox?uid=${m.uid}&folder=${encodeURIComponent(folder)}`, { headers: { Authorization: `Bearer ${accessToken}` } })
          const full = await r.json()
          const msg = { ...m, body: full.message?.body || '' }
          const d = await enquiryDetailsFromEmail(msg)
          const existing = await findEnquiryForEmail(d)
          if (!existing) continue
          const badName = !existing.name || /^\|/.test(existing.name)
          const needs = badName || !existing.contact_phone || (existing.contact_email || '').toLowerCase() !== (d.email || '').toLowerCase()
          if (!needs) continue
          const { error } = await supabase.from('enquiries').update({
            contact_email: d.email, contact_phone: existing.contact_phone || d.phone || null,
            ...(badName && d.name ? { name: d.name } : {}),
            status: nextEnquiryStatus(existing.status, d.status), updated_at: new Date().toISOString(),
          }).eq('id', existing.id)
          if (!error) fixed++; else failed++
          } catch { failed++ }
        }
      }
      await loadEnquiries()
      alert(`Checked ${checked} website emails — repaired ${fixed} enquir${fixed === 1 ? 'y' : 'ies'}${failed ? ` (${failed} couldn't be read)` : ''}.`)
    } catch (e) {
      alert('Repair failed: ' + e.message)
    } finally { setRepairing(false) }
  }
  async function addToEnquiries(msg) {
    if (!msg?.from) return
    try {
      const d = await enquiryDetailsFromEmail(msg)
      const found = await findEnquiryForEmail(d)
      const existing = samePersonAsEnquiry(found, d) ? found : null
      if (found && !existing) d.notes = `${d.notes ? d.notes + '\n' : ''}Same email as the enquiry for ${found.name}.`
      if (existing) {
        const badName = !existing.name || /^\|/.test(existing.name) || existing.name === 'Unknown'
        const { error: updateErr } = await supabase.from('enquiries').update({
          status: nextEnquiryStatus(existing.status, 'not_started'),
          updated_at: new Date().toISOString(),
          contact_email: d.email,                                   // repairs a scrambled address
          contact_phone: existing.contact_phone || d.phone || null,  // don't overwrite an already-known number
          ...(badName && d.name ? { name: d.name } : {}),
        }).eq('id', existing.id)
        if (updateErr) throw updateErr
      } else {
        const { error: insertErr } = await supabase.from('enquiries').insert({
          name: d.name, contact_email: d.email, contact_phone: d.phone || null, contact_method: 'email',
          enquiry_date: msg.date ? new Date(msg.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          notes: d.notes, status: 'not_started', ...(d.intro || {}),
        })
        if (insertErr) throw insertErr
      }
      if (enquiriesLoaded) loadEnquiries()
      setAddedToEnquiriesUids(prev => new Set(prev).add(msg.uid))
    } catch (err) {
      alert("Couldn't add to Enquiries: " + err.message)
    }
  }

  function markContactedForMessage(msg) {
    if (!msg?.from || !msg?.uid) return
    setPendingContactUids(prev => new Set(prev).add(msg.uid))
    const run = async () => {
      delete pendingContactTimers.current[msg.uid]
      try {
        const d = await enquiryDetailsFromEmail(msg)
        const found = await findEnquiryForEmail(d)
        const existing = samePersonAsEnquiry(found, d) ? found : null
        if (found && !existing) d.notes = `${d.notes ? d.notes + '\n' : ''}Same email as the enquiry for ${found.name}.`
        let saveErr, note
        if (existing) {
          const badName = !existing.name || /^\|/.test(existing.name) || existing.name === 'Unknown'
          ;({ error: saveErr } = await supabase.from('enquiries').update({
            status: nextEnquiryStatus(existing.status, 'not_started'), updated_at: new Date().toISOString(), contact_email: d.email,
            contact_phone: existing.contact_phone || d.phone || null, ...(badName && d.name ? { name: d.name } : {}),
            ...(d.intro || {}),
          }).eq('id', existing.id))
          const stage = { not_started: 'Enquiries', contacted: 'Contacted', trial_booked: 'Trial booked', attended: 'Attended', joined: 'Joined', waiting_list: 'Waiting list', not_interested: 'Not interested' }[existing.status] || 'Sent to other venues'
          note = `${existing.name || d.name} was already in the CRM — under "${stage}" — so that enquiry was updated (no new card).`
        } else {
          ;({ error: saveErr } = await supabase.from('enquiries').insert({
            name: d.name, contact_email: d.email, contact_phone: d.phone || null, contact_method: 'email',
            enquiry_date: msg.date ? new Date(msg.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            notes: d.notes, status: 'not_started',   // every email goes into Enquiries as a NEW enquiry (booking emails too)
            ...(d.intro || {}),
          }))
          note = `✓ ${d.name || d.email} added to Enquiries.${found ? ` (Same email as ${found.name} — added as a separate enquiry.)` : ''}`
        }
        // nothing saved -> leave the email where it is and say why
        if (saveErr) throw new Error(saveErr.message)
        if (enquiriesLoaded) loadEnquiries()
        await moveEmailToFolder(msg.uid, 'Contacted')
        setInboxMessages(prev => prev.filter(x => x.uid !== msg.uid))
        setEmailNote(note)
        setTimeout(() => setEmailNote(n => n === note ? null : n), 9000)
      } catch (err) {
        alert("Couldn't send this email to Enquiries: " + err.message)
      }
      setPendingContactUids(prev => { const next = new Set(prev); next.delete(msg.uid); return next })
    }
    pendingContactTimers.current[msg.uid] = { timerId: setTimeout(run, 8000), run, until: Date.now() + 8000 }
  }
  const [emailNote, setEmailNote] = useState(null)   // where the last email went
  // ticks the "Undo (Xs)" countdown on rows waiting to go to Enquiries
  const [, setUndoTick] = useState(0)
  useEffect(() => {
    if (!pendingContactUids.size) return
    const t = setInterval(() => setUndoTick(n => n + 1), 1000)
    return () => clearInterval(t)
  }, [pendingContactUids.size])
  const undoSecs = uid => Math.max(0, Math.ceil(((pendingContactTimers.current[uid]?.until || 0) - Date.now()) / 1000))

  // Inbox preview: name + phone read from each email (website / booking enquiry formats too).
  // Filled in the background for the first 30 messages; cached for the session.
  const [previews, setPreviews] = useState(() => { try { return JSON.parse(sessionStorage.getItem('kc_email_previews') || '{}') } catch { return {} } })
  const previewKey = m => `${emailFolder}:${m.uid}`
  const previewOf = m => previews[previewKey(m)]
  useEffect(() => {
    if (tab !== 'email' || !inboxMessages.length) return
    let stop = false
    ;(async () => {
      for (const m of inboxMessages.slice(0, 30)) {
        if (stop) return
        const k = `${emailFolder}:${m.uid}`
        if (previews[k]) continue
        try {
          const d = await enquiryDetailsFromEmail(m)
          if (stop) return
          setPreviews(prev => {
            const next = { ...prev, [k]: { name: d.name, phone: d.phone || null } }
            try { sessionStorage.setItem('kc_email_previews', JSON.stringify(next)) } catch { /* full */ }
            return next
          })
        } catch { /* skip this one */ }
      }
    })()
    return () => { stop = true }
  }, [tab, emailFolder, inboxMessages.map(m => m.uid).join(',')])

  function undoMarkContacted(uid) {
    clearTimeout(pendingContactTimers.current[uid]?.timerId)
    delete pendingContactTimers.current[uid]
    setPendingContactUids(prev => { const next = new Set(prev); next.delete(uid); return next })
  }

  function markMessageContacted() {
    markContactedForMessage(openMessage)
    setOpenMessage(null)
  }

  // Move-to-Notes with the same undo window as delete -- the row shows
  // "Moved to Notes" + Undo for a few seconds; the actual IMAP move
  // only fires once that window passes uncancelled.
  function moveMessageToFolderWithUndo(msg, targetFolder) {
    if (!msg?.uid) return
    setPendingMoveUids(prev => new Set(prev).add(msg.uid))
    const run = async () => {
      delete pendingMoveTimers.current[msg.uid]
      try {
        await moveEmailToFolder(msg.uid, targetFolder)
        setInboxMessages(prev => prev.filter(x => x.uid !== msg.uid))
      } catch (err) {
        alert(`Couldn't move this email to ${targetFolder}: ` + err.message)
      }
      setPendingMoveUids(prev => { const next = new Set(prev); next.delete(msg.uid); return next })
    }
    pendingMoveTimers.current[msg.uid] = { timerId: setTimeout(run, 5000), run }
  }
  function undoMoveToNotes(uid) {
    clearTimeout(pendingMoveTimers.current[uid]?.timerId)
    delete pendingMoveTimers.current[uid]
    setPendingMoveUids(prev => { const next = new Set(prev); next.delete(uid); return next })
  }

  // Delete with an undo window instead of a blocking confirm() --
  // the row visually shows "Deleted" + Undo for a few seconds; the
  // actual IMAP delete only fires once that window passes uncancelled.
  function deleteEmailWithUndo(m) {
    setPendingDeleteUids(prev => new Set(prev).add(m.uid))
    // The actual action lives in its own function (not just inline in
    // the setTimeout) so that if the person navigates away from this
    // page before the undo window elapses, the unmount cleanup below
    // can run it immediately instead of just cancelling it outright --
    // previously, navigating away within the 5-second window silently
    // discarded the delete/move/contact action entirely, with nothing
    // ever actually happening and no error shown.
    const run = async () => {
      delete pendingDeleteTimers.current[m.uid]
      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      const res = await fetch('/.netlify/functions/delete-email', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ uid: m.uid, folder: emailFolder }),
      })
      if (res.ok) {
        setInboxMessages(prev => prev.filter(x => x.uid !== m.uid))
      } else {
        alert("Couldn't delete this message -- it's no longer marked as pending.")
      }
      setPendingDeleteUids(prev => { const next = new Set(prev); next.delete(m.uid); return next })
    }
    pendingDeleteTimers.current[m.uid] = { timerId: setTimeout(run, 5000), run }
  }

  function undoDeleteEmail(uid) {
    clearTimeout(pendingDeleteTimers.current[uid]?.timerId)
    delete pendingDeleteTimers.current[uid]
    setPendingDeleteUids(prev => { const next = new Set(prev); next.delete(uid); return next })
  }

  async function sendReply() {
    if (!replyDraft) return
    setReplySending(true)
    const ok = await sendRealEmail(replyDraft.to, replyDraft.subject, replyDraft.body)
    setReplySending(false)
    if (ok) {
      alert(`✓ Reply sent to ${replyDraft.to}`)
      await markEnquiryContactedByEmail(replyDraft.to)
      setReplyDraft(null)
      setOpenMessage(null)
    }
  }


  // via the send-email Netlify function -- an actual email that lands in the
  // recipient's inbox, not a mailto:/share-sheet handoff the person has to
  // action themselves.
  // Downloads the poster as its original, unmodified file -- a direct
  // blob transfer of the exact bytes stored, so there's zero quality
  // loss (no re-encoding/compression) when someone wants to edit and
  // re-upload an updated version.
  async function downloadPosterImage(course) {
    if (!course.poster_url) { alert('This course has no poster image set.'); return }
    try {
      const res = await fetch(course.poster_url)
      const blob = await res.blob()
      const ext = (course.poster_url.split('.').pop() || 'jpg').split('?')[0]
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${course.title.replace(/[^a-z0-9]/gi, '-')}-poster.${ext}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e) {
      alert('Could not download the image: ' + e.message)
    }
  }

  // Shares the ACTUAL poster image file (not just a link to it) via
  // the OS share sheet -- mailto:/sms:/wa.me links can never attach a
  // real file, only text and URLs, so this is the only way to send
  // the poster itself rather than a link to it.
  // Send the poster to the printers: shares the poster image with a ready-made print request,
  // and copies that request to the clipboard (many apps drop the text when an image is attached).
  const PRINT_REQUEST = 'Hi, can we have 50 of these printed in A5 and 10 in A4 please.\n\nMassive thanks\nKR Team'
  async function sendPosterToPrinters(course) {
    try { await navigator.clipboard.writeText(PRINT_REQUEST) } catch {}
    if (!course.poster_url || !navigator.canShare) {
      alert('Print request copied — paste it into your message to the printers' + (course.poster_url ? ' and attach the poster.' : '.'))
      return
    }
    try {
      const res = await fetch(course.poster_url)
      const blob = await res.blob()
      const ext = (course.poster_url.split('.').pop() || 'jpg').split('?')[0]
      const file = new File([blob], `${course.title.replace(/[^a-z0-9]/gi, '-')}-poster.${ext}`, { type: blob.type || 'image/jpeg' })
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `Print: ${course.title}`, text: PRINT_REQUEST })
        alert('Poster shared. The print request is also on your clipboard — paste it into the same chat if the app dropped it.')
      } else {
        alert('Print request copied — paste it into your message to the printers and attach the poster.')
      }
    } catch (err) {
      if (err?.name !== 'AbortError') alert('Print request copied — paste it into your message to the printers and attach the poster.')
    }
  }

  async function sharePosterFile(course) {
    if (!course.poster_url) { alert('This course has no poster image set.'); return }
    try {
      const res = await fetch(course.poster_url)
      const blob = await res.blob()
      const ext = (course.poster_url.split('.').pop() || 'jpg').split('?')[0]
      const file = new File([blob], `${course.title.replace(/[^a-z0-9]/gi, '-')}-poster.${ext}`, { type: blob.type || 'image/jpeg' })

      const interestUrl = `${window.location.origin}/course-interest?course_id=${course.id}`
      const caption = `${course.message_text || `Check out our upcoming course: ${course.title}`}\n\nExpress your interest here: ${interestUrl}`

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        // Many share targets (WhatsApp in particular) silently drop the
        // accompanying text/caption when a file is attached via the Web
        // Share API, keeping only the image -- a real platform
        // limitation, not something this code can force around. As a
        // reliable fallback, also copy the message onto the clipboard
        // so it can just be pasted into the same chat right after the
        // poster lands, even on a share target that dropped it.
        try { await navigator.clipboard.writeText(caption) } catch {}
        await navigator.share({ files: [file], title: course.title, text: caption })
        alert('Poster shared! Some apps drop the message text when sharing an image — it\'s been copied to your clipboard too, so just paste it into the same chat if it didn\'t come through.')
      } else {
        alert("This browser/device can't attach the actual image to a share — falling back to sharing the link instead.")
        await shareText(`${caption}\n${course.poster_url}`)
      }
    } catch (e) {
      if (e.name !== 'AbortError') alert('Could not share the poster: ' + e.message)
    }
  }

  async function sendRealEmail(to, subject, text, silent = false, imageDataUrl = null, imageFilename = null) {
    if (!to) { if (!silent) alert('No email address on file for this person.'); return false }
    if (!text || !text.trim()) { if (!silent) alert('This message is empty — add some text to the template first.'); return false }
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      const res = await fetch('/.netlify/functions/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ to, subject, text, imageDataUrl, imageFilename }),
      })
      const result = await res.json()
      if (!res.ok || result.error) { if (!silent) alert('Could not send email: ' + (result.error || res.statusText)); return false }
      return true
    } catch (e) {
      if (!silent) alert('Could not send email: ' + e.message)
      return false
    }
  }


  async function sharePaymentReminder(studentName, encodedMsgBody) {
    await shareText(decodeURIComponent(encodedMsgBody))
  }


  async function loadData() {
    setLoading(true)
    const [{ data: s }, { data: pl }, { data: notes }] = await Promise.all([
      // all students, in batches (one request stops at 1,000 rows -- some students were missing)
      fetchAllRows(() => supabase.from('students').select('id, student_ref, discipline, class_schedule, sponsored, pays_coach, guardian_name, pka_belt, krba_level, house_name, media_restriction, is_kr, is_pts, is_leader, is_coach, member_id, members(first_name, last_name, status, email, phone, date_of_birth, do_not_contact, joined_date, houses(name))').order('id')).then(data => ({ data })),
      supabase.from('payer_links').select('*'),
      supabase.from('athlete_notes_log').select('id, student_id, note_text, created_at').order('created_at', { ascending: false }),
    ])
    // active members, plus pending ones (newer members can already be paying)
    setStudents((s || []).filter(x => ['active', 'pending'].includes(x.members?.status)))
    setPayerLinks(pl || [])
    const grouped = {}
    ;(notes || []).forEach(n => { (grouped[n.student_id] ||= []).push(n) })
    setAthleteNotesByStudent(grouped)
    setLoading(false)
  }

  // "Missed training" = an active student with at least one assigned
  // class, whose most recent attendance record (of any class) is 28+
  // days ago -- or who has never attended at all despite being active
  // for 28+ days. Loaded on first visit to the tab, not on every page
  // load, since it's a heavier set of queries than the standing orders
  // check.

  // Missed training: put every selected student on holiday for a date range in one go
  // (e.g. a month when registers weren't taken at a venue) -- evens out their attendance stats.
  async function saveBulkHoliday() {
    const ids = [...selectedMissed]
    if (!ids.length || !bulkHoliday) return
    if (!bulkHoliday.start_date || !bulkHoliday.end_date) { alert('Please set both a From and To date.'); return }
    if (bulkHoliday.end_date < bulkHoliday.start_date) { alert('The To date must be on or after the From date.'); return }
    setSavingBulkHoliday(true)
    const rows = ids.map(id => ({ name: bulkHoliday.name.trim() || 'Holiday', start_date: bulkHoliday.start_date, end_date: bulkHoliday.end_date, student_id: id }))
    const { error } = await supabase.from('holidays').insert(rows)
    setSavingBulkHoliday(false)
    if (error) { alert('Error saving holidays: ' + error.message); return }
    alert(`Holiday saved for ${ids.length} student${ids.length === 1 ? '' : 's'} (${bulkHoliday.start_date} to ${bulkHoliday.end_date}).`)
    setBulkHoliday(null); setSelectedMissed(new Set())
    loadMissedTraining()
  }
  async function saveStudentHoliday() {
    if (!holidayModalFor) return
    if (!holidayForm.start_date || !holidayForm.end_date) { alert('Please set both a From and To date.'); return }
    if (holidayForm.end_date < holidayForm.start_date) { alert('The To date must be on or after the From date.'); return }
    setSavingHoliday(true)
    const { error } = await supabase.from('holidays').insert({
      name: holidayForm.name.trim() || 'Holiday',
      start_date: holidayForm.start_date,
      end_date: holidayForm.end_date,
      student_id: holidayModalFor.id,
    })
    setSavingHoliday(false)
    if (error) { alert('Error saving holiday: ' + error.message); return }
    alert(`Holiday saved for ${holidayModalFor.name}.`)
    setHolidayModalFor(null)
  }

  async function loadStoppedStudents() {
    setStoppedLoading(true)
    const { data, error } = await supabase
      .from('students')
      .select('*, members!inner(first_name, last_name, email, phone, do_not_contact, status)')
      .eq('members.status', 'stopped')
      .order('members(last_name)')
    if (error) { alert('Error loading stopped students: ' + error.message); setStoppedLoading(false); return }
    setStoppedStudents((data || []).filter(st => inPreview(st.id)))
    setStoppedLoaded(true)
    setStoppedLoading(false)
  }

  async function toggleDoNotContact(student) {
    const newValue = !student.members?.do_not_contact
    const { error } = await supabase.from('members').update({ do_not_contact: newValue }).eq('id', student.member_id)
    if (error) { alert('Error updating: ' + error.message); return }
    setStoppedStudents(prev => prev.map(s => s.id === student.id ? { ...s, members: { ...s.members, do_not_contact: newValue } } : s))
    // A do-not-contact person should never stay selected for a bulk send
    if (newValue) setSelectedStopped(prev => { const next = new Set(prev); next.delete(student.id); return next })
  }

  async function markAsStopped() {
    if (!confirmStopFor) return
    setStoppingInProgress(true)
    const { error } = await supabase.from('members').update({ status: 'stopped' }).eq('id', confirmStopFor.memberId)
    setStoppingInProgress(false)
    if (error) { alert('Error updating status: ' + error.message); return }
    // Remove them from the Missed Training list immediately -- they're
    // no longer "missing", they've actually stopped, which is a
    // different tab (Stopped training) entirely now.
    setMissedTraining(prev => prev.filter(r => r.student.id !== confirmStopFor.studentId))
    const stoppedRow = missedTraining.find(r => r.student.id === confirmStopFor.studentId)?.student
    if (stoppedRow) setMsgPrompt({ kind: 'stopped', recipients: [recipientFromStudent(stoppedRow)] })
    setConfirmStopFor(null)
    setStoppedLoaded(false) // force a fresh load next time that tab is opened, so this student shows up there
  }


  // Same groups as the trackers: PKA / KR Centre / Derby Moore / Moorways / No class / KR / KRBA
  const MT_GROUPS = [['all', 'All'], ['pka', 'PKA'], ['krCentrePka', 'KR Centre PKA'], ['derbyMoore', 'Derby Moore'], ['moorways', 'Moorways'], ['kr', 'KR'], ['krba', 'KRBA']]
  function mtInGroup(s, g) {
    if (g === 'all') return true
    if (g === 'pka') return s.discipline === 'PKA'
    if (g === 'krCentrePka') return s.discipline === 'PKA' && !!s.class_schedule && s.class_schedule !== 'Moorways' && s.class_schedule !== 'Derby Moore'
    if (g === 'derbyMoore') return s.class_schedule === 'Derby Moore'
    if (g === 'moorways') return s.class_schedule === 'Moorways'
    if (g === 'kr') return !!s.is_kr
    if (g === 'krba') return s.discipline === 'KRBA'
    return true
  }
  const missedInGroup = missedTraining.filter(r => mtInGroup(r.student, mtGroup))
  const missedShown = missedInGroup.filter(r => mtClass === 'all' || r.classes.some(c => c.id === mtClass))
  // On-holiday students don't count as missing: excluded from every count and collapsed under their own row
  const missedActiveCount = missedTraining.filter(r => !r.onHoliday).length
  const mtActiveRows = missedShown.filter(r => !r.onHoliday)
  const mtHolidayRows = missedShown.filter(r => r.onHoliday)
  const mtClassList = (() => {
    const map = {}
    missedInGroup.filter(r => !r.onHoliday).forEach(r => r.classes.forEach(c => { (map[c.id] ||= { c, n: 0 }).n++ }))
    const DAY = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 }
    return Object.values(map).sort((a, b) => (DAY[a.c.day_of_week] || 9) - (DAY[b.c.day_of_week] || 9) || String(a.c.start_time).localeCompare(String(b.c.start_time)))
  })()
  async function loadMissedTraining() {
    setMissedTrainingLoading(true)
    const [{ data: assignments }, attendance, { data: holidayRows }] = await Promise.all([
      supabase.from('student_class_assignments').select('*, classes(id, name, day_of_week, start_time)'),
      // Paginated -- attendance already has 1800+ rows, well past
      // Supabase's default 1000-row cap on an unpaginated query.
      // Ordered newest-first, an unpaginated fetch here would keep
      // only the 1000 most recent attendance rows overall, so anyone
      // who genuinely hasn't trained in a long time could have their
      // real last-attended date fall outside that window and get
      // wrongly treated as having "never attended at all" instead of
      // showing how long they've actually been missing.
      fetchAllRows(() => supabase.from('attendance').select('student_id, session_date').order('session_date', { ascending: false })),
      supabase.from('holidays').select('student_id, class_id, start_date, end_date'),
    ])
    const currentAsg = (assignments || []).filter(a => !isPastAssignment(a)) // ended classes don't count any more
    const assignedStudentIds = new Set(currentAsg.map(a => a.student_id))
    const classesByStudent = {}
    ;currentAsg.forEach(a => { if (a.classes) (classesByStudent[a.student_id] ||= []).push(a.classes) })
    const lastAttendedByStudent = {}
    attendance.forEach(a => {
      if (!lastAttendedByStudent[a.student_id]) lastAttendedByStudent[a.student_id] = a.session_date
    })
    // Uses local date components rather than toISOString(), which
    // converts to UTC first -- during BST (UTC+1), anything in the
    // first hour after midnight would otherwise read back as
    // yesterday's date, subtly shifting the cutoff and the holiday
    // check for that narrow window each day.
    function localDateStr(d) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - 28)
    const cutoffStr = localDateStr(cutoff)
    const todayStr = localDateStr(new Date())
    const onHolidayStudentIds = new Set(
      (holidayRows || []).filter(h => h.start_date <= todayStr && todayStr <= h.end_date).map(h => h.student_id)
    )

    const results = students
      .filter(s => assignedStudentIds.has(s.id))
      .map(s => {
        const lastDate = lastAttendedByStudent[s.id] || null
        // 4 weeks of TRAINING time: holiday days (club-wide, their own, or all their classes off)
        // don't count, so a back-dated holiday pushes the cut-off back by the same number of days
        const classIds = (classesByStudent[s.id] || []).map(c => c.id)
        let studentCutoff = cutoffStr
        {
          const d = new Date(); let counted = 0, guard = 0
          while (counted < 28 && guard < 400) {
            d.setDate(d.getDate() - 1); guard++
            if (!isDateOnHoliday(localDateStr(d), holidayRows || [], classIds, s.id)) counted++
          }
          studentCutoff = localDateStr(d)
        }
        if (lastDate && lastDate >= studentCutoff) return null // trained within 4 training weeks, not missing
        if (!lastDate) {
          // Never attended: only "missing" once they've had 4 weeks of training time since they were
          // due to start (class start date / when they were put in the class / join date), not counting
          // holiday days. Someone just put in a class, or holidayed for the whole time, isn't missing yet.
          const starts = currentAsg.filter(a => a.student_id === s.id).map(a => String(a.start_date || a.created_at || '').slice(0, 10)).filter(Boolean)
          const since = starts.length ? starts.sort()[0] : (s.members?.joined_date || null)
          if (since && since >= studentCutoff) return null
        }
        const weeksMissed = lastDate
          ? Math.floor((Date.now() - new Date(lastDate).getTime()) / (7 * 24 * 60 * 60 * 1000))
          : null // never attended at all
        return { student: s, lastDate, weeksMissed, onHoliday: onHolidayStudentIds.has(s.id), classes: classesByStudent[s.id] || [] }
      })
      .filter(Boolean)
      // On-holiday students sort to the bottom as their own group,
      // rather than mixed in by weeks-missed like everyone else --
      // being away explains the gap, so it's not really the same kind
      // of "missing" as someone who's just stopped showing up.
      .sort((a, b) => {
        if (a.onHoliday !== b.onHoliday) return a.onHoliday ? 1 : -1
        return (b.weeksMissed ?? 999) - (a.weeksMissed ?? 999)
      })

    setMissedTraining(results.filter(r => inPreview(r.student.id)))
    setMissedTrainingLoaded(true)
    setMissedTrainingLoading(false)
  }

  // Upcoming birthdays -- any active student whose next birthday
  // (this year, or next year if it's already passed) falls within the
  // next 28 days. Purely computed from date_of_birth already loaded
  // with students, so no extra queries needed.
  // Daily enquiry-count bar chart, respecting the method filter --
  // last 30 days, matching the app's existing hand-rolled SVG chart
  // style rather than pulling in a charting library.
  function EnquiriesDailyChart({ enquiries, methodFilter }) {
    const days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (29 - i)); return d.toISOString().split('T')[0]
    })
    const filtered = methodFilter === 'all' ? enquiries : enquiries.filter(e => e.contact_method === methodFilter)
    const counts = days.map(day => filtered.filter(e => e.enquiry_date === day).length)
    const maxCount = Math.max(1, ...counts)
    const w = 600, h = 140, pad = { t: 10, r: 10, b: 24, l: 24 }
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b
    const barW = iw / days.length
    return (
      <div className="hscroll-area" style={{ overflowX: 'auto', marginBottom: 16 }}>
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', minWidth: 320, height: 'auto' }}>
          {[0, 0.5, 1].map((t, i) => {
            const yv = pad.t + ih * (1 - t)
            return <g key={i}>
              <line x1={pad.l} x2={pad.l + iw} y1={yv} y2={yv} stroke="var(--border)" strokeWidth="0.5" />
              <text x={pad.l - 4} y={yv + 3} textAnchor="end" fontSize="8" fill="var(--text-tertiary)">{Math.round(maxCount * t)}</text>
            </g>
          })}
          {days.map((day, i) => {
            const barH = (counts[i] / maxCount) * ih
            return (
              <g key={day}>
                <rect x={pad.l + i * barW + 1} y={pad.t + ih - barH} width={Math.max(1, barW - 2)} height={barH} fill="#378ADD" rx="1" />
                {i % 5 === 0 && (
                  <text x={pad.l + i * barW + barW / 2} y={h - 6} textAnchor="middle" fontSize="7" fill="var(--text-tertiary)">
                    {new Date(day + 'T12:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
    )
  }

  // How actual members said they found the club, straight from the
  // join forms' own "How did you hear about us?" question -- this
  // covers everyone who joined, not just people who went through a
  // manually-logged call/text/email enquiry first (e.g. someone who
  // just walked in and filled the form on the spot).
  // Raw hear_about values are messier than the clean list of options
  // the join form offers -- variants like "Facebook Ads", "Facebook",
  // even garbled ones with stray spaces or ligature characters split
  // into the text ("F acebook", "Sear ch", "Leaﬂet") all needed
  // folding into the same category, or the breakdown fragments into
  // near-duplicate rows for what's really the same answer.
  function normalizeHearAboutSource(raw) {
    if (!raw || !raw.trim()) return 'Not recorded'
    const clean = raw.toLowerCase().replace(/ﬂ/g, 'fl').replace(/\s+/g, '')
    if (clean.includes('facebook') || clean.includes('instagram') || clean.includes('socialmedia')) return 'Social Media'
    if (clean.includes('wordofmouth') || clean === 'word') return 'Word of Mouth'
    if (clean.includes('search') || clean.includes('google')) return 'Search Engine (Google etc)'
    if (clean.includes('leaflet') || clean.includes('poster')) return 'Leaflet/Poster'
    if (clean.includes('walked')) return 'Walked Past'
    if (clean === 'other') return 'Other'
    return raw.trim() // anything genuinely unrecognised shows as-is, rather than being silently hidden
  }

  function loadLeadSources(range = leadRange) {
    supabase.from('membership_forms').select('*').then(({ data }) => {
      const counts = {}
      const from = range === 'all' ? null : (() => { const d = new Date(); d.setMonth(d.getMonth() - (range === '3m' ? 3 : 12)); return d.toISOString() })()
      for (const row of (data || []).filter(r => !from || ((r.created_at || r.submitted_at) && (r.created_at || r.submitted_at) >= from))) {
        const key = normalizeHearAboutSource(row.hear_about)
        counts[key] = (counts[key] || 0) + 1
      }
      const sorted = Object.entries(counts).map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count)
      setLeadSources(sorted)
      setLeadSourcesLoaded(true)
    })
  }

  // Moved here from Trackers -- same underlying data/logic, just
  // living alongside the other Enquiries-tab charts now instead.
  function loadJoinsVsStops() {
    fetchAllRows(() => supabase.from('members').select('id, first_name, last_name, joined_date, status, stopped_at')).then(data => {
      setJoinsStopsMembers(data)
      setJoinsStopsLoaded(true)
    })
  }

  function loadTrainedPerDay() {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 30)
    supabase.from('classes').select('*').then(({ data }) => setChartClassesById(Object.fromEntries((data || []).map(c => [c.id, c]))))
    supabase.from('attendance').select('student_id, session_date, class_id, attendance_type').gte('session_date', cutoff.toISOString().split('T')[0]).then(({ data }) => {
      setAttendanceRowsForChart((data || []).filter(isTrainingRow))
      const byDay = {}
      for (const row of data || []) {
        if (!row.session_date) continue
        byDay[row.session_date] = byDay[row.session_date] || new Set()
        byDay[row.session_date].add(row.student_id)
      }
      setTrainedPerDay(Object.entries(byDay).map(([date, students]) => ({ date, count: students.size })))
      setTrainedPerDayLoaded(true)
    })
  }

  function JoinsVsStopsChart({ allMembers }) {
    const timelineMap = {}
    allMembers.forEach(m => {
      if (m.joined_date) {
        const key = m.joined_date
        timelineMap[key] = timelineMap[key] || { date: key, joined: 0, stopped: 0 }
        timelineMap[key].joined++
      }
      if (m.stopped_at) {
        const key = m.stopped_at.split('T')[0]
        timelineMap[key] = timelineMap[key] || { date: key, joined: 0, stopped: 0 }
        timelineMap[key].stopped++
      }
    })
    const timeline = Object.values(timelineMap).sort((a, b) => b.date.localeCompare(a.date))

    const monthMap = {}
    timeline.forEach(t => {
      const monthKey = t.date.slice(0, 7)
      monthMap[monthKey] = monthMap[monthKey] || { month: monthKey, joined: 0, stopped: 0 }
      monthMap[monthKey].joined += t.joined
      monthMap[monthKey].stopped += t.stopped
    })
    const months = Object.values(monthMap).sort((a, b) => a.month.localeCompare(b.month)).slice(-12)
    const maxMonthCount = Math.max(1, ...months.map(m => Math.max(m.joined, m.stopped)))

    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 130, borderBottom: '1px solid var(--border)', paddingBottom: 4, overflowX: 'auto' }}>
          {months.map(m => (
            <div key={m.month} style={{ flex: 1, minWidth: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 100 }}>
                <div title={`${m.joined} joined`} style={{ width: 10, minHeight: m.joined ? 3 : 0, height: `${(m.joined / maxMonthCount) * 90}px`, background: '#1D9E75', borderRadius: '2px 2px 0 0' }} />
                <div title={`${m.stopped} stopped`} style={{ width: 10, minHeight: m.stopped ? 3 : 0, height: `${(m.stopped / maxMonthCount) * 90}px`, background: '#E24B4A', borderRadius: '2px 2px 0 0' }} />
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
          {months.map(m => (
            <div key={m.month} style={{ flex: 1, minWidth: 32, textAlign: 'center', fontSize: 9, color: 'var(--text-secondary)' }}>
              {new Date(m.month + '-02').toLocaleDateString(undefined, { month: 'short' })}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 16, marginTop: 10, fontSize: 11, color: 'var(--text-secondary)' }}>
          <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#1D9E75', borderRadius: 2, marginRight: 4 }} />Joined</span>
          <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#E24B4A', borderRadius: 2, marginRight: 4 }} />Stopped</span>
        </div>

        <div style={{ marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-secondary)' }}>By date</div>
          <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {timeline.length === 0 ? (
              <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No join/stop data yet.</p>
            ) : timeline.map(t => (
              <div key={t.date} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '4px 0' }}>
                <span>{new Date(t.date).toLocaleDateString('en-GB')}</span>
                <span style={{ display: 'flex', gap: 10 }}>
                  {t.joined > 0 && <span style={{ color: '#1D9E75' }}>{t.joined} joined</span>}
                  {t.stopped > 0 && <span style={{ color: '#E24B4A' }}>{t.stopped} stopped</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  function LeadSourcesChart({ sources }) {
    const total = sources.reduce((sum, s) => sum + s.count, 0)
    const maxCount = Math.max(1, ...sources.map(s => s.count))
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {sources.map(s => (
          <div key={s.source}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 2 }}>
              <span>{s.source}</span>
              <span style={{ color: 'var(--text-tertiary)' }}>{s.count} ({total ? Math.round(s.count / total * 100) : 0}%)</span>
            </div>
            <div style={{ height: 8, background: 'var(--bg-secondary)', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ width: `${(s.count / maxCount) * 100}%`, height: '100%', background: '#378ADD', borderRadius: 4 }} />
            </div>
          </div>
        ))}
        {sources.length === 0 && <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No join forms recorded yet.</p>}
      </div>
    )
  }

  // One combined analytics card with a category selector, rather than
  // three separate stacked cards -- "All" shows a compact version of
  // everything at once, and picking a specific category shows that
  // one full-size with its own controls (e.g. the method filter chips
  // only make sense for the Enquiries view specifically).
  // Enquiries, Joins, Stops, and Students Trained all plotted on ONE
  // shared daily chart, each independently toggleable -- "All" shows
  // everything at once, deselecting a series hides just that one, so
  // you can view any single metric or any combination. All four use
  // the same last-30-days window so they genuinely line up on one
  // x-axis (Joins vs Stops previously used a 12-month view, which
  // can't overlay with the other two daily metrics, so it's been
  // recomputed daily here to match).
  //
  // "Where they came from" stays a completely separate card below --
  // it's a percentage breakdown by category, not a time series, so it
  // was never going to sensibly overlay with the others.
  function CombinedDailyChart({ enquiries, joinsStopsMembers, attendanceRows, studentsForBreakdown, selectedGroupKey, selectedGroupLabel, classesById = {} }) {
    const SERIES = [
      { key: 'enquiries', label: 'Enquiries', colour: '#378ADD' },
      { key: 'joined', label: 'Joined', colour: '#1D9E75' },
      { key: 'stopped', label: 'Stopped', colour: '#E24B4A' },
      { key: 'pending', label: 'Pending', colour: '#8B5CF6' },
      { key: 'trained', label: 'Sessions', colour: '#EF9F27' },
    ]
    // Remembers which series pills were switched on/off, per
    // individual staff member, following them across their own
    // devices -- if "Students trained" was turned off last time on
    // their phone, it should still be off next time they open the app
    // on their laptop too, not just on that one device.
    const [visibleArr, setVisibleArr] = useSyncedPreference('trackers_chart_visible_series', SERIES.map(s => s.key))
    const visible = new Set([...visibleArr.filter(k => SERIES.some(s => s.key === k)), ...(visibleArr.includes('pending') || visibleArr.includes('__pending_seen') ? [] : ['pending'])])
    function setVisible(next) {
      // '__pending_seen' marks that this person's saved choice already knows about the Pending
      // series, so switching Pending off sticks (older saved choices show it by default)
      setVisibleArr([...(typeof next === 'function' ? next(visible) : next), '__pending_seen'])
    }
    const [tappedBar, setTappedBar] = useState(null) // { label, value, date } -- shown on tap, since SVG's native <title> tooltip only works on hover (desktop), not touch
    const [pillList, setPillList] = useState(null)   // series key whose people list is open (hold a pill)
    const pillHold = useRef(null)
    const pillHoldFired = useRef(false)

    function toggleSeries(key) {
      setVisible(prev => {
        const next = new Set(prev)
        next.has(key) ? next.delete(key) : next.add(key)
        return next
      })
    }

    // member_id/student_id -> whether that person belongs to the
    // currently-selected breakdown group, mirroring the same group
    // definitions used by the Dashboard's Active Members card and the
    // stat cards above. Enquiries deliberately aren't filtered by this
    // -- someone who's only enquired hasn't joined a discipline yet,
    // so "PKA enquiries" isn't a meaningful distinction the way
    // "PKA joins" or "PKA training" is.
    function studentMatchesGroup(s) {
      if (selectedGroupKey === 'all') return true
      if (selectedGroupKey === 'pka') return s.discipline === 'PKA'
      // KR Centre + Derby Moore + Moorways + No class (pending) always adds up to PKA
      if (selectedGroupKey === 'krCentrePka') return s.discipline === 'PKA' && !!s.class_schedule && s.class_schedule !== 'Moorways' && s.class_schedule !== 'Derby Moore'
      if (selectedGroupKey === 'noClass') return s.discipline === 'PKA' && !s.class_schedule
      if (selectedGroupKey === 'derbyMoore') return s.class_schedule === 'Derby Moore'
      if (selectedGroupKey === 'moorways') return s.class_schedule === 'Moorways'
      if (selectedGroupKey === 'kr') return !!s.is_kr
      if (selectedGroupKey === 'krba') return s.discipline === 'KRBA'
      return true
    }
    const memberIdMatchesGroup = {}
    const studentIdMatchesGroup = {}
    for (const s of studentsForBreakdown) {
      const matches = studentMatchesGroup(s)
      studentIdMatchesGroup[s.id] = matches
      if (s.member_id) memberIdMatchesGroup[s.member_id] = matches
    }
    const filteredJoinsStopsMembers = selectedGroupKey === 'all' ? joinsStopsMembers : joinsStopsMembers.filter(m => memberIdMatchesGroup[m.id])
    // sessions go by the class they were in (venue / discipline), not the student's own groups
    const studentGroupsForRows = {}
    for (const st of studentsForBreakdown) studentGroupsForRows[st.id] = { all: true, [selectedGroupKey]: studentIdMatchesGroup[st.id] }
    const filteredAttendanceRows = attendanceRows.filter(a => sessionGroups(a, classesById, studentGroupsForRows)[selectedGroupKey])
    const differentStudents = new Set(filteredAttendanceRows.filter(a => a.session_date >= (() => { const d = new Date(); d.setDate(d.getDate() - 29); return d.toISOString().split('T')[0] })()).map(a => a.student_id)).size

    const days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (29 - i)); return d.toISOString().split('T')[0]
    })
    const trainedByDay = {}
    for (const row of filteredAttendanceRows) {
      if (!row.session_date) continue
      trainedByDay[row.session_date] = trainedByDay[row.session_date] || new Set()
      trainedByDay[row.session_date].add(row.student_id)
    }
    const data = days.map(day => ({
      date: day,
      enquiries: enquiries.filter(e => e.enquiry_date === day).length,
      joined: filteredJoinsStopsMembers.filter(m => m.joined_date === day).length,
      stopped: filteredJoinsStopsMembers.filter(m => m.stopped_at?.split('T')[0] === day).length,
      pending: filteredJoinsStopsMembers.filter(m => m.status === 'pending' && m.joined_date === day).length,
      trained: filteredAttendanceRows.filter(a => a.session_date === day).length,
    }))
    const activeSeries = SERIES.filter(s => visible.has(s.key))
    const maxVal = Math.max(1, ...data.flatMap(d => activeSeries.map(s => d[s.key])))
    // Total across the whole 30-day window, shown on each pill button
    // (e.g. "Enquiries (17)") so the count is visible at a glance on
    // both mobile and desktop, not just discoverable by reading the bars.
    const seriesTotals = Object.fromEntries(SERIES.map(s => [s.key, data.reduce((sum, d) => sum + d[s.key], 0)]))

    const w = 700, h = 180, pad = { t: 10, r: 10, b: 24, l: 28 }
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b
    const groupW = iw / days.length
    const barW = activeSeries.length ? Math.max(1, (groupW - 2) / activeSeries.length) : 0

    return (
      <div className="card" style={{ padding: 14, marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
          Enquiries, Joins/Stops & Training — last 30 days
          {selectedGroupKey !== 'all' && <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}> · showing {selectedGroupLabel} (Enquiries still shows everyone, since an enquiry hasn't joined a discipline yet)</span>}
        </div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
          <button onClick={() => setVisible(new Set(SERIES.map(s => s.key)))}
            style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-sans)',
              border: '1px solid var(--border)', background: visible.size === SERIES.length ? '#37373718' : 'transparent',
              color: 'var(--text-secondary)', fontWeight: visible.size === SERIES.length ? 600 : 400 }}>
            All
          </button>
          {SERIES.map(s => (
            <button key={s.key} onClick={() => { if (pillHoldFired.current) { pillHoldFired.current = false; return } toggleSeries(s.key) }}
              title="Tap to show/hide · hold to see the list"
              onPointerDown={() => { pillHoldFired.current = false; pillHold.current = setTimeout(() => { pillHoldFired.current = true; if (navigator.vibrate) navigator.vibrate(15); setPillList(s.key) }, 450) }}
              onPointerUp={() => clearTimeout(pillHold.current)} onPointerLeave={() => clearTimeout(pillHold.current)}
              onContextMenu={e => e.preventDefault()}
              style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-sans)',
                border: `1px solid ${visible.has(s.key) ? s.colour : 'var(--border)'}`,
                background: visible.has(s.key) ? s.colour + '18' : 'transparent',
                color: visible.has(s.key) ? s.colour : 'var(--text-tertiary)', fontWeight: visible.has(s.key) ? 600 : 400 }}>
              {seriesTotals[s.key]} {s.label}{s.key === 'trained' ? ` · ${differentStudents} students` : ''}
            </button>
          ))}
        </div>

        {pillList && (() => {
          const s = SERIES.find(x => x.key === pillList)
          const first = days[0], last = days[days.length - 1]
          const inWin = d => d && d >= first && d <= last
          const fmt = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
          const nameOfStudent = id => { const st = studentsForBreakdown.find(x => x.id === id); return st?.members ? `${st.members.first_name || ''} ${st.members.last_name || ''}`.trim() : 'Unknown' }
          let rows = []
          if (pillList === 'enquiries') rows = enquiries.filter(e => inWin(e.enquiry_date)).map(e => ({ name: e.name || e.members && `${e.members.first_name} ${e.members.last_name}` || e.contact_email || 'Enquiry', right: fmt(e.enquiry_date), sort: e.enquiry_date, enquiry: e }))
          if (pillList === 'joined') rows = filteredJoinsStopsMembers.filter(m => inWin(m.joined_date)).map(m => ({ name: `${m.first_name || ''} ${m.last_name || ''}`.trim(), right: fmt(m.joined_date), sort: m.joined_date, memberId: m.id }))
          if (pillList === 'pending') rows = filteredJoinsStopsMembers.filter(m => m.status === 'pending' && inWin(m.joined_date)).map(m => ({ name: `${m.first_name || ''} ${m.last_name || ''}`.trim(), right: fmt(m.joined_date), sort: m.joined_date, memberId: m.id }))
          if (pillList === 'stopped') rows = filteredJoinsStopsMembers.filter(m => inWin(m.stopped_at?.split('T')[0])).map(m => ({ name: `${m.first_name || ''} ${m.last_name || ''}`.trim(), right: fmt(m.stopped_at.split('T')[0]), sort: m.stopped_at, memberId: m.id }))
          if (pillList === 'trained') {
            const byStudent = {}
            for (const r of filteredAttendanceRows) { if (!inWin(r.session_date)) continue; (byStudent[r.student_id] ||= new Set()).add(r.session_date) }
            rows = Object.entries(byStudent).map(([id, set]) => ({ name: nameOfStudent(id), right: `${set.size} session${set.size === 1 ? '' : 's'}`, sort: String(1000 - set.size).padStart(4, '0'), studentId: id }))
          }
          rows.sort((a, b) => pillList === 'trained' ? a.sort.localeCompare(b.sort) || a.name.localeCompare(b.name) : String(b.sort).localeCompare(String(a.sort)))
          const copy = async () => {
            const text = `${s.label} — last 30 days${selectedGroupKey !== 'all' ? ` (${selectedGroupLabel})` : ''}: ${rows.length}\n` + rows.map(r => `${r.name} – ${r.right}`).join('\n')
            try { await navigator.clipboard.writeText(text) } catch { /* ignore */ }
            if (navigator.vibrate) navigator.vibrate(10)
          }
          return (
            <div onClick={() => setPillList(null)} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
              <div onClick={e => e.stopPropagation()} role="dialog" aria-label={`${s.label} list`}
                style={{ width: '100%', maxWidth: 520, maxHeight: 'calc(var(--kc-vh, 1vh) * 80)', overflowY: 'auto', boxSizing: 'border-box', padding: '14px 16px calc(18px + env(safe-area-inset-bottom, 0px))', borderRadius: '16px 16px 0 0', background: 'var(--bg)', borderTop: `3px solid ${s.colour}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div>
                    <b style={{ fontSize: 16, color: s.colour }}>{rows.length} {s.label}</b>
                    <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Last 30 days{selectedGroupKey !== 'all' && pillList !== 'enquiries' ? ` · ${selectedGroupLabel}` : ''}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {pillList !== 'enquiries' && pillList !== 'trained' && (
                      <button className="btn btn-sm btn-primary" onClick={() => {
                        const TO = { all: ['All', ''], pka: ['PKA', ''], krCentrePka: ['PKA', 'venue_krcentre'], derbyMoore: ['All', 'venue_derbymoore'],
                                     moorways: ['All', 'venue_moorways'], noClass: ['PKA', 'venue_none'], kr: ['All', 'kr'], krba: ['KRBA', ''] }
                        const [t, grp] = TO[selectedGroupKey] || ['All', '']
                        const q = new URLSearchParams({ tab: pillList === 'stopped' ? 'Stopped' : t })
                        if (grp) q.set('group', grp)
                        if (pillList === 'joined' || pillList === 'pending' || pillList === 'stopped') q.set('joined', pillList === 'stopped' ? '' : '30d')
                        if (pillList === 'stopped') { q.delete('joined'); q.set('stopped', '30d') }
                        if (pillList === 'pending') q.set('status', 'pending')
                        setPillList(null); navigate(`/students?${q}`)
                      }}>Open list</button>
                    )}
                    {pillList === 'enquiries' && <button className="btn btn-sm btn-primary" onClick={() => { setPillList(null); setTab('enquiries') }}>Open enquiries</button>}
                    <button className="btn btn-sm" onClick={copy}>Copy</button>
                    <button className="btn btn-sm" onClick={() => setPillList(null)}>Close</button>
                  </div>
                </div>
                {rows.length === 0 ? <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No one in this list.</p> : rows.map((r, i) => {
                  const st = r.studentId ? studentsForBreakdown.find(x => x.id === r.studentId) : r.memberId ? studentsForBreakdown.find(x => x.member_id === r.memberId) : null
                  const openRow = () => {
                    if (r.enquiry) { setPillList(null); setViewingEnquiry(r.enquiry); return }
                    if (st) { setPillList(null); navigate(studentProfileLink(st)) }
                  }
                  return (
                    <button key={i} type="button" onClick={openRow} disabled={!r.enquiry && !st}
                      style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 10, padding: '10px 0', border: 'none', borderBottom: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 14, cursor: (r.enquiry || st) ? 'pointer' : 'default', fontFamily: 'var(--font-sans)', textAlign: 'left' }}>
                      <span>{r.name}{(r.enquiry || st) && <span style={{ color: 'var(--text-tertiary)' }}> ›</span>}</span><span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{r.right}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })()}

        {activeSeries.length === 0 ? (
          <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Select at least one to display.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            {tappedBar && (
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: tappedBar.colour }}>
                {tappedBar.label}: {tappedBar.value} on {new Date(tappedBar.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </div>
            )}
            <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', minWidth: 500, height: 'auto' }}>
              {[0, 0.5, 1].map((t, i) => {
                const yv = pad.t + ih * (1 - t)
                return <g key={i}>
                  <line x1={pad.l} x2={pad.l + iw} y1={yv} y2={yv} stroke="var(--border)" strokeWidth="0.5" />
                  <text x={pad.l - 4} y={yv + 3} textAnchor="end" fontSize="8" fill="var(--text-tertiary)">{Math.round(maxVal * t)}</text>
                </g>
              })}
              {data.map((d, i) => (
                <g key={d.date}>
                  {activeSeries.map((s, si) => {
                    const val = d[s.key]
                    const barH = (val / maxVal) * ih
                    return (
                      <rect key={s.key} x={pad.l + i * groupW + si * barW + 1} y={pad.t + ih - barH}
                        width={Math.max(1, barW - 1)} height={barH} fill={s.colour} rx="1" style={{ cursor: 'pointer' }}
                        onClick={() => setTappedBar({ label: s.label, value: val, date: d.date, colour: s.colour })}>
                        <title>{`${s.label}: ${val} on ${d.date}`}</title>
                      </rect>
                    )
                  })}
                  {i % 5 === 0 && (
                    <text x={pad.l + i * groupW + groupW / 2} y={h - 6} textAnchor="middle" fontSize="7" fill="var(--text-tertiary)">
                      {new Date(d.date + 'T12:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>
        )}
      </div>
    )
  }

  // Generic export used by every tab -- takes rows already shaped as
  // flat objects (matching what's actually shown on screen for that
  // tab) and writes them straight to a downloadable .xlsx file.
  function exportToExcel(rows, filename) {
    if (!rows || rows.length === 0) { alert('Nothing to export yet.'); return }
    const sheet = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, sheet, 'Export')
    XLSX.writeFile(wb, `${filename}_${new Date().toISOString().split('T')[0]}.xlsx`)
  }

  // 📣 Campaigns to tag an enquiry with (admin only; empty until supabase_marketing_campaigns.sql is run)
  const [campaignOpts, setCampaignOpts] = useState([])
  function loadCampaignOpts() {
    if (!isAdmin) return
    supabase.from('campaigns').select('id, name, archived').order('created_at', { ascending: false })
      .then(({ data, error }) => { if (!error) setCampaignOpts(data || []) })
  }
  const campaignName = id => campaignOpts.find(c => c.id === id)?.name
  function loadEnquiries() {
    loadCampaignOpts()
    supabase.from('enquiries').select('*, members(id, first_name, last_name)').order('enquiry_date', { ascending: false })
      .then(async ({ data }) => {
        let rows = data || []
        if (viewAs) { const sc = await viewAsVenueScope(viewAs); rows = rows.filter(e => sc?.venues?.has(e.venue || 'kr-centre')) }
        setEnquiries(rows); setEnquiriesLoaded(true)
      })
  }

  async function saveNewEnquiry() {
    setSavingEnquiry(true)
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('enquiries').insert({
      name: enquiryDraft.name?.trim() || 'Unknown',
      contact_phone: enquiryDraft.contact_phone?.trim() || null,
      contact_email: enquiryDraft.contact_email?.trim() || null,
      contact_method: enquiryDraft.contact_method || 'call',
      enquiry_date: enquiryDraft.enquiry_date || new Date().toISOString().split('T')[0],
      notes: enquiryDraft.notes?.trim() || null,
      status: 'not_started',
      created_by: user?.id || null,
      ...(campaignOpts.length && enquiryDraft.campaign_id ? { campaign_id: enquiryDraft.campaign_id } : {}),
    })
    setSavingEnquiry(false)
    if (error) { alert('Error saving enquiry: ' + error.message); return }
    setShowNewEnquiryForm(false)
    setEnquiryDraft(null)
    loadEnquiries()
  }

  async function saveEditedEnquiry() {
    if (!editingEnquiryId) return
    setSavingEnquiry(true)
    const { error } = await supabase.from('enquiries').update({
      name: enquiryDraft.name?.trim() || 'Unknown',
      contact_phone: enquiryDraft.contact_phone?.trim() || null,
      contact_email: enquiryDraft.contact_email?.trim() || null,
      contact_method: enquiryDraft.contact_method || 'call',
      enquiry_date: enquiryDraft.enquiry_date || new Date().toISOString().split('T')[0],
      notes: enquiryDraft.notes?.trim() || null,
      ...(enquiryDraft.status ? { status: enquiryDraft.status } : {}),
      ...(campaignOpts.length && 'campaign_id' in enquiryDraft ? { campaign_id: enquiryDraft.campaign_id || null } : {}),
      ...(enquiryDraft.enquiry_for ? { enquiry_for: { self: !!enquiryDraft.enquiry_for.self, names: (enquiryDraft.enquiry_for.names || []).map(x => x.trim()).filter(Boolean) } } : {}),
      updated_at: new Date().toISOString(),
    }).eq('id', editingEnquiryId)
    setSavingEnquiry(false)
    if (error) { alert('Error saving changes: ' + error.message); return }
    setEditingEnquiryId(null)
    setEnquiryDraft(null)
    loadEnquiries()
  }


  // Trial booked follow-ups: count each time we chase them (grouped 1, 2, 3+ in the list)
  async function logEnquiryContact(enq, delta = 1) {
    const next = Math.max(0, (enq.contact_count || 0) + delta)
    setEnquiries(prev => prev.map(e => e.id === enq.id ? { ...e, contact_count: next, last_contacted_at: delta > 0 ? new Date().toISOString() : e.last_contacted_at } : e))
    const { error } = await supabase.from('enquiries').update({ contact_count: next, ...(delta > 0 ? { last_contacted_at: new Date().toISOString() } : {}) }).eq('id', enq.id)
    if (error) { alert('Could not save the contact count: ' + error.message + '\n\n(Has supabase_enquiry_contact_count.sql been run?)'); loadEnquiries() }
  }
  function enquiryForm() {
    return (<div className="card" style={{ marginBottom: 16, padding: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 10 }}>{editingEnquiryId ? 'Edit enquiry' : 'New enquiry'}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>Name</label>
                  <input type="text" placeholder="Name (optional)" value={enquiryDraft.name} onChange={e => setEnquiryDraft(d => ({ ...d, name: e.target.value }))} style={{ fontSize: 13, width: '100%' }} />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>Phone</label>
                    <input type="text" placeholder="Phone" value={enquiryDraft.contact_phone} onChange={e => setEnquiryDraft(d => ({ ...d, contact_phone: e.target.value }))} style={{ fontSize: 13, width: '100%' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>Email</label>
                    <input type="email" placeholder="Email" value={enquiryDraft.contact_email} onChange={e => setEnquiryDraft(d => ({ ...d, contact_email: e.target.value }))} style={{ fontSize: 13, width: '100%' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>Contact method</label>
                    <select value={enquiryDraft.contact_method} onChange={e => setEnquiryDraft(d => ({ ...d, contact_method: e.target.value }))} style={{ fontSize: 13, width: '100%' }}>
                      <option value="call">Phone call</option>
                      <option value="text">Text message</option>
                      <option value="email">Email</option>
                      <option value="in_person">In person</option>
                      <option value="facebook_ad">Facebook/Instagram ad</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>Date</label>
                    <input type="date" value={enquiryDraft.enquiry_date} onChange={e => setEnquiryDraft(d => ({ ...d, enquiry_date: e.target.value }))} style={{ fontSize: 13, width: '100%' }} />
                  </div>
                </div>
                {campaignOpts.length > 0 && (
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>📣 Campaign (ad, flyer, open day…)</label>
                    <select value={enquiryDraft.campaign_id || ''} onChange={e => setEnquiryDraft(d => ({ ...d, campaign_id: e.target.value || null }))} style={{ fontSize: 13, width: '100%' }}>
                      <option value="">{editingEnquiryId ? '— None —' : '— None / tag automatically —'}</option>
                      {campaignOpts.filter(c => !c.archived || c.id === enquiryDraft.campaign_id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>Enquiring for</label>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className={`btn btn-sm${enquiryDraft.enquiry_for?.self ? ' btn-primary' : ''}`} onClick={() => setEnquiryDraft(d => ({ ...d, enquiry_for: { self: true, names: [] } }))}>Themselves</button>
                    <input value={(enquiryDraft.enquiry_for?.names || []).join(', ')} placeholder="…or child names, e.g. Alfie, Mia"
                      onChange={e => setEnquiryDraft(d => ({ ...d, enquiry_for: { self: false, names: e.target.value.split(',').map(x => x.trim()).filter((x, i, a) => x || i === a.length - 1) } }))}
                      style={{ flex: 1, minWidth: 180, padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)' }} />
                  </div>
                </div>
                {editingEnquiryId && (
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>Status</label>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {[['not_started', 'Enquiry', '#EF9F27'], ['contacted', 'Contacted', '#378ADD'], ['trial_booked', 'Trial booked', '#8B5CF6'], ['attended', 'Attended', '#0EA5A4'], ['joined', 'Joined', '#1D9E75'], ['waiting_list', 'Waiting list', '#EF9F27'], ['not_interested', 'Not interested', '#9CA3AF'], ['sent_derby_moore', 'Sent to Derby Moore', '#6366F1'], ['sent_moorways', 'Sent to Moorways', '#6366F1']].map(([k, l, c]) => (
                        <button key={k} type="button" onClick={() => setEnquiryDraft(d => ({ ...d, status: k }))}
                          style={{ padding: '6px 12px', borderRadius: 16, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-sans)', border: `1px solid ${enquiryDraft.status === k ? c : 'var(--border-strong)'}`, background: enquiryDraft.status === k ? c + '22' : 'transparent', color: enquiryDraft.status === k ? c : 'var(--text-secondary)', fontWeight: enquiryDraft.status === k ? 700 : 400 }}>{l}</button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>Notes</label>
                  <textarea placeholder="Notes (what they asked about, any follow-up needed...)" value={enquiryDraft.notes} onChange={e => setEnquiryDraft(d => ({ ...d, notes: e.target.value }))} style={{ fontSize: 13, minHeight: 60, width: '100%' }} />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm btn-primary" disabled={savingEnquiry} onClick={editingEnquiryId ? saveEditedEnquiry : saveNewEnquiry}>{savingEnquiry ? 'Saving…' : editingEnquiryId ? 'Save changes' : 'Save enquiry'}</button>
                  <button className="btn btn-sm" onClick={() => { setShowNewEnquiryForm(false); setEditingEnquiryId(null); setEnquiryDraft(null) }}>Cancel</button>
                </div>
              </div>
            </div>
    )
  }

  async function deleteEnquiry(id) {
    if (!confirm('Delete this enquiry? This cannot be undone.')) return
    const { error } = await supabase.from('enquiries').delete().eq('id', id)
    if (error) { alert('Error deleting: ' + error.message); return }
    loadEnquiries()
  }

  // For an enquiry that was added by mistake (e.g. a non-enquiry email
  // that got "Added to Enquiries") -- tries to find the matching email
  // still sitting in the Contacted folder (there's no stored link back
  // to a specific message, so this matches by contact_email) and moves
  // it to Notes, then removes the mistaken enquiry record either way.
  async function moveEnquiryToNotes(enq) {
    if (!confirm(`Move this to Notes and remove it from Enquiries?`)) return
    try {
      if (enq.contact_email) {
        const { data: sessionData } = await supabase.auth.getSession()
        const accessToken = sessionData?.session?.access_token
        const res = await fetch('/.netlify/functions/list-inbox?folder=Contacted', {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        const result = await res.json()
        const match = (result.messages || []).find(m => m.from?.toLowerCase() === enq.contact_email.toLowerCase())
        if (match) await moveEmailToFolder(match.uid, 'Notes', 'Contacted')
      }
    } catch (err) {
      alert("Couldn't move the underlying email (it may already have been moved) -- removing the enquiry entry anyway: " + err.message)
    }
    const { error } = await supabase.from('enquiries').delete().eq('id', enq.id)
    if (error) { alert('Error removing enquiry: ' + error.message); return }
    setViewingEnquiry(null)
    loadEnquiries()
  }

  // Every section change shows "Moved X to <section> · Undo (8s)" -- tap Undo to put it back
  const [enqClasses, setEnqClasses] = useState([])   // timetable for the intro-session picker
  useEffect(() => { supabase.from('classes').select('id, name, day_of_week, start_time, end_time').eq('active', true).order('start_time').then(({ data }) => setEnqClasses(data || [])) }, [])
  const [msgPrompt, setMsgPrompt] = useState(null)   // { kind: 'starter'|'stopped', recipients }
  const [introPick, setIntroPick] = useState(null)   // { enq, date, classId } -- shown when moving to Trial booked
  async function saveEnquiryFields(id, patch) {
    const { error } = await supabase.from('enquiries').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) { alert('Could not save: ' + error.message + (/interest_group|intro_/.test(error.message) ? '\n\n(Has supabase_enquiry_interest_intro.sql been run?)' : '')); return false }
    setEnquiries(prev => prev.map(e => e.id === id ? { ...e, ...patch } : e))
    return true
  }
  const [enqUndo, setEnqUndo] = useState(null)   // { id, name, from, to, until }
  const [, setEnqUndoTick] = useState(0)
  useEffect(() => {
    if (!enqUndo) return
    const t = setInterval(() => {
      if (Date.now() >= enqUndo.until) { setEnqUndo(null); clearInterval(t) } else setEnqUndoTick(n => n + 1)
    }, 1000)
    return () => clearInterval(t)
  }, [enqUndo])
  const STAGE_NAME = { not_started: 'Enquiries', contacted: 'Contacted', trial_booked: 'Trial booked', attended: 'Attended', joined: 'Joined', waiting_list: 'Waiting list', not_interested: 'Not interested', sent_derby_moore: 'Sent to Derby Moore', sent_moorways: 'Sent to Moorways' }
  async function updateEnquiryStatus(id, status, { undoable = true } = {}) {
    const before = enquiries.find(e => e.id === id)
    const { error } = await supabase.from('enquiries').update({ status, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) { alert('Error updating status: ' + error.message); return }
    loadEnquiries()
    if (undoable && status === 'joined' && before) setMsgPrompt({ kind: 'starter', recipients: [before] })
    if (undoable && status === 'trial_booked' && before) {
      const today = new Date(); const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      setIntroPick({ enq: before, date: before.intro_date || iso, classId: before.intro_class_id || '' })
    }
    if (undoable && before && before.status !== status) setEnqUndo({ id, name: before.name || 'Enquiry', from: before.status || 'not_started', to: status, until: Date.now() + 8000 })
  }
  async function undoEnquiryStatus() {
    const u = enqUndo; if (!u) return
    setEnqUndo(null)
    await updateEnquiryStatus(u.id, u.from, { undoable: false })
  }

  // The progress button's stages, in order. Each entry's label is the
  // prompt/action for a card CURRENTLY sitting at that stage -- e.g.
  // a card at 'contacted' shows "Trial booked?" as the next thing to
  // confirm, not the stage's own past-tense name.
  const ENQUIRY_STAGES = [
    { key: 'not_started', label: 'Contact', colour: '#E24B4A' },
    { key: 'contacted', label: 'Trial booked?', colour: '#378ADD' },
    { key: 'trial_booked', label: 'Attended?', colour: '#8B5CF6' },
    { key: 'attended', label: 'Joined?', colour: '#0EA5A4' },
    { key: 'joined', label: '✓ Joined', colour: '#1D9E75' },
  ]

  function openWelcomeMessagePopup(enq) {
    setEmailingEnquiry(enq)
    setEnquiryEmailDraft({
      subject: 'Welcome to KR Centre!',
      body: `Hi ${enq.name.split(' ')[0]},\n\nWelcome to KR Centre! We're really glad you've joined us.\n\n`,
    })
  }

  // Middle stages (contacted -> trial_booked -> joined) advance
  // straight away with no popup, per the confirmed flow -- only the
  // very first stage (contact) and the final stage (joined) show
  // anything extra.
  function handleProgressClick(enq) {
    if (enq.status === 'not_started') {
      setContactPopupFor(enq)
    } else if (enq.status === 'contacted') {
      updateEnquiryStatus(enq.id, 'trial_booked')
    } else if (enq.status === 'trial_booked') {
      updateEnquiryStatus(enq.id, 'attended')
    } else if (enq.status === 'attended') {
      updateEnquiryStatus(enq.id, 'joined')
      openWelcomeMessagePopup(enq)
    } else if (enq.status === 'joined') {
      openWelcomeMessagePopup(enq)
    }
  }

  async function searchMembersToLink(query) {
    setMemberLinkSearch(query)
    if (!query.trim()) { setMemberLinkResults([]); return }
    const { data } = await supabase.from('members').select('id, first_name, last_name, email, phone')
      .or(`first_name.ilike.%${query}%,last_name.ilike.%${query}%`).limit(10)
    setMemberLinkResults(data || [])
  }

  // If the email address being replied/sent to matches an open
  // enquiry (not already joined or marked not-interested), moves it
  // to "Contacted" automatically -- covers both replying to them via
  // the existing inbox AND emailing them directly from the Enquiries
  // tab, since both funnel through here.
  async function markEnquiryContactedByEmail(email) {
    if (!email) return
    await supabase.from('enquiries')
      .update({ status: 'contacted', updated_at: new Date().toISOString() })
      .ilike('contact_email', email)
      .eq('status', 'not_started')
    if (enquiriesLoaded) loadEnquiries()
  }

  async function sendEnquiryEmail() {
    if (!emailingEnquiry || !enquiryEmailDraft?.body?.trim()) return
    setSendingEnquiryEmail(true)
    const ok = await sendRealEmail(emailingEnquiry.contact_email, enquiryEmailDraft.subject, enquiryEmailDraft.body)
    setSendingEnquiryEmail(false)
    if (ok) {
      await markEnquiryContactedByEmail(emailingEnquiry.contact_email)
      setEmailingEnquiry(null)
      setEnquiryEmailDraft(null)
    }
  }

  async function linkEnquiryToMember(enquiryId, memberId) {
    await supabase.from('enquiries').update({ linked_member_id: memberId, status: 'joined', updated_at: new Date().toISOString() }).eq('id', enquiryId)
    setLinkingEnquiryId(null)
    setMemberLinkSearch('')
    setMemberLinkResults([])
    loadEnquiries()
  }

  // Imports a Facebook Lead Ads export (the "download leads" .xls/.csv
  // file Meta's ad manager produces). Each Facebook lead has its own
  // unique id, stored in external_id, so re-uploading the same file
  // (or a file with an overlapping date range) never creates
  // duplicates -- already-imported leads are just skipped.
  async function importFacebookLeadsFile(file) {
    setImportingFacebookLeads(true)
    setFacebookImportResult(null)
    try {
      // Facebook's export is a plain CSV, so this reads it as text and
      // parses it as a string, rather than as binary array-buffer data
      // (which is really meant for genuine .xls/.xlsx files) -- that
      // mismatch is what was actually causing "Cannot read properties
      // of undefined (reading 'utils')": XLSX.read choked on a CSV
      // handed to it as an array buffer for a file with a .csv
      // extension, in a way that left the module in a state where the
      // next line's XLSX.utils call failed instead of surfacing a
      // clearer parsing error.
      const isCsv = file.name?.toLowerCase().endsWith('.csv')
      let text = isCsv ? await file.text() : null
      // Strips a leading UTF-8 byte-order-mark -- Meta's Leads Center
      // export includes one, which otherwise silently attaches itself
      // to the first column's name (turning "Created" into an
      // unmatchable "\uFEFFCreated"), so every row's date parsing
      // failed without any visible error.
      if (text) text = text.replace(/^\uFEFF/, '')
      const wb = isCsv
        ? XLSX.read(text, { type: 'string' })
        : XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
      const sheet = wb.Sheets[wb.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' })

      if (rows.length === 0) { setFacebookImportResult({ error: 'No rows found in that file.' }); return }

      // Facebook/Meta exports leads in more than one shape depending on
      // where you download from -- this detects which one was handed
      // in and reads it accordingly, rather than assuming only one
      // format, so neither download path breaks the other.
      // Format A ("id" format, likely from an older Ads Manager /
      // Graph API bulk-download): id, created_time, full name /
      // full_name, phone_number, email, campaign_name, ad_name,
      // platform.
      // Format B (Meta's newer Leads Center, business.facebook.com/
      // latest/leads_center): Created, Name, Email, Source, Form,
      // Channel, Stage, Owner, Labels, Phone, Secondary phone number,
      // WhatsApp number.
      const isIdFormat = 'id' in rows[0]

      // Cleans up phone numbers -- Meta's CSV export can strip the "+"
      // a UK number would normally show (e.g. "+4407435390511" becomes
      // the plain digits "4407435390511" once XLSX parses the cell),
      // and can leave the UK leading 0 alongside the 44 country code,
      // producing 13 raw digits instead of a genuinely valid number
      // either way. This strips whichever form of the 44 prefix is
      // present and always ensures the result starts with a single 0.
      function cleanPhone(raw) {
        if (!raw) return null
        let p = String(raw).trim().replace(/[\s()-]/g, '')
        if (p.startsWith('+44')) p = p.slice(3)
        else if (p.startsWith('0044')) p = p.slice(4)
        else if (p.startsWith('44')) p = p.slice(2)
        if (!p.startsWith('0')) p = '0' + p
        return p || null
      }

      // Leads Center's Created column is "MM/DD/YYYY h:mmam/pm"
      // (US-style month-first, since e.g. "09/20/2026" can't be
      // read as day-first -- there's no 20th month).
      function parseLeadsCenterDate(raw) {
        // the lead's own date -- never today's (that piled every unreadable date onto the import day)
        if (raw instanceof Date && !isNaN(raw)) return raw.toISOString().split('T')[0]
        const t = String(raw || '').trim()
        let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (m) return `${m[1]}-${m[2]}-${m[3]}`
        m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
        if (m) { const [, a, b, y] = m; const [mo, d] = Number(a) > 12 ? [b, a] : [a, b]; return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}` }
        if (typeof raw === 'number' && raw > 30000) { const d = new Date(Math.round((raw - 25569) * 86400000)); if (!isNaN(d)) return d.toISOString().split('T')[0] }
        const d = new Date(t); return isNaN(d) ? null : d.toISOString().split('T')[0]
      }

      const parsed = rows.map(r => {
        if (isIdFormat) {
          const dateStr = parseLeadsCenterDate(r.created_time) || new Date().toISOString().split('T')[0]
          const notesParts = []
          if (r.campaign_name) notesParts.push(`Campaign: ${r.campaign_name}`)
          if (r.ad_name) notesParts.push(`Ad: ${r.ad_name}`)
          if (r.platform) notesParts.push(`Platform: ${r.platform === 'ig' ? 'Instagram' : r.platform === 'fb' ? 'Facebook' : r.platform}`)
          return {
            name: r['full name'] || r.full_name || 'Unknown',
            contact_phone: cleanPhone(r.phone_number),
            contact_email: r.email || null,
            enquiry_date: dateStr,
            notes: notesParts.join(' · ') || null,
            external_id: r.id ? String(r.id) : null,
          }
        } else {
          const dateStr = parseLeadsCenterDate(r.Created) || new Date().toISOString().split('T')[0]
          const notesParts = []
          if (r.Form) notesParts.push(`Form: ${r.Form}`)
          if (r.Source) notesParts.push(`Source: ${r.Source}`)
          return {
            name: r.Name || 'Unknown',
            contact_phone: cleanPhone(r.Phone) || cleanPhone(r['WhatsApp number']),
            contact_email: r.Email || null,
            enquiry_date: dateStr,
            notes: notesParts.join(' · ') || null,
            // No stable unique id in this export to dedupe against
            // (unlike Format A's "id" column), so this builds one from
            // name + email + the date they came in -- good enough to
            // stop importing the exact same row twice on a re-upload,
            // without needing Facebook to provide an ID at all.
            external_id: `fb_leadscenter_${(r.Name || '').trim().toLowerCase()}_${(r.Email || '').trim().toLowerCase()}_${dateStr}`,
          }
        }
      }).filter(p => p.external_id)

      const externalIds = parsed.map(p => p.external_id)
      const { data: existing } = await supabase.from('enquiries').select('external_id').in('external_id', externalIds)
      const existingIds = new Set((existing || []).map(e => e.external_id))

      const toInsert = parsed
        .filter(p => !existingIds.has(p.external_id))
        .map(p => ({ ...p, contact_method: 'facebook_ad', status: 'not_started' }))

      if (toInsert.length === 0) {
        setFacebookImportResult({ added: 0, skipped: rows.length })
        return
      }
      const { error } = await supabase.from('enquiries').insert(toInsert)
      if (error) { setFacebookImportResult({ error: error.message }); return }
      setFacebookImportResult({ added: toInsert.length, skipped: rows.length - toInsert.length })
      loadEnquiries()
    } catch (err) {
      setFacebookImportResult({ error: 'Could not read that file: ' + err.message })
    } finally {
      setImportingFacebookLeads(false)
    }
  }

  function loadBirthdays() {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const results = students
      .map(s => {
        const dob = s.members?.date_of_birth
        if (!dob) return null
        const birth = new Date(dob + 'T00:00:00')
        let next = new Date(today.getFullYear(), birth.getMonth(), birth.getDate())
        if (next < today) next = new Date(today.getFullYear() + 1, birth.getMonth(), birth.getDate())
        const daysUntil = Math.round((next - today) / (24 * 60 * 60 * 1000))
        if (daysUntil > 28) return null
        const turningAge = next.getFullYear() - birth.getFullYear()
        return { student: s, nextBirthday: next, daysUntil, turningAge }
      })
      .filter(Boolean)
      .sort((a, b) => a.daysUntil - b.daysUntil)
    setBirthdays(results.filter(r => inPreview(r.student.id)))
    setBirthdaysLoaded(true)
  }

  // KR Centre PKA students are identified by having a day-pattern class_schedule
  // value (or being blank) rather than one of the two satellite venue names.
  const venueFilteredStudents = students.filter(s => {
    if (venueFilter === 'all') return true
    if (venueFilter === 'krcentre_pka') return s.discipline === 'PKA' && s.class_schedule !== 'Moorways' && s.class_schedule !== 'Derby Moore'
    if (venueFilter === 'derbymoore') return s.class_schedule === 'Derby Moore'
    if (venueFilter === 'moorways') return s.class_schedule === 'Moorways'
    if (venueFilter === 'krba') return s.discipline === 'KRBA'
    return true
  })

  function handleFile(e) {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async ev => {
      const wb = XLSX.read(ev.target.result, { type: 'array' })
      const ws = wb.Sheets[wb.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json(ws, { raw: false, defval: '' })
      const { nameKey, amountKey } = detectColumns(rows)
      const parsed = rows
        .map(r => ({ name: (r[nameKey] || '').toString().trim(), amount: amountKey ? r[amountKey] : null, raw: r }))
        .filter(p => p.name)
      setPayments(parsed)
      setActiveUploadId(null)
      setLastAction(null)

      // Save this list so it can be reopened later by date, rather than
      // being lost the moment the page reloads or someone navigates away.
      const { data, error } = await supabase.from('standing_order_uploads')
        .insert({ payments: parsed, filename: file.name, ...(!isHeadCoach && soVenue !== 'kr-centre' ? { venue: soVenue } : {}) }).select('id, uploaded_at, filename').single()
      if (!error && data) {
        setPastUploads(prev => [data, ...prev])
        setActiveUploadId(data.id)
      }
    }
    reader.readAsArrayBuffer(file)
    // Without this, selecting a file with the same filename as last
    // time (e.g. re-exporting/re-uploading from the same source)
    // wouldn't fire this input's change event at all -- the browser
    // only fires it when the input's value actually changes, and
    // re-picking the same filename doesn't count as a change. This
    // was very likely why re-uploads seemed to show stale results.
    e.target.value = ''
  }

  function clearPayments() {
    setPayments([])
    setSelectedPaymentIdx(null)
    setActiveUploadId(null)
    setLastAction(null)
  }

  // Removes a single transaction from the list -- for bank-export noise
  // (Netflix, Uber Eats, DVLA, Capquest, etc.) or anything else that was
  // never a student payment. Only affects this uploaded file's display;
  // it doesn't touch any stored data, so re-uploading the same export
  // later brings it back (nothing to "undo" otherwise, and no risk of
  // accidentally suppressing a real payment for good).
  async function removePayment(idx) {
    const removed = payments[idx]
    const updated = payments.filter((_, i) => i !== idx)
    setPayments(updated)
    // Any payment after this one shifts down by one index once the
    // array is filtered, so a stale selectedPaymentIdx could end up
    // pointing at the wrong transaction -- always clear it here.
    setSelectedPaymentIdx(null)
    // Persist immediately so this stays dismissed the next time this
    // same saved list is reopened, instead of the removed entry
    // silently reappearing since the saved copy was never updated.
    if (activeUploadId) {
      await supabase.from('standing_order_uploads').update({ payments: updated }).eq('id', activeUploadId)
    }
    setLastAction({
      label: `Removed "${removed.name}"`,
      undo: async () => {
        const restored = [...payments]
        restored.splice(idx, 0, removed)
        setPayments(restored)
        if (activeUploadId) {
          await supabase.from('standing_order_uploads').update({ payments: restored }).eq('id', activeUploadId)
        }
      },
    })
  }

  function studentFullName(s) {
    return `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()
  }

  function studentAge(s) {
    const dob = s.members?.date_of_birth
    if (!dob) return null
    const birth = new Date(dob + 'T00:00:00')
    const today = new Date()
    let age = today.getFullYear() - birth.getFullYear()
    const hasHadBirthdayThisYear = (today.getMonth() > birth.getMonth()) || (today.getMonth() === birth.getMonth() && today.getDate() >= birth.getDate())
    if (!hasHadBirthdayThisYear) age -= 1
    return age
  }

  function studentGroupsLabel(s) {
    return [s.is_kr && 'KR', s.is_pts && 'PTs', s.is_leader && 'Leader', s.is_coach && 'Coach'].filter(Boolean).join(', ')
  }

  function toggleMessagesSort(col) {
    if (messagesSortKey === col) setMessagesSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setMessagesSortKey(col); setMessagesSortDir('asc') }
  }

  function sortedMessagesStudents() {
    const withVals = students
      .filter(s => !messagesGroupFilter || s[messagesGroupFilter])
      .map(s => ({
      s,
      student_ref: s.student_ref || '',
      name: studentFullName(s),
      age: studentAge(s) ?? -1,
      house: s.house_name || s.members?.houses?.name || '',
      grade: s.pka_belt || s.krba_level || '',
      groups: studentGroupsLabel(s),
      media: s.media_restriction || '',
    }))
    withVals.sort((a, b) => {
      const av = a[messagesSortKey], bv = b[messagesSortKey]
      if (typeof av === 'number' || typeof bv === 'number') {
        return messagesSortDir === 'asc' ? av - bv : bv - av
      }
      return messagesSortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av))
    })
    return withVals.map(x => x.s)
  }

  // Matching: payer_links (remembered) first -- a payer name can now
  // link to MULTIPLE students (e.g. one payment covering two
  // children) -- then a name-based match against the roster as a
  // fallback, checked in decreasing order of confidence:
  //
  //  1. Exact full-name match.
  //  2. "Name parts present" - every word of the student's first name
  //     AND every word of their last name shows up somewhere in the
  //     payment text (exact word match, or as a substring inside a
  //     longer glued-together word e.g. "Piorkowskifp" contains
  //     "piorkowski", "Jaxonbrowning" contains both "jaxon" and
  //     "browning"). This is order-independent and handles bank
  //     formats like "Surname Initial ChildFirstName Fp", reordered
  //     names, middle initials, and concatenated/truncated suffixes.
  //  3. Unique surname fallback - if a whole word in the payment
  //     matches exactly one active student's surname (no one else
  //     shares it), that's enough on its own - covers payments that
  //     give a surname and only an initial, never a spelled-out first
  //     name (e.g. "Mazur M Fp L").
  //  4. Unique first-name fallback - same idea for first names, with a
  //     slightly higher length threshold since first names repeat more
  //     often across a large roster.
  //
  // In every case, if more than one active student could plausibly
  // match, it's left unmatched rather than risk linking the wrong
  // person - those go through the manual link flow, which is
  // remembered for every future upload.
  const linksByPayerName = {}
  const excludedByPayerName = {} // payer name -> Set of student_ids explicitly rejected as wrong for that payment
  for (const l of payerLinks) {
    const n = normalizeName(l.payer_name)
    if (l.excluded) (excludedByPayerName[n] ||= new Set()).add(l.student_id)
    else (linksByPayerName[n] ||= []).push(l.student_id)
  }
  const studentByNormalizedName = Object.fromEntries(students.map(s => [normalizeName(studentFullName(s)), s.id]))
  // each word of a multi-word surname, and how many students have it (for "A Rychnov" -> Alan Mohammed Rychnov)
  const lastWordCounts = {}
  for (const s of students) {
    const lw = wordsOf(s.members?.last_name)
    if (lw.length > 1) new Set(lw).forEach(w => { lastWordCounts[w] = (lastWordCounts[w] || 0) + 1 })
  }
  for (const s of students) { const ln = normalizeName(s.members?.last_name); if (ln && lastWordCounts[ln]) lastWordCounts[ln]++ }
  const firstNameCounts = {}
  const lastNameCounts = {}
  for (const s of students) {
    const fn = normalizeName(s.members?.first_name)
    const ln = normalizeName(s.members?.last_name)
    if (fn) firstNameCounts[fn] = (firstNameCounts[fn] || 0) + 1
    if (ln) lastNameCounts[ln] = (lastNameCounts[ln] || 0) + 1
  }

  // A name part (a single word from a first or last name) counts as
  // "present" in a payment if it appears as a whole word, or as a
  // substring inside a longer word that's clearly a glued-together
  // concatenation (only for name parts of 4+ letters, to avoid short
  // words spuriously matching inside unrelated text).
  function namePartPresent(part, paymentWordSet) {
    if (paymentWordSet.has(part)) return true
    if (part.length >= 4) {
      for (const w of paymentWordSet) {
        if (w.length > part.length && w.includes(part)) return true
      }
    }
    return false
  }

  // BUG FIX: this used to return early with ONLY the manually-linked
  // students the moment any manual link existed for a payer name --
  // which meant an already-correct AUTOMATIC match for one sibling
  // would silently disappear (bounced back to "unpaid") the instant a
  // second sibling got manually linked to the same payment. A manual
  // link should always ADD to the matched set, never replace it.
  function matchStudentIdsForPayment(payment) {
    const n = normalizeName(payment.name)
    const manualIds = linksByPayerName[n] || []
    const excluded = excludedByPayerName[n]
    const dropExcluded = list => excluded ? list.filter(s => !excluded.has(s.id)) : list

    let autoIds = []
    if (studentByNormalizedName[n]) {
      const sid = studentByNormalizedName[n]
      autoIds = excluded?.has(sid) ? [] : [sid]
    } else {
      const paymentWords = wordsOf(payment.name)
      const paymentWordSet = new Set(paymentWords)

      const nameCandidates = dropExcluded(students.filter(s => {
        const fw = wordsOf(s.members?.first_name)
        const lw = wordsOf(s.members?.last_name)
        if (!fw.length || !lw.length) return false
        return fw.every(w => namePartPresent(w, paymentWordSet)) && lw.every(w => namePartPresent(w, paymentWordSet))
      }))
      // A full first+last name match is a strong, reliable signal on its
      // own -- finding it for MORE than one student just means a family
      // payment genuinely covering several siblings (e.g. "Smith Family -
      // John and Jane Smith"), not an ambiguous guess. All of them get
      // matched automatically. The looser surname-only/first-name-only
      // fallbacks below stay conservative and single-match-only, since
      // those are weaker signals where ambiguity really does mean "don't guess".
      if (nameCandidates.length >= 1) {
        autoIds = nameCandidates.map(s => s.id)
      } else {
        const surnameCandidates = []
        for (const w of paymentWordSet) {
          if (w.length >= 3 && lastNameCounts[w] === 1) {
            surnameCandidates.push(...students.filter(s => normalizeName(s.members?.last_name) === w))
          } else if (w.length >= 5 && lastWordCounts[w] === 1) {
            // one word of a double-barrelled / two-word surname (e.g. "Rychnov" for "Mohammed Rychnov")
            surnameCandidates.push(...students.filter(s => wordsOf(s.members?.last_name).includes(w)))
          }
        }
        const filteredSurname = dropExcluded(surnameCandidates)
        if (filteredSurname.length === 1) {
          autoIds = [filteredSurname[0].id]
        } else {
          const firstNameCandidates = []
          for (const w of paymentWordSet) {
            if (w.length >= 4 && firstNameCounts[w] === 1) {
              firstNameCandidates.push(...students.filter(s => normalizeName(s.members?.first_name) === w))
            }
          }
          const filteredFirst = dropExcluded(firstNameCandidates)
          if (filteredFirst.length === 1) autoIds = [filteredFirst[0].id]
        }
      }
    }

    // Union, not replace -- a manual link for one sibling never hides
    // an already-correct automatic match for another sibling on the
    // same payment. Deduplicated in case the same student is somehow
    // in both (e.g. manually confirming what was already auto-matched).
    return [...new Set([...manualIds, ...autoIds])]
  }

  // Map of studentId -> the payment(s) that matched them, so the
  // Paid students card can show what payment they're linked to.
  // Each entry keeps the payment's index in the master `payments`
  // array (not a filtered-list index) so a payment can be selected
  // for linking whether it's showing up as unmatched OR already
  // matched to someone else -- this is what makes it possible to
  // link ONE payment to MULTIPLE students (e.g. a parent paying for
  // several siblings in one standing order).
  // Payments containing a configured ad-hoc keyword (e.g. "Level Up"
  // sessions, equipment purchases) are pulled out here entirely --
  // shown separately for visibility, but never matched to a student or
  // counted toward their standing order being paid.
  function isAdhocPayment(name) {
    const lower = (name || '').toLowerCase()
    return adhocKeywords.some(kw => kw.trim() && lower.includes(kw.trim().toLowerCase()))
  }

  const paymentsByStudentId = {}
  const unmatchedPayments = []
  const adhocPayments = []
  payments.forEach((p, idx) => {
    if (isAdhocPayment(p.name)) { adhocPayments.push({ payment: p, idx }); return }
    const sids = matchStudentIdsForPayment(p)
    if (sids.length) sids.forEach(sid => (paymentsByStudentId[sid] ||= []).push({ payment: p, idx }))
    else unmatchedPayments.push({ payment: p, idx })
  })
  const matchedStudentIds = new Set(Object.keys(paymentsByStudentId))
  const sortByName = (a, b) => studentFullName(a).localeCompare(studentFullName(b))
  // Sponsored students always count as "paid" -- their fees are covered
  // another way, so they shouldn't need to appear in every upload to
  // avoid being chased for payment.
  const cashIds = new Set(cashPaid[cashMonth] || [])
  // Pays another coach directly: shown in that coach's own list, not in paid / unpaid
  const coachLists = payCoachOptions.map(c => ({ coach: c, students: venueFilteredStudents.filter(s => s.pays_coach === c).sort(sortByName) }))
  const paysCoach = s => !!s.pays_coach
  const unpaidStudents = venueFilteredStudents.filter(s => s.members?.status !== 'pending' && !paysCoach(s) && !matchedStudentIds.has(s.id) && !s.sponsored && !cashIds.has(s.id)).sort(sortByName)
  const paidStudents = venueFilteredStudents.filter(s => !paysCoach(s) && (matchedStudentIds.has(s.id) || s.sponsored)).sort(sortByName)
  const cashStudents = venueFilteredStudents.filter(s => !paysCoach(s) && cashIds.has(s.id) && !matchedStudentIds.has(s.id) && !s.sponsored).sort(sortByName)

  async function linkPayment(payment, studentId) {
    // Capture whatever existed for this exact pairing before this
    // change, so undo can put it back exactly as it was (not just
    // delete the new link, which would be wrong if one already existed).
    const priorLink = payerLinks.find(l => l.payer_name === payment.name && l.student_id === studentId) || null
    // excluded: false explicitly clears any earlier "this isn't right"
    // rejection stored against this exact payment+student pairing, so
    // re-linking after a mistaken exclusion works correctly.
    const { error } = await supabase.from('payer_links').upsert(
      { payer_name: payment.name, student_id: studentId, excluded: false },
      { onConflict: 'payer_name,student_id' }
    )
    if (error) { alert('Error saving link: ' + error.message); return }
    setPayerLinks(prev => {
      const others = prev.filter(l => !(l.payer_name === payment.name && l.student_id === studentId))
      return [...others, { payer_name: payment.name, student_id: studentId, excluded: false }]
    })
    setSelectedPaymentIdx(null)
    setLastAction({
      label: `Linked "${payment.name}" to a student`,
      undo: async () => {
        if (priorLink) {
          await supabase.from('payer_links').upsert(priorLink, { onConflict: 'payer_name,student_id' })
          setPayerLinks(prev => [...prev.filter(l => !(l.payer_name === payment.name && l.student_id === studentId)), priorLink])
        } else {
          await supabase.from('payer_links').delete().eq('payer_name', payment.name).eq('student_id', studentId)
          setPayerLinks(prev => prev.filter(l => !(l.payer_name === payment.name && l.student_id === studentId)))
        }
      },
    })
  }

  async function unlinkPayment(payerName, studentId) {
    const priorLink = payerLinks.find(l => l.payer_name === payerName && l.student_id === studentId) || null
    const { error } = await supabase.from('payer_links').delete().eq('payer_name', payerName).eq('student_id', studentId)
    if (error) { alert('Error removing link: ' + error.message); return }
    setPayerLinks(prev => prev.filter(l => !(l.payer_name === payerName && l.student_id === studentId)))
    if (priorLink) {
      setLastAction({
        label: `Unlinked "${payerName}"`,
        undo: async () => {
          await supabase.from('payer_links').upsert(priorLink, { onConflict: 'payer_name,student_id' })
          setPayerLinks(prev => [...prev.filter(l => !(l.payer_name === payerName && l.student_id === studentId)), priorLink])
        },
      })
    }
  }

  // For an AUTOMATIC match (not a manually-created link) there's nothing
  // to delete -- the pairing was never stored anywhere, it's recomputed
  // fresh from the matching rules every render. So "this is wrong" has to
  // be recorded as an explicit rejection instead, which the matcher then
  // knows to skip for that exact payment name going forward.
  async function rejectAutoMatch(payment, studentId) {
    const priorLink = payerLinks.find(l => l.payer_name === payment.name && l.student_id === studentId) || null
    const { error } = await supabase.from('payer_links').upsert(
      { payer_name: payment.name, student_id: studentId, excluded: true },
      { onConflict: 'payer_name,student_id' }
    )
    if (error) { alert('Error saving rejection: ' + error.message); return }
    setPayerLinks(prev => {
      const others = prev.filter(l => !(l.payer_name === payment.name && l.student_id === studentId))
      return [...others, { payer_name: payment.name, student_id: studentId, excluded: true }]
    })
    setLastAction({
      label: `Marked "${payment.name}" as wrong student`,
      undo: async () => {
        if (priorLink) {
          await supabase.from('payer_links').upsert(priorLink, { onConflict: 'payer_name,student_id' })
          setPayerLinks(prev => [...prev.filter(l => !(l.payer_name === payment.name && l.student_id === studentId)), priorLink])
        } else {
          await supabase.from('payer_links').delete().eq('payer_name', payment.name).eq('student_id', studentId)
          setPayerLinks(prev => prev.filter(l => !(l.payer_name === payment.name && l.student_id === studentId)))
        }
      },
    })
  }

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ flex: 1 }}>
          <h1>CRM</h1>
          <p>Standing orders, and more to come</p>
        </div>
        <AdminPushToggle />
      </div>

      {(() => {
        const thisMonth = new Date().toISOString().slice(0, 7)
        const standingOrderDue = standingOrderCheckMonth !== null && standingOrderCheckMonth !== thisMonth
        const standingOrderNeverChecked = standingOrderCheckMonth === null
        const birthdaysToday = birthdays.filter(b => b.daysUntil === 0)
        const birthdaysThisWeek = birthdays.filter(b => b.daysUntil > 0 && b.daysUntil <= 7)
        const hasAnyReminder = !isHeadCoach && (enqToContact.count > 0 || standingOrderDue || standingOrderNeverChecked || missedActiveCount > 0 || birthdaysToday.length > 0 || birthdaysThisWeek.length > 0)
        if (!hasAnyReminder) return null
        // small tiles side by side: emoji + number + a word -- tap one to go to it (hold / hover for the detail)
        const tiles = [
          enqToContact.count > 0 && { k: 'enq', icon: 'inbox', n: enqToContact.count, label: enqToContact.today > 0 ? `to contact · ${enqToContact.today} new` : 'to contact', colour: '#1D9E75', tab: 'enquiries',
            title: `${enqToContact.today ? `${enqToContact.today} new today. ` : ''}${enqToContact.count} enquiries to contact` },
          (standingOrderDue || standingOrderNeverChecked) && { k: 'so', icon: 'clipboard', n: '!', label: 'S/O check', colour: '#EF9F27', tab: 'standing_orders',
            title: `Standing order check ${standingOrderNeverChecked ? 'never marked done' : `not done for ${new Date().toLocaleDateString('en-GB', { month: 'long' })}`} -- press and hold to mark done`, hold: markStandingOrderCheckDone },
          missedActiveCount > 0 && (() => {
            // follows the Missed training filter (group / class) so the number matches the list
            const filtered = mtGroup !== 'all' || mtClass !== 'all'
            const grp = (MT_GROUPS.find(g => g[0] === mtGroup) || [])[1]
            return { k: 'missed', icon: 'alert', n: filtered ? mtActiveRows.length : missedActiveCount, label: filtered ? `missed · ${grp || 'filtered'}` : 'missed training', colour: '#E24B4A', tab: 'missed_training',
              title: `${filtered ? mtActiveRows.length + ' in this filter, ' : ''}${missedActiveCount} students have missed training` }
          })(),
          birthdaysToday.length > 0 && { k: 'bday', icon: 'cake', n: birthdaysToday.length, label: 'birthday today', colour: '#378ADD', tab: 'birthdays', title: birthdaysToday.map(b => b.student.members?.first_name).join(', ') },
          birthdaysThisWeek.length > 0 && { k: 'bweek', icon: 'calendar', n: birthdaysThisWeek.length, label: 'birthdays this week', colour: '#378ADD', tab: 'birthdays', title: birthdaysThisWeek.map(b => b.student.members?.first_name).join(', ') },
        ].filter(Boolean)
        return (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(tiles.length, 4)}, minmax(0, 1fr))`, gap: 8, marginBottom: 20 }}>
            {tiles.map(t => (
              <button key={t.k} type="button" title={t.title} onClick={() => { if (t.tab === 'birthdays') { setMsgList('birthdays'); setTab('messages'); if (!birthdaysLoaded) loadBirthdays() } else setTab(t.tab) }}
                onContextMenu={t.hold ? e => { e.preventDefault(); if (confirm('Mark the standing order check done for this month?')) t.hold() } : undefined}
                style={{ background: t.colour + '18', border: `1px solid ${t.colour}55`, borderRadius: 12, padding: '10px 6px', cursor: 'pointer', fontFamily: 'var(--font-sans)', color: 'var(--text)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><KcIcon name={t.icon} size={22} color={t.colour} /><b style={{ fontSize: 22, color: t.colour, lineHeight: 1 }}>{t.n}</b></span>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', textAlign: 'center', lineHeight: 1.2 }}>{t.label}</span>
              </button>
            ))}
          </div>
        )
      })()}

      {(() => {
        const TAB_DEFS = {
          level_up: { label: 'Level Up', colour: '#E24B4A', onSelect: () => setTab('level_up') },
          awards: { label: '🏆 Awards', colour: '#EF9F27', onSelect: () => setTab('awards') },
          marketing: { label: '📣 Campaigns', colour: '#EC4899', onSelect: () => setTab('marketing') },
          posts: { label: '📸 Posts', colour: '#A855F7', onSelect: () => setTab('posts') },
          winback: { label: '🔁 Win back', colour: '#F97316', onSelect: () => setTab('winback') },
          mreport: { label: '📊 Marketing report', colour: '#06B6D4', onSelect: () => setTab('mreport') },
          sell: { label: 'Sell', colour: '#1D9E75', onSelect: () => setTab('sell') },
          sales: { label: 'Sales', colour: '#8B5CF6', onSelect: () => setTab('sales') },
          stock: { label: 'Stock', colour: '#06B6D4', onSelect: () => setTab('stock') },
          parent_requests: { label: `Parent requests${parentReqCount > 0 ? ` (${parentReqCount})` : ''}`, colour: '#E24B4A', onSelect: () => setTab('parent_requests') },
          standing_orders:  { label: 'Standing orders', colour: '#378ADD', onSelect: () => setTab('standing_orders') },
          missed_training:  { label: (() => { const n = (mtGroup !== 'all' || mtClass !== 'all') ? mtActiveRows.length : missedActiveCount; return `Missed training${n > 0 ? ` (${n})` : ''}` })(), colour: '#EF9F27', onSelect: () => { setTab('missed_training'); if (!missedTrainingLoaded) loadMissedTraining() } },
          stopped_training: { label: `Stopped training${stoppedStudents.length > 0 ? ` (${stoppedStudents.length})` : ''}`, colour: '#E24B4A', onSelect: () => { setTab('stopped_training'); if (!stoppedLoaded) loadStoppedStudents() } },
          grading_requests: { label: `Grading requests${gradingRequests.filter(r => !r.coach_approved).length > 0 ? ` (${gradingRequests.filter(r => !r.coach_approved).length})` : ''}`, colour: '#8B5CF6', onSelect: () => { setTab('grading_requests'); loadGradingRequests() } },
          birthdays:        { label: `Birthdays${birthdays.length > 0 ? ` (${birthdays.length})` : ''}`, colour: '#EC4899', onSelect: () => { setTab('birthdays'); if (!birthdaysLoaded) loadBirthdays() } },
          enquiries:        { label: 'Enquiries', colour: '#1D9E75', onSelect: () => { setTab('enquiries'); if (!enquiriesLoaded) loadEnquiries() } },
          trackers:         { label: '📊 Reports', colour: '#06B6D4', onSelect: () => { setTab('trackers'); if (!enquiriesLoaded) loadEnquiries(); if (!leadSourcesLoaded) loadLeadSources(); if (!joinsStopsLoaded) loadJoinsVsStops(); if (!trainedPerDayLoaded) loadTrainedPerDay() } },
          messages:         { label: `Messages${birthdays.length > 0 ? ` · ${birthdays.length} birthdays` : ''}`, colour: '#6366F1', onSelect: () => { setTab('messages'); if (!birthdaysLoaded) loadBirthdays() } },
          email:            { label: 'Email', colour: '#14B8A6', onSelect: () => { setTab('email'); if (!inboxLoaded) loadInbox() } },
          courses:          { label: `Notices${courses.length > 0 ? ` (${courses.length})` : ''}`, colour: '#64748B', onSelect: () => { setTab('courses'); if (!coursesLoaded) loadCourses() } },
        }

        // Long-press (450ms) then drag horizontally to reorder tabs --
        // a quick tap still just switches tabs normally. The dragged
        // tab swaps position with whichever tab it's currently
        // overlapping, live, as the finger/cursor moves.
        function handleTabPointerDown(key, e) {
          const startX = e.clientX
          tabDragStartXRef.current = startX
          tabHoldTimerRef.current = setTimeout(() => setDraggingTab(key), 450)
        }
        function handleTabPointerMove(e) {
          if (!draggingTab) return
          const el = document.elementFromPoint(e.clientX, e.clientY)
          const overKey = el?.closest?.('[data-tab-key]')?.getAttribute('data-tab-key')
          if (overKey && overKey !== draggingTab) {
            setTabOrder(prev => {
              const next = [...prev]
              const from = next.indexOf(draggingTab)
              const to = next.indexOf(overKey)
              if (from === -1 || to === -1) return prev
              next.splice(from, 1)
              next.splice(to, 0, draggingTab)
              return next
            })
          }
        }
        function handleTabPointerUp(key) {
          clearTimeout(tabHoldTimerRef.current)
          if (draggingTab) { setDraggingTab(null); return } // was a drag -- don't also fire the tap-select
          TAB_DEFS[key].onSelect()
        }

        return (
          <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', marginBottom: 20, overflowX: 'auto', WebkitOverflowScrolling: 'touch', flexWrap: 'nowrap' }}
            onPointerMove={handleTabPointerMove}>
            {tabOrder.map(key => {
              const def = TAB_DEFS[key]
              if (!def) return null
              if (isHeadCoach && !HEAD_COACH_TABS.includes(key)) return null
              if (key === 'mreport') return null   // now the top of 📊 Reports
              if (key === 'birthdays') return null   // now a list inside Messages
              if (key === 'stopped_training' && isAdmin) return null   // admins: it's Win back → Stopped now (coaches without Win back keep it)
              if ((key === 'marketing' || key === 'posts' || key === 'winback') && !isAdmin) return null   // campaigns and spend: admin only
              const active = tab === key
              return (
                <button key={key} data-tab-key={key}
                  onPointerDown={e => handleTabPointerDown(key, e)}
                  onPointerUp={() => handleTabPointerUp(key)}
                  onPointerLeave={() => clearTimeout(tabHoldTimerRef.current)}
                  style={{
                    padding: '8px 16px', fontSize: 13, cursor: 'pointer', flexShrink: 0,
                    borderRadius: 'var(--radius)',
                    border: `1px solid ${active ? def.colour : 'transparent'}`,
                    background: draggingTab === key ? 'var(--bg-secondary)' : active ? `${def.colour}18` : 'none',
                    opacity: draggingTab === key ? 0.6 : 1,
                    color: def.colour,
                    fontWeight: active ? 600 : 400,
                    userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
                  }}>{def.label}</button>
              )
            })}
          </div>
        )
      })()}


      {tab === 'level_up' && <LevelUpPanel />}
      {tab === 'awards' && isAdmin && <AwardsPanel />}
      {tab === 'marketing' && isAdmin && <CampaignsPanel />}
      {tab === 'posts' && isAdmin && <PostsPanel />}
      {tab === 'winback' && isAdmin && <WinBackPanel sendRealEmail={sendRealEmail} />}
      {tab === 'mreport' && (() => { setTimeout(() => setTab('trackers'), 0); return null })()}
      {tab === 'stopped_training' && isAdmin && (() => { setTimeout(() => setTab('winback'), 0); return null })()}
      {tab === 'birthdays' && (() => { setTimeout(() => { setMsgList('birthdays'); setTab('messages'); if (!birthdaysLoaded) loadBirthdays() }, 0); return null })()}
      {/* 💬 Messages: one tab, two lists -- press the pill to switch (All students / Birthdays) */}
      {tab === 'messages' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <button type="button" className="btn btn-sm btn-primary" title="Press for the next list" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36 }}
            onClick={() => { const next = msgList === 'birthdays' ? 'all' : 'birthdays'; setMsgList(next); if (next === 'birthdays' && !birthdaysLoaded) loadBirthdays() }}>
            {msgList === 'birthdays' ? <><KcIcon name="cake" size={15} /> Birthdays (next 4 weeks){birthdays.length ? ` · ${birthdays.length}` : ''}</> : <><KcIcon name="users" size={15} /> All students</>} ↻
          </button>
        </div>
      )}
      {tab === 'sell' && <StockPanel key="sell" section="sell" />}
      {tab === 'sales' && <StockPanel key="sales" section="sales" />}
      {tab === 'stock' && <StockPanel key="stock" section="stock" />}
      {msgPrompt && <MessagePrompt kind={msgPrompt.kind} recipients={msgPrompt.recipients} onClose={() => setMsgPrompt(null)}
        onSent={msgPrompt.kind === 'starter' ? async r => { await supabase.from('enquiries').update({ contact_count: (r.contact_count || 0) + 1, last_contacted_at: new Date().toISOString() }).eq('id', r.id) } : undefined} />}
      {introPick && (() => {
        const dayName = introPick.date ? new Date(introPick.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long' }) : ''
        const dayClasses = enqClasses.filter(c => dayName && String(c.day_of_week || '').toLowerCase().split('/').some(d => dayName.toLowerCase().startsWith(d.trim().slice(0, 3))))
        const save = async () => {
          const ok = await saveEnquiryFields(introPick.enq.id, { intro_date: introPick.date || null, intro_class_id: introPick.classId || null })
          if (ok) setIntroPick(null)
        }
        return (
          <div className="ets-backdrop" onClick={() => setIntroPick(null)}>
            <div className="ets-sheet intro-sheet" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()} role="dialog" aria-label="Intro session">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <b>📅 Intro session — {introPick.enq.name}</b>
                <button className="btn btn-sm" onClick={() => setIntroPick(null)}>Skip</button>
              </div>
              <p className="intro-hint" style={{ color: 'var(--text-secondary)', margin: '0 0 12px' }}>When is their free intro? (Optional — Skip if you don't know yet.)</p>
              <div className="field"><label>Date</label>
                <input type="date" value={introPick.date} onChange={e => setIntroPick(p => ({ ...p, date: e.target.value, classId: '' }))} /></div>
              {introPick.date && (
                <div className="field"><label>Class{dayName ? ` (${dayName})` : ''}</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {!dayClasses.length && <span style={{ color: 'var(--text-tertiary)' }}>No classes on {dayName}s in the timetable.</span>}
                    {dayClasses.map(c => (
                      <button key={c.id} type="button" className={`btn${introPick.classId === c.id ? ' btn-primary' : ''}`} style={{ justifyContent: 'flex-start' }}
                        onClick={() => setIntroPick(p => ({ ...p, classId: c.id }))}>
                        <b>{String(c.start_time).slice(0, 5)}</b>&nbsp;·&nbsp;{c.name}{introPick.classId === c.id ? '  ✓' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={!introPick.date} onClick={save}>Save intro</button>
                <button className="btn" onClick={() => setIntroPick(null)}>Skip</button>
              </div>
            </div>
          </div>
        )
      })()}
      {enqUndo && tab === 'enquiries' && (
        <div className="enq-undo" role="status">
          <span>Moved <b>{enqUndo.name}</b> to {STAGE_NAME[enqUndo.to] || enqUndo.to}</span>
          <button type="button" onClick={undoEnquiryStatus}>↺ Undo ({Math.max(0, Math.ceil((enqUndo.until - Date.now()) / 1000))}s)</button>
          <button type="button" className="x" aria-label="Dismiss" onClick={() => setEnqUndo(null)}>✕</button>
        </div>
      )}
      {tab === 'parent_requests' && <ParentRequestsPanel onCount={setParentReqCount} />}

      {tab === 'enquiries' && (
        <div>
          {/* 📋 who to chase today + 📊 how enquiries are turning out */}
          <EnquiryToDo enquiries={isHeadCoach ? enquiries.filter(e => !e.venue || e.venue !== 'kr-centre') : enquiries} templates={enquiryTemplates} classes={enqClasses}
            onContact={contactEnquiry} onPatch={patchEnquiry} onNotInterested={e => updateEnquiryStatus(e.id, 'not_interested')}
            onOpen={e => { setEnquiryStatusFilter('all'); setEnqSearch(e.name) }} />
          <EnquiryFunnel enquiries={enquiries} />
          {/* toolbar: status · + Log new enquiry · Templates · Facebook import, Export on the right */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
            <button className="btn btn-sm btn-primary" onClick={() => { setShowNewEnquiryForm(true); setEnquiryDraft({ name: '', contact_phone: '', contact_email: '', contact_method: 'call', enquiry_date: new Date().toISOString().split('T')[0], notes: '' }) }}>+ Log new enquiry</button>
            <button className="btn btn-sm" onClick={() => setEnqTemplatesOpen(true)} title="View, edit and add enquiry message templates">📝 Templates</button>
            <label className="btn btn-sm" style={{ cursor: 'pointer', display: 'inline-flex' }}>
              {importingFacebookLeads ? 'Importing…' : '📥 Import Facebook leads file'}
              <input type="file" accept=".xls,.xlsx,.csv" style={{ display: 'none' }} disabled={importingFacebookLeads}
                onChange={e => { if (e.target.files[0]) importFacebookLeadsFile(e.target.files[0]); e.target.value = '' }} />
            </label>
            <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => exportToExcel(enquiries.map(e => ({
              Name: e.name, Phone: e.contact_phone || '', Email: e.contact_email || '',
              Method: e.contact_method, Date: e.enquiry_date, Status: e.status, Notes: e.notes || '',
              'Linked member': e.members ? `${e.members.first_name} ${e.members.last_name}` : '',
            })), 'enquiries')}>⬇️ Export</button>
          </div>
          {facebookImportResult && (
            <div style={{ fontSize: 12, marginBottom: 10, color: facebookImportResult.error ? '#E24B4A' : 'var(--text-secondary)' }}>
              {facebookImportResult.error || `Added ${facebookImportResult.added} new, skipped ${facebookImportResult.skipped} already imported`}
            </div>
          )}

          {/* two pills -- press to step to the next: how they got in touch, and stage (with counts) */}
          {(() => {
            const METHODS = [['all', 'All methods'], ['call', 'Call'], ['text', 'Text'], ['email', 'Email'], ['facebook_ad', 'Social media']]
            const STAGES = [['all', 'All stages', '#888'], ['not_started', 'Enquiries', '#EF9F27'], ['contacted', 'Contacted', '#378ADD'], ['trial_booked', 'Booked', '#8B5CF6'], ['attended', 'Attended', '#0EA5A4'], ['joined', 'Joined', '#1D9E75'], ['waiting_list', 'Waiting list', '#EF9F27'], ['not_interested', 'Not interested', '#9CA3AF']]
            const countOf = val => enquiries.filter(e => (val === 'all' || e.status === val) && (enquiryMethodFilter === 'all' || e.contact_method === enquiryMethodFilter)).length
            const mi = Math.max(0, METHODS.findIndex(m => m[0] === enquiryMethodFilter)), si = Math.max(0, STAGES.findIndex(st => st[0] === enquiryStatusFilter))
            const [sv, sl, sc] = STAGES[si]
            const pill = (on, colour) => ({ padding: '5px 14px', borderRadius: 20, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-sans)', whiteSpace: 'nowrap',
              border: `1px solid ${on ? colour : 'var(--border)'}`, background: on ? colour + '18' : 'transparent', color: on ? colour : 'var(--text-secondary)', fontWeight: 600 })
            return (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                <button type="button" title="Press for the next way they got in touch" style={pill(enquiryMethodFilter !== 'all', '#378ADD')}
                  onClick={() => setEnquiryMethodFilter(METHODS[(mi + 1) % METHODS.length][0])}>📞 {METHODS[mi][1]} ↻</button>
                <button type="button" title="Press for the next stage" style={pill(sv !== 'all', sc)}
                  onClick={() => setEnquiryStatusFilter(STAGES[(si + 1) % STAGES.length][0])}>{countOf(sv)} {sl} ↻</button>
              </div>
            )
          })()}
          {!isHeadCoach && enquiries.some(e => e.venue) && (
            (() => {
              // one pill: press to step through All venues → KR Centre → Derby Moore → Moorways
              const V = [['all', 'All venues'], ['kr-centre', 'KR Centre'], ['derby-moore', 'Derby Moore'], ['moorways', 'Moorways']]
              const i = Math.max(0, V.findIndex(v => v[0] === enqVenue)), [k, l] = V[i]
              const n = k === 'all' ? enquiries.length : enquiries.filter(e => (e.venue || 'kr-centre') === k).length
              return (
                <button type="button" title="Press for the next venue" onClick={() => setEnqVenue(V[(i + 1) % V.length][0])}
                  style={{ padding: '5px 14px', borderRadius: 20, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-sans)', marginBottom: 10, fontWeight: 600,
                    border: `1px solid ${k !== 'all' ? '#378ADD' : 'var(--border)'}`, background: k !== 'all' ? '#378ADD18' : 'transparent', color: k !== 'all' ? '#378ADD' : 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <KcIcon name="building" size={14} /> {l} {n} ↻
                </button>
              )
            })()
          )}
          {showNewEnquiryForm && !editingEnquiryId && enquiryForm()}
          <div style={{ position: 'relative', margin: '4px 0 10px' }}>
            <input type="search" value={enqSearch} onChange={e => setEnqSearch(e.target.value)} placeholder="🔍 Search enquiries — name, phone, email, child's name, notes"
              aria-label="Search enquiries"
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 36px 10px 12px', borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 15 }} />
            {enqSearch && <button type="button" onClick={() => setEnqSearch('')} aria-label="Clear search"
              style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', fontSize: 18, color: 'var(--text-tertiary)', cursor: 'pointer' }}>×</button>}
          </div>
          {enqSel.length > 0 && (
            <div className="enq-bulk">
              <b>{enqSel.length} selected</b>
              <button className="btn btn-sm btn-primary" onClick={() => setEnqSendOpen(true)}>📨 Send template</button>
              <button className="btn btn-sm" onClick={() => setEnqSel([])}>Cancel</button>
            </div>
          )}
          {enqTemplatesOpen && (
            <EnquirySendTemplates classes={enqClasses} manageOnly templates={enquiryTemplates.filter(t => kindOf(t) === 'enquiry')} onSaveTemplates={saveEnquiryTemplates} onClose={() => setEnqTemplatesOpen(false)}
              allEnquiries={enquiries} noEmail={isHeadCoach} sendEmail={sendRealEmail} onSent={enquiryTemplateSent} />
          )}
          {enqSendOpen && (
            <EnquirySendTemplates
              classes={enqClasses}
              noEmail={isHeadCoach}
              enquiries={enquiries.filter(e => enqSel.includes(e.id))}
              templates={enquiryTemplates.filter(t => kindOf(t) === 'enquiry')}
              onSaveTemplates={saveEnquiryTemplates}
              sendEmail={sendRealEmail}
              onSent={enquiryTemplateSent}
              onClose={() => { setEnqSendOpen(false); setEnqSel([]) }}
            />
          )}
          {!enquiriesLoaded ? (
            <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(() => {
                const sq = enqSearch.trim().toLowerCase()
                const sqDigits = sq.replace(/[^0-9]/g, '')
                const matchesSearch = e => {
                  if (!sq) return true
                  const forNames = Array.isArray(e.enquiry_for?.names) ? e.enquiry_for.names.join(' ') : ''
                  const hay = `${e.name || ''} ${e.contact_email || ''} ${forNames} ${e.notes || ''}`.toLowerCase()
                  if (hay.includes(sq)) return true
                  // phone: match on digits, so "07700 900" finds "07700900123" and +44 numbers
                  if (sqDigits.length >= 3) {
                    const ph = String(e.contact_phone || '').replace(/[^0-9]/g, '')
                    const local = ph.startsWith('44') ? '0' + ph.slice(2) : ph
                    if (ph.includes(sqDigits) || local.includes(sqDigits)) return true
                  }
                  return false
                }
                const shown = enquiries.filter(e => (enquiryStatusFilter === 'all' || e.status === enquiryStatusFilter) && (enquiryMethodFilter === 'all' || e.contact_method === enquiryMethodFilter)
                  && (enqVenue === 'all' || (e.venue || 'kr-centre') === enqVenue) && matchesSearch(e))
                if (sq && !shown.length) return <p style={{ fontSize: 13, color: 'var(--text-tertiary)', padding: '8px 2px' }}>No enquiries match "{enqSearch.trim()}".</p>
                const renderCard = enq => {
                if (editingEnquiryId === enq.id) return <div key={enq.id} id={`enq-${enq.id}`}>{enquiryForm()}</div>
                const stageIdx = ENQUIRY_STAGES.findIndex(s => s.key === enq.status)
                const stage = stageIdx >= 0 ? ENQUIRY_STAGES[stageIdx] : ENQUIRY_STAGES[0]
                const sentTo = enq.status === 'sent_derby_moore' ? 'Derby Moore' : enq.status === 'sent_moorways' ? 'Moorways' : null
                const borderColour = enq.status === 'not_interested' ? '#9CA3AF' : enq.status === 'waiting_list' ? '#EF9F27' : sentTo ? '#6366F1' : stage.colour
                // 📱 phone: a simple card -- 📞 · WhatsApp · stage · ⋯ (⋯ opens the full card with every button)
                if (enqPhoneW && !enqFull[enq.id] && !enqSel.length) {
                  const sb = speedBadge(enq), intro = introOf(enq, enqClasses)
                  const NAMES = { not_started: 'Enquiry', contacted: 'Contacted', trial_booked: 'Trial booked', attended: 'Attended', joined: 'Joined' }
                  const ib = { minHeight: 44, fontSize: 20, padding: 0, justifyContent: 'center', width: '100%', lineHeight: 1 }
                  return (
                    <div key={enq.id} id={`enq-${enq.id}`} className="card" style={{ padding: 12, borderLeft: `4px solid ${borderColour}` }}>
                      <div onClick={() => setEnqFull(f => ({ ...f, [enq.id]: true }))} style={{ cursor: 'pointer', marginBottom: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: 15 }}>{enq.name}</span>
                          {sb && <span style={{ fontSize: 10, color: sb.colour, border: `1px solid ${sb.colour}88`, borderRadius: 8, padding: '0 6px' }}>{sb.label}</span>}
                          {enq.duplicate_of && <span style={{ fontSize: 10, color: '#E24B4A' }}>⚠ duplicate?</span>}
                          <span style={{ marginLeft: 'auto', fontSize: 11, color: borderColour, border: `1px solid ${borderColour}88`, borderRadius: 8, padding: '1px 8px' }}>{sentTo ? `Sent to ${sentTo}` : enq.status === 'not_interested' ? 'Not interested' : enq.status === 'waiting_list' ? 'Waiting list' : (NAMES[enq.status] || enq.status)}</span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                          {[enq.contact_phone, enq.enquiry_for?.names?.length ? `for ${enq.enquiry_for.names.join(', ')}` : null, intro ? `Intro ${intro.short}` : null,
                            enq.next_follow_up && !['joined', 'not_interested'].includes(enq.status) ? `Follow up ${new Date(enq.next_follow_up + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : null,
                            enq.contact_count ? `${enq.contact_count} contact${enq.contact_count === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
                        {enq.contact_phone ? <a className="btn btn-sm" style={ib} aria-label="Call" href={`tel:${enq.contact_phone}`} onClick={() => contactEnquiry(enq, 'call')}>📞</a> : <span className="btn btn-sm" style={{ ...ib, opacity: 0.3 }}>📞</span>}
                        {enq.contact_phone || enq.contact_email ? <button type="button" className="btn btn-sm" style={{ ...ib, borderColor: '#25D36688' }} aria-label="Message (WhatsApp, text, email, templates)" onClick={() => setContactPopupFor(enq)}><WaIcon size={22} /></button> : <span className="btn btn-sm" style={{ ...ib, opacity: 0.3 }}><WaIcon size={22} /></span>}
                        <select aria-label="Stage" value={enq.status} onChange={e => updateEnquiryStatus(enq.id, e.target.value)} style={{ minHeight: 44, fontSize: 13, width: '100%' }}>
                          {ENQUIRY_STAGES.map(st => <option key={st.key} value={st.key}>{NAMES[st.key]}</option>)}
                          <option value="waiting_list">Waiting list</option><option value="not_interested">Not interested</option>
                          <option value="sent_derby_moore">Sent to Derby Moore</option><option value="sent_moorways">Sent to Moorways</option>
                        </select>
                        <button type="button" className="btn btn-sm" style={ib} aria-label="More -- every option" onClick={() => setEnqFull(f => ({ ...f, [enq.id]: true }))}>⋯</button>
                      </div>
                    </div>
                  )
                }
                return (
                <div key={enq.id} className="card" style={{ padding: 14, borderLeft: `4px solid ${borderColour}`, ...(enqSel.includes(enq.id) ? { outline: '2px solid #378ADD', background: 'color-mix(in srgb, #378ADD 8%, var(--bg))' } : {}) }}
                  onPointerDown={e => {
                    if (e.target.closest('button, a, input, textarea, select')) return
                    enqHoldFired.current = false
                    enqHold.current = setTimeout(() => { enqHoldFired.current = true; if (navigator.vibrate) navigator.vibrate(20); setEnqSel(p => p.includes(enq.id) ? p : [...p, enq.id]) }, 450)
                  }}
                  onPointerUp={() => clearTimeout(enqHold.current)} onPointerLeave={() => clearTimeout(enqHold.current)} onPointerMove={e => { if (Math.abs(e.movementY) > 3) clearTimeout(enqHold.current) }}
                  onClickCapture={e => {
                    if (enqHoldFired.current) { enqHoldFired.current = false; e.stopPropagation(); e.preventDefault(); return }
                    if (enqSel.length && !e.target.closest('button, a, input, textarea, select')) {
                      e.stopPropagation(); e.preventDefault()
                      setEnqSel(p => p.includes(enq.id) ? p.filter(x => x !== enq.id) : [...p, enq.id])
                    }
                  }}
                  onContextMenu={e => e.preventDefault()}>
                  {enqPhoneW && enqFull[enq.id] && <button type="button" className="btn btn-sm" style={{ marginBottom: 8 }} onClick={() => setEnqFull(f => { const x = { ...f }; delete x[enq.id]; return x })}>▲ Less</button>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 10, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {sentTo ? (
                        <>
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#6366F1' }}>➡️ Sent to {sentTo}</span>
                          <button className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => updateEnquiryStatus(enq.id, 'not_started')}>↺ Reopen</button>
                        </>
                      ) : enq.status === 'not_interested' ? (
                        <>
                          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Not interested</span>
                          <button className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => updateEnquiryStatus(enq.id, 'not_started')}>↺ Reopen</button>
                        </>
                      ) : enq.status === 'waiting_list' ? (
                        <>
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#EF9F27' }}>Waiting list</span>
                          <button className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => updateEnquiryStatus(enq.id, 'not_started')}>↺ Reopen</button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => handleProgressClick(enq)} style={{
                            padding: '5px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-sans)',
                            border: `1px solid ${stage.colour}`, background: stage.colour + '18', color: stage.colour,
                          }}>
                            {stage.label}
                          </button>
                          {enq.status !== 'joined' && (
                            <button className="btn btn-sm" style={{ fontSize: 10, color: 'var(--text-tertiary)' }} onClick={() => updateEnquiryStatus(enq.id, 'waiting_list')}>Waiting list</button>
                          )}
                          {enq.status !== 'joined' && (
                            <button className="btn btn-sm" style={{ fontSize: 10, color: 'var(--text-tertiary)' }} onClick={() => updateEnquiryStatus(enq.id, 'not_interested')}>Not interested</button>
                          )}
                          {enq.status !== 'joined' && !isHeadCoach && (
                            <select value="" aria-label="Send this enquiry to another venue" onChange={e => e.target.value && updateEnquiryStatus(enq.id, e.target.value)}
                              style={{ fontSize: 10, height: 26, padding: '0 6px', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--bg)', color: 'var(--text-tertiary)', cursor: 'pointer' }}>
                              <option value="">Sent to…</option>
                              <option value="sent_derby_moore">Derby Moore</option>
                              <option value="sent_moorways">Moorways</option>
                            </select>
                          )}
                        </>
                      )}
                    </div>
                    {(enq.status === 'trial_booked' || enq.status === 'contacted') && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text-secondary)' }} title="Times contacted">
                        📞 ×{enq.contact_count || 0}
                        <button className="btn btn-sm" style={{ padding: '2px 8px' }} onClick={() => logEnquiryContact(enq, 1)} title="Log a contact">+1</button>
                        {(enq.contact_count || 0) > 0 && <button className="btn btn-sm" style={{ padding: '2px 6px', color: 'var(--text-tertiary)' }} onClick={() => logEnquiryContact(enq, -1)} title="Undo">−</button>}
                      </span>
                    )}
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button className="btn btn-sm" onClick={() => { setEditingEnquiryId(enq.id); setShowNewEnquiryForm(false); setEnquiryDraft({ status: enq.status, enquiry_for: enq.enquiry_for || null, name: enq.name === 'Unknown' ? '' : enq.name, contact_phone: enq.contact_phone || '', contact_email: enq.contact_email || '', contact_method: enq.contact_method, enquiry_date: enq.enquiry_date, notes: enq.notes || '', campaign_id: enq.campaign_id || null }) }}>Edit</button>
                      <button className="btn btn-sm" style={{ color: '#E24B4A' }} onClick={() => deleteEnquiry(enq.id)}>Delete</button>
                    </div>
                  </div>
                  <div style={{ textAlign: 'left', cursor: 'pointer' }} title="Tap to edit"
                    onClick={e => { if (e.target.closest('button, a, input, textarea, select')) return; setEditingEnquiryId(enq.id); setShowNewEnquiryForm(false); setEnquiryDraft({ status: enq.status, enquiry_for: enq.enquiry_for || null, name: enq.name === 'Unknown' ? '' : enq.name, contact_phone: enq.contact_phone || '', contact_email: enq.contact_email || '', contact_method: enq.contact_method, enquiry_date: enq.enquiry_date, notes: enq.notes || '', campaign_id: enq.campaign_id || null }) }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                          <div style={{ fontSize: 15, fontWeight: 600 }}>{enq.name}</div>
                          {(() => { const sb = speedBadge(enq); return sb ? <span style={{ fontSize: 10, color: sb.colour, border: `1px solid ${sb.colour}88`, borderRadius: 8, padding: '0 6px' }}>{sb.label}</span> : null })()}
                          {enq.contact_phone && <div><PhoneText phone={enq.contact_phone} /></div>}
                          {(() => {
                            const it = interestOf(enq), intro = introOf(enq, enqClasses)
                            return (
                              <div className="enq-chips" onClick={e => e.stopPropagation()}>
                                <label className={`enq-chip${it ? '' : ' empty'}${it?.guessed ? ' guess' : ''}`} title="What they're interested in long-term">
                                  ⭐
                                  <select value={enq.interest_group || ''} onChange={e => saveEnquiryFields(enq.id, { interest_group: e.target.value || null })}>
                                    <option value="">{it?.guessed ? `${it.group}?` : 'Interested in…'}</option>
                                    {INTEREST_GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
                                  </select>
                                </label>
                                <button type="button" className={`enq-chip${intro ? '' : ' empty'}`} title="Their free intro session"
                                  onClick={() => setIntroPick({ enq, date: enq.intro_date || '', classId: enq.intro_class_id || '' })}>
                                  📅 {intro ? `Intro: ${intro.short}` : 'Intro session…'}
                                </button>
                              </div>
                            )
                          })()}
                          {!isHeadCoach && enq.venue && enq.venue !== 'kr-centre' && (
                            <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10, background: '#6366F118', color: '#6366F1' }}>{enq.venue === 'derby-moore' ? 'Derby Moore' : 'Moorways'}</span>
                          )}
                          {(enq.enquiry_for?.self || enq.enquiry_for?.names?.length) ? (
                            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}>
                              For: {enq.enquiry_for.self ? 'themselves' : enq.enquiry_for.names.join(', ')}
                            </span>
                          ) : null}
                          {/* next follow-up · possible duplicate · contact history */}
                          {enq.next_follow_up && !['joined', 'not_interested'].includes(enq.status) && (
                            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: enq.next_follow_up <= new Date().toISOString().slice(0, 10) ? '#EF9F2722' : 'var(--bg-secondary)', color: enq.next_follow_up <= new Date().toISOString().slice(0, 10) ? '#EF9F27' : 'var(--text-secondary)' }}>
                              🔁 Follow up {new Date(enq.next_follow_up + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                            </span>
                          )}
                          {enq.duplicate_of && (
                            <span onClick={e => e.stopPropagation()} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: '#E24B4A18', color: '#E24B4A', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                              ⚠ Possible duplicate{(() => { const o = enquiries.find(x => x.id === enq.duplicate_of); return o ? ` of ${o.name}` : '' })()}
                              <button type="button" className="btn btn-sm" style={{ fontSize: 10, padding: '0 6px', minHeight: 0 }} onClick={() => mergeEnquiryInto(enq)}>Merge</button>
                              <button type="button" className="btn btn-sm" style={{ fontSize: 10, padding: '0 6px', minHeight: 0 }} onClick={() => patchEnquiry(enq, { duplicate_of: null }, 'note', 'Not a duplicate')}>Not a duplicate</button>
                            </span>
                          )}
                          <button type="button" className="btn btn-sm" style={{ fontSize: 10, padding: '1px 8px', minHeight: 0 }} onClick={e => { e.stopPropagation(); loadEnquiryHistory(enq.id) }}>🕘 History</button>
                          {enqEvents[enq.id] && (
                            <div onClick={e => e.stopPropagation()} style={{ flexBasis: '100%', fontSize: 12, background: 'var(--bg-secondary)', borderRadius: 8, padding: '6px 10px', marginTop: 4 }}>
                              {enqEvents[enq.id].length ? enqEvents[enq.id].map((ev, i) => (
                                <div key={i} style={{ display: 'flex', gap: 8, padding: '2px 0' }}>
                                  <span style={{ width: 92, flexShrink: 0, color: 'var(--text-tertiary)' }}>{new Date(ev.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                                  <span>{{ whatsapp: '🟢', text: '💬', call: '📞', email: '✉️', template: '📝', outside: '✓', status: '➡️', snooze: '💤', note: '🗒️' }[ev.kind] || '•'} {ev.detail || ev.kind}{ev.by_name ? <span style={{ color: 'var(--text-tertiary)' }}> · {ev.by_name.split(' ')[0]}</span> : null}</span>
                                </div>
                              )) : <span style={{ color: 'var(--text-tertiary)' }}>Nothing logged yet -- contacts made from now on show here.</span>}
                            </div>
                          )}
                          {enq.status === 'attended' && enq.matched_at && (
                            <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: '#0EA5A422', color: '#0EA5A4' }}
                              title="Moved here automatically: a join form came in with the same phone or email">
                              📝 Form matched{enq.members ? ` · ${enq.members.first_name} ${enq.members.last_name}` : ''}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                          {new Date(enq.enquiry_date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                          {' · '}{{ call: 'Phone call', text: 'Text message', email: 'Email', in_person: 'In person', other: 'Other', facebook_ad: 'Facebook/Instagram ad' }[enq.contact_method]}
                          {enq.campaign_id && campaignName(enq.campaign_id) ? <span style={{ color: '#EC4899' }}>{` · 📣 ${campaignName(enq.campaign_id)}`}</span> : null}
                          {enq.contact_email ? ` · ${enq.contact_email}` : ''}
                        </div>
                      </div>
                      {enq.notes && (
                        <button onClick={() => setExpandedEnquiryId(prev => prev === enq.id ? null : enq.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: 'var(--text-tertiary)', padding: 4, flexShrink: 0 }}
                          title={expandedEnquiryId === enq.id ? 'Hide message' : 'Show message'}>
                          {expandedEnquiryId === enq.id ? '▾' : '▸'}
                        </button>
                      )}
                    </div>
                    {enq.notes && expandedEnquiryId === enq.id && (
                      <div onClick={() => setViewingEnquiry(enq)}
                        style={{ fontSize: 13, color: 'var(--text)', marginTop: 8, padding: '8px 10px', background: 'var(--bg-secondary)', borderRadius: 6, maxWidth: '85%', textAlign: 'left', cursor: 'pointer' }}>
                        {enq.notes}
                      </div>
                    )}
                    {enq.members && (
                      <div style={{ fontSize: 12, color: '#1D9E75', marginTop: 8, fontWeight: 500 }}>
                        ✓ Joined — linked to {enq.members.first_name} {enq.members.last_name}
                      </div>
                    )}
                  </div>
                  <div>
                  {enq.contact_email && (
                    <div style={{ marginTop: 8 }}>
                      <button className="btn btn-sm" onClick={() => { setEmailingEnquiry(enq); setEnquiryEmailDraft({ subject: 'Following up from KR Centre', body: `Hi ${enq.name.split(' ')[0]},\n\n` }) }}>
                        ✉️ Email this lead
                      </button>
                    </div>
                  )}
                  {!enq.linked_member_id && (
                    <div style={{ marginTop: 8 }}>
                      {linkingEnquiryId === enq.id ? (
                        <div>
                          <input type="text" placeholder="Search members by name…" value={memberLinkSearch} onChange={e => searchMembersToLink(e.target.value)} style={{ fontSize: 12, width: '100%', marginBottom: 4 }} />
                          {memberLinkResults.map(m => (
                            <div key={m.id} onClick={() => linkEnquiryToMember(enq.id, m.id)} style={{ fontSize: 12, padding: '4px 6px', cursor: 'pointer', borderRadius: 4 }}
                              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-secondary)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                              {m.first_name} {m.last_name} {m.email ? `· ${m.email}` : ''}
                            </div>
                          ))}
                          <button className="btn btn-sm" style={{ marginTop: 4 }} onClick={() => { setLinkingEnquiryId(null); setMemberLinkSearch(''); setMemberLinkResults([]) }}>Cancel</button>
                        </div>
                      ) : (
                        <button className="btn btn-sm" title="Link to member (once they've joined)" onClick={() => setLinkingEnquiryId(enq.id)}>🔗</button>
                      )}
                    </div>
                  )}
                  </div>
                </div>
              )}
                const SECTIONS = [['not_started', 'Enquiries', '#EF9F27'], ['contacted', 'Contacted', '#378ADD'], ['trial_booked', 'Trial booked', '#8B5CF6'], ['attended', 'Attended', '#0EA5A4'], ['joined', 'Joined', '#1D9E75'], ['waiting_list', 'Waiting list', '#EF9F27'], ['not_interested', 'Not interested', '#9CA3AF'], ['sent', 'Sent to other venues', '#6366F1']]
                const known = new Set([...SECTIONS.map(x => x[0]), 'sent_derby_moore', 'sent_moorways'])
                // For the head coach, enquiries sent over to his venue are new enquiries in his pipeline
                const sectionOf = st => String(st || '').startsWith('sent_') ? (isHeadCoach ? 'not_started' : 'sent') : (known.has(st) ? st : 'not_started')
                return SECTIONS.map(([key, label, colour]) => {
                  const items = shown.filter(e => sectionOf(e.status) === key)
                  if (!items.length) return null
                  const open = !!enqSearch.trim() || enquirySectionsOpen[key] === true   // searching: show every match
                  const header = (
                    <button type="button" onClick={() => setEnquirySectionsOpen(o => ({ ...o, [key]: !open }))} aria-expanded={open}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '8px 2px', marginTop: 8, border: 'none', borderBottom: `2px solid ${colour}`, background: 'none', color: 'var(--text)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-sans)', textAlign: 'left' }}>
                      <span style={{ color: colour }}>{open ? '▾' : '▸'}</span> {label} <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}>{items.length}</span>
                      {open && enqSel.length > 0 && (
                        <span role="button" tabIndex={0} onClick={e => { e.stopPropagation(); setEnqSel(p => [...new Set([...p, ...items.map(x => x.id)])]) }}
                          style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 600, color: '#378ADD' }}>Select all {items.length}</span>
                      )}
                    </button>
                  )
                  if (!open) return <Fragment key={key}>{header}</Fragment>
                  if (key === 'sent') return (
                    <Fragment key={key}>
                      {header}
                      {[['sent_derby_moore', 'Derby Moore'], ['sent_moorways', 'Moorways']].map(([st, venue]) => {
                        const v = items.filter(e => e.status === st)
                        if (!v.length) return null
                        return <Fragment key={st}><div style={{ fontSize: 12, fontWeight: 600, color: '#6366F1', margin: '6px 0 2px 4px' }}>➡️ {venue} · {v.length}</div>{v.map(renderCard)}</Fragment>
                      })}
                    </Fragment>
                  )
                  if (key !== 'trial_booked') return <Fragment key={key}>{header}{items.map(renderCard)}</Fragment>
                  // Trial booked: sub-grouped by how many times we've contacted them
                  const buckets = [[0, 'Not contacted yet'], [1, 'Contacted once'], [2, 'Contacted twice'], [3, 'Contacted 3+ times']]
                  return (
                    <Fragment key={key}>
                      {header}
                      {buckets.map(([n, l]) => {
                        const b = items.filter(e => Math.min(3, e.contact_count || 0) === n)
                        if (!b.length) return null
                        return (
                          <Fragment key={n}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: '#8B5CF6', margin: '6px 0 2px 4px' }}>📞 {l} · {b.length}</div>
                            {b.map(renderCard)}
                          </Fragment>
                        )
                      })}
                    </Fragment>
                  )
                })
              })()}
              {enquiries.filter(e => (enquiryStatusFilter === 'all' || e.status === enquiryStatusFilter) && (enquiryMethodFilter === 'all' || e.contact_method === enquiryMethodFilter)).length === 0 && (
                <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No enquiries logged yet.</p>
              )}
            </div>
          )}

          {contactPopupFor && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
              onClick={() => setContactPopupFor(null)}>
              <div className="card" style={{ width: '100%', maxWidth: 400 }} onClick={e => e.stopPropagation()}>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Contact {contactPopupFor.name}</h3>
                {(() => {
                  // 📌 template locked in (hold one in 📝 Templates): written for THIS person, copied ready to paste
                  let tid = null; try { tid = localStorage.getItem(ACTIVE_TPL_KEY) } catch { /* */ }
                  const tpl = tid ? enquiryTemplates.find(t => String(t.id) === String(tid)) : null
                  const msg = tpl ? personaliseEnquiry(String(tpl.body || ''), contactPopupFor, enqClasses) : `Hi ${String(contactPopupFor.name || '').split(' ')[0]}, `
                  const copy = () => { try { navigator.clipboard.writeText(msg) } catch { /* */ } }
                  return (
                    <>
                      {tpl && (
                        <div style={{ fontSize: 12, marginBottom: 10, padding: '6px 10px', borderRadius: 8, background: '#25D36614', border: '1px solid #25D36655', display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ flex: 1 }}>📌 <b>{tpl.label}</b> -- written for {String(contactPopupFor.name || '').split(' ')[0]}, copied when you press Text / WhatsApp</span>
                          <button type="button" aria-label="Stop using this template" onClick={() => { try { localStorage.removeItem(ACTIVE_TPL_KEY) } catch { /* */ } ; setContactPopupFor(c => ({ ...c })) }} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}>✕</button>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                        {contactPopupFor.contact_phone && <a className="btn btn-sm" href={`tel:${contactPopupFor.contact_phone}`} onClick={() => { contactEnquiry(contactPopupFor, 'call'); setTimeout(() => setContactPopupFor(null), 300) }}>📞 Call</a>}
                        {contactPopupFor.contact_phone && /^(?:\+447|07)/.test(contactPopupFor.contact_phone) && (
                          <a className="btn btn-sm" onClick={() => { copy(); contactEnquiry(contactPopupFor, 'text', tpl?.label ? `Text: ${tpl.label}` : null); setTimeout(() => setContactPopupFor(null), 300) }} href={`sms:${contactPopupFor.contact_phone}${tpl ? `?&body=${encodeURIComponent(msg)}` : ''}`}>💬 Text</a>
                        )}
                        {contactPopupFor.contact_phone && (
                          <a className="btn btn-sm" onClick={() => { copy(); contactEnquiry(contactPopupFor, 'whatsapp', tpl?.label ? `WhatsApp: ${tpl.label}` : null); setTimeout(() => setContactPopupFor(null), 300) }} style={{ borderColor: '#25D36688', color: '#25D366' }} target="_blank" rel="noreferrer"
                            href={whatsappHref(contactPopupFor.contact_phone, msg)}>🟢 WhatsApp</a>
                        )}
                        {tpl && <button type="button" className="btn btn-sm" onClick={copy}>📋 Copy message</button>}
                  {contactPopupFor.contact_email && (
                    <button className="btn btn-sm" onClick={() => {
                      setEmailingEnquiry(contactPopupFor)
                      setEnquiryEmailDraft({ subject: tpl?.subject || 'Following up from KR Centre', body: tpl ? msg : `Hi ${contactPopupFor.name.split(' ')[0]},\n\n` })
                      setContactPopupFor(null)
                    }}>✉️ Email</button>
                  )}
                      </div>
                    </>
                  )
                })()}
                <p style={{ fontSize: 13, marginBottom: 10 }}>Have you contacted them? (in case this happened outside the app, e.g. a personal phone call)</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => { contactEnquiry(contactPopupFor, 'outside'); setContactPopupFor(null) }}>
                    Yes
                  </button>
                  <button className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setContactPopupFor(null)}>
                    No
                  </button>
                </div>
              </div>
            </div>
          )}

          {emailingEnquiry && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
              onClick={() => { setEmailingEnquiry(null); setEnquiryEmailDraft(null) }}>
              <div className="card" style={{ width: '100%', maxWidth: 480 }} onClick={e => e.stopPropagation()}>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Email {emailingEnquiry.name}</h3>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>To: {emailingEnquiry.contact_email}</p>
                <input type="text" value={enquiryEmailDraft.subject} onChange={e => setEnquiryEmailDraft(d => ({ ...d, subject: e.target.value }))}
                  placeholder="Subject" style={{ width: '100%', fontSize: 13, marginBottom: 8 }} />
                <textarea value={enquiryEmailDraft.body} onChange={e => setEnquiryEmailDraft(d => ({ ...d, body: e.target.value }))}
                  rows={8} style={{ width: '100%', fontSize: 14, padding: '10px 12px', marginBottom: 10, resize: 'vertical' }} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary" disabled={sendingEnquiryEmail || !enquiryEmailDraft.body.trim()} onClick={sendEnquiryEmail}>
                    {sendingEnquiryEmail ? 'Sending…' : '✉️ Send'}
                  </button>
                  <button className="btn" onClick={() => { setEmailingEnquiry(null); setEnquiryEmailDraft(null) }}>Cancel</button>
                </div>
                <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 8 }}>Sending this will automatically move their status to "Contacted".</p>
              </div>
            </div>
          )}

          {viewingEnquiry && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
              onClick={() => setViewingEnquiry(null)}>
              <div className="card" style={{ width: '100%', maxWidth: 480, maxHeight: 'calc(var(--kc-vh, 1vh) * 85)', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                  <h3 style={{ fontSize: 17, fontWeight: 600 }}>{viewingEnquiry.name}</h3>
                  <button onClick={() => setViewingEnquiry(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--text-secondary)' }}>✕</button>
                </div>
                {viewingEnquiry.contact_phone && <p style={{ marginBottom: 6 }}><PhoneText phone={viewingEnquiry.contact_phone} /></p>}
                {viewingEnquiry.contact_email && <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>✉️ {viewingEnquiry.contact_email}</p>}
                <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 14 }}>
                  {new Date(viewingEnquiry.enquiry_date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  {' · '}{{ call: 'Phone call', text: 'Text message', email: 'Email', in_person: 'In person', other: 'Other', facebook_ad: 'Facebook/Instagram ad' }[viewingEnquiry.contact_method]}
                </p>
                {viewingEnquiry.notes && (
                  <div style={{ fontSize: 14, color: 'var(--text)', padding: '12px 14px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', whiteSpace: 'pre-line', marginBottom: 14 }}>
                    {viewingEnquiry.notes}
                  </div>
                )}
                {viewingEnquiry.members && (
                  <p style={{ fontSize: 13, color: '#1D9E75', fontWeight: 500, marginBottom: 14 }}>
                    ✓ Joined — linked to {viewingEnquiry.members.first_name} {viewingEnquiry.members.last_name}
                  </p>
                )}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {viewingEnquiry.contact_phone && <a className="btn btn-sm" href={`tel:${viewingEnquiry.contact_phone}`}>📞 Call</a>}
                  {viewingEnquiry.contact_phone && <a className="btn btn-sm" href={`https://wa.me/${viewingEnquiry.contact_phone.replace(/[^0-9]/g, '').replace(/^0/, '44')}`} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
                  {viewingEnquiry.contact_phone && <a className="btn btn-sm" href={`sms:${viewingEnquiry.contact_phone}`}>💬 Text</a>}
                  {viewingEnquiry.contact_email && (
                    <button className="btn btn-sm" onClick={() => { setViewingEnquiry(null); setEmailingEnquiry(viewingEnquiry); setEnquiryEmailDraft({ subject: 'Following up from KR Centre', body: `Hi ${viewingEnquiry.name.split(' ')[0]},\n\n` }) }}>
                      ✉️ Email
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <button className="btn btn-sm" title="For an enquiry that came through by mistake -- moves the underlying email to Notes and removes this entry" onClick={() => moveEnquiryToNotes(viewingEnquiry)}>📝 Move to Notes</button>
                  <button className="btn btn-sm" style={{ color: '#E24B4A' }} onClick={() => { setViewingEnquiry(null); deleteEnquiry(viewingEnquiry.id) }}>🗑️ Delete</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'trackers' && (
        <div>
          {/* 📊 Reports: this month's marketing (admins) on top, then club health (the trackers) */}
          {isAdmin && <div style={{ marginBottom: 20 }}><MarketingReport /></div>}
          {isAdmin && <div style={{ fontSize: 18, fontWeight: 800, fontStyle: 'italic', margin: '4px 0 12px' }}>🏋️ Club health</div>}
          {trackersStats && (
            <div className="template-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: 16 }}>
              {[
                { cardKey: 'totalStudents', defaultLabel: 'Total students', value: trackersStats.totalStudents, breakdown: trackersStats.totalStudentsBreakdown, colour: '#378ADD', icon: '🎽', caption: trackersStats.pendingStudents ? `+ ${trackersStats.pendingStudents} pending` : 'Active students' },
                { cardKey: 'newMembers', defaultLabel: 'Joined this month', value: trackersStats.newJoinedThisMonth ?? trackersStats.newMembersThisMonth, breakdown: trackersStats.newJoinedBreakdown || trackersStats.newMembersThisMonthBreakdown, colour: '#E24B4A', icon: '🆕',
                  caption: [`${trackersStats.newMembersThisMonth} approved`, trackersStats.newPendingThisMonth ? `${trackersStats.newPendingThisMonth} waiting -- tap to approve` : null, trackersStats.returnedThisMonth ? `↻ ${trackersStats.returnedThisMonth} returned` : null].filter(Boolean).join(' · ') },
                { cardKey: 'trainedThisMonth', defaultLabel: 'Sessions this month', value: trackersStats.trainedThisMonth, breakdown: trackersStats.trainedThisMonthBreakdown, colour: '#1D9E75', icon: '💪',
                  caption: `${trackersStats.studentsTrainedThisMonth ?? '—'} different students · by class`, captionBreakdown: trackersStats.studentsTrainedBreakdown },
                { cardKey: 'avgSessions', defaultLabel: 'Avg sessions/student', value: trackersStats.avgSessions, breakdown: trackersStats.avgSessionsBreakdown, colour: '#EF9F27', icon: '📈', caption: 'this month · students who trained' },
                {
                  cardKey: 'avgLength', defaultLabel: 'Avg length of training', colour: '#8B5CF6', icon: '⏱️',
                  value: trackersStats.avgMonthsTrained !== null ? `${trackersStats.avgMonthsTrained}mo` : '—',
                  breakdown: trackersStats.avgMonthsTrainedBreakdown,
                  breakdownFormat: v => v !== null && v !== undefined ? `${v}mo` : '—',
                  caption: `Joined → stopped, based on ${trackersStats.completedDurationsCount} member${trackersStats.completedDurationsCount === 1 ? '' : 's'}`,
                  warning: trackersStats.missingStopDates > 0 ? `⚠️ ${trackersStats.missingStopDates} missing a stop date` : null,
                },
              ].map(s => {
                const step = TRACKERS_BREAKDOWN_STEPS[trackersBreakdownIndex % TRACKERS_BREAKDOWN_STEPS.length]
                const showingBreakdown = step.key !== 'all' && s.breakdown
                const rawValue = showingBreakdown ? s.breakdown[step.key] : undefined
                const displayValue = showingBreakdown ? (s.breakdownFormat ? s.breakdownFormat(rawValue) : (rawValue ?? '—')) : s.value
                const displayLabel = showingBreakdown ? step.label : s.defaultLabel
                return (
                  <div key={s.cardKey} className="card" style={{ textAlign: 'center', userSelect: 'none', WebkitTouchCallout: 'none', cursor: (s.cardKey === 'totalStudents' || s.cardKey === 'newMembers') ? 'pointer' : undefined }}
                    title={s.warning || ((s.cardKey === 'totalStudents' || s.cardKey === 'newMembers') ? 'Tap to open these students · hold to switch group' : undefined)}
                    onPointerDown={handleTrackersCardHoldDown} onPointerUp={handleTrackersCardHoldUp} onPointerLeave={handleTrackersCardHoldUp}
                    onClick={() => {
                      // a hold switches the group -- only a plain tap opens the list
                      if (trackersHoldFiredRef.current) { trackersHoldFiredRef.current = false; return }
                      if (s.cardKey !== 'totalStudents' && s.cardKey !== 'newMembers') return
                      const g = TRACKERS_BREAKDOWN_STEPS[trackersBreakdownIndex % TRACKERS_BREAKDOWN_STEPS.length].key
                      const TO = { all: ['All', ''], pka: ['PKA', ''], krCentrePka: ['PKA', 'venue_krcentre'], derbyMoore: ['All', 'venue_derbymoore'],
                                   moorways: ['All', 'venue_moorways'], noClass: ['PKA', 'venue_none'], kr: ['All', 'kr'], krba: ['KRBA', ''] }
                      const [t, grp] = TO[g] || ['All', '']
                      const q = new URLSearchParams({ tab: t })
                      if (grp) q.set('group', grp)
                      if (s.cardKey === 'newMembers') { q.set('joined', 'month'); if (trackersStats.newPendingThisMonth) q.set('status', 'pending') }
                      navigate(`/students?${q}`)
                    }}>
                    <div style={{ fontSize: 28, marginBottom: 4 }}>{s.icon}</div>
                    <div style={{ fontSize: 26, fontWeight: 700, color: s.colour }}>{displayValue}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{displayLabel}</div>
                    {s.caption && !showingBreakdown && <div style={{ fontSize: 9, color: 'var(--text-tertiary)', marginTop: 4 }}>{s.caption}</div>}
                    {s.warning && !showingBreakdown && <div style={{ fontSize: 9, color: '#EF9F27', marginTop: 2 }}>{s.warning}</div>}
                  </div>
                )
              })}
            </div>
          )}
          <CombinedDailyChart
            enquiries={enquiries}
            joinsStopsMembers={joinsStopsMembers}
            attendanceRows={attendanceRowsForChart}
            classesById={chartClassesById}
            studentsForBreakdown={studentsForBreakdown}
            selectedGroupKey={TRACKERS_BREAKDOWN_STEPS[trackersBreakdownIndex % TRACKERS_BREAKDOWN_STEPS.length].key}
            selectedGroupLabel={TRACKERS_BREAKDOWN_STEPS[trackersBreakdownIndex % TRACKERS_BREAKDOWN_STEPS.length].label}
          />
          {!isAdmin && <div className="card" style={{ padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 600, flex: 1 }}>Where members actually said they found us <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}>(from joining forms)</span></span>
              {[['3m', 'Last 3 months'], ['12m', 'Last 12 months'], ['all', 'All time']].map(([k, l]) => (
                <button key={k} type="button" className={`btn btn-sm${leadRange === k ? ' btn-primary' : ''}`} onClick={() => { setLeadRange(k); loadLeadSources(k) }}>{l}</button>
              ))}
            </div>
            {!leadSourcesLoaded ? (
              <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Loading…</p>
            ) : (
              <LeadSourcesChart sources={leadSources} />
            )}
          </div>}
          <Trackers onStatsReady={setTrackersStats} />
        </div>
      )}

      {tab === 'standing_orders' && (
        <div>
          {/* two pills: which venue's statements, and which students -- press one to open its choices, pick one and it closes */}
          {(() => {
            const VENUES = [['kr-centre', 'KR Centre'], ['derby-moore', 'Derby Moore'], ['moorways', 'Moorways']]
            const GROUPS = [['all', 'All'], ['krcentre_pka', 'KR Centre'], ['derbymoore', 'Derby Moore'], ['moorways', 'Moorways'], ['krba', 'KRBA']]   // short, so both pills fit on one line
            const pill = on => ({ padding: '6px 14px', borderRadius: 20, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-sans)', minHeight: 36,
              border: `1px solid ${on ? '#378ADD' : 'var(--border)'}`, background: on ? '#378ADD18' : 'transparent', color: on ? '#378ADD' : 'var(--text)', fontWeight: 600 })
            return (
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'nowrap', alignItems: 'center' }}>
                  {!isHeadCoach && <button type="button" style={{ ...pill(soPillOpen === 'venue'), whiteSpace: 'nowrap' }} title="Which venue's bank statements" onClick={() => setSoPillOpen(o => o === 'venue' ? null : 'venue')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><KcIcon name="building" size={16} /> {(VENUES.find(v => v[0] === soVenue) || VENUES[0])[1]} {soPillOpen === 'venue' ? '▲' : '▼'}</span></button>}
                  {/* press to step to the next group: All → KR Centre PKA → Derby Moore → Moorways → KRBA → All */}
                  <button type="button" style={{ ...pill(venueFilter !== 'all'), whiteSpace: 'nowrap' }} title="Students shown -- press for the next group"
                    onClick={() => { const i = GROUPS.findIndex(g => g[0] === venueFilter); setVenueFilter(GROUPS[(i + 1) % GROUPS.length][0]); setSoPillOpen(null) }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><KcIcon name="users" size={16} /> {(GROUPS.find(g => g[0] === venueFilter) || GROUPS[0])[1]} ↻</span></button>
                </div>
                {soPillOpen === 'venue' && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    {VENUES.map(([k, l]) => <button key={k} type="button" style={pill(soVenue === k)} onClick={() => { setSoVenue(k); setSoPillOpen(null) }}>{l}</button>)}
                    <span style={{ fontSize: 11, color: 'var(--text-tertiary)', alignSelf: 'center' }}>Each venue has its own separate list.</span>
                  </div>
                )}
                {soPillOpen === 'group' && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    {GROUPS.map(([k, l]) => <button key={k} type="button" style={pill(venueFilter === k)} onClick={() => { setVenueFilter(k); setSoPillOpen(null) }}>{l}</button>)}
                  </div>
                )}
              </div>
            )
          })()}

          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: showUploadHelp ? 6 : 12, position: 'relative' }}>
              <button className="btn btn-sm" title="What does this do?" onClick={() => setShowUploadHelp(v => !v)}
                style={{ width: 28, height: 28, minHeight: 28, padding: 0, borderRadius: '50%', fontSize: 11, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                ?
              </button>
              {/* payment message templates: same row as ? and Export */}
              <button type="button" className="btn btn-sm" onClick={() => setSoTplOpen(v => !(v ?? !enqPhoneW))} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <KcIcon name="chat" size={16} /> Templates {(soTplOpen ?? !enqPhoneW) ? '▲' : '▼'}</button>
              <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => exportToExcel(students.map(s => ({
                Name: `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim(),
                Discipline: s.discipline || '',
                Paid: matchedStudentIds.has(s.id) ? 'Yes' : 'No',
                'Amount matched': (paymentsByStudentId[s.id] || []).reduce((sum, p) => sum + (Number(p.payment.amount) || 0), 0) || '',
              })), 'standing_orders')}>⬇️ Export</button>
            </div>
            {showUploadHelp && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                Upload an Excel export of standing order/payment names. It's cross-checked against active students —
                a match means paid. Names that don't match a student (e.g. a parent's name, or a typo in the bank
                export) show up below so you can link them manually once; that link is remembered for every future
                upload. One payment can also be linked to more than one student — use "+ Link another student" on
                a paid student's card for payments that cover several siblings.
                <br /><br />
                <b>Template placeholders:</b> use <code>{'{name}'}</code> for the student's first name and <code>{'{parent_name}'}</code> for the parent/guardian's name — both are filled in automatically when you share it.
              </p>
            )}

            {/* payment message templates: folded on a phone (open on the PC) */}
            <div className={`template-grid${(soTplOpen ?? !enqPhoneW) ? '' : ' so-tpl-folded'}`} style={{ display: (soTplOpen ?? !enqPhoneW) ? 'grid' : 'none', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 12 }}>
              {templates.map((t, i) => (
                editingTemplateIdx === i ? (
                  <div key={i} className="card" style={{ padding: 8, background: 'var(--bg-secondary)' }}>
                    <input value={templateDraft.label} onChange={e => setTemplateDraft(d => ({ ...d, label: e.target.value }))}
                      placeholder="Label" style={{ width: '100%', fontSize: 11, fontWeight: 600, marginBottom: 6, padding: '3px 6px' }} />
                    <textarea value={templateDraft.body} onChange={e => setTemplateDraft(d => ({ ...d, body: e.target.value }))}
                      placeholder="Message text — use {name} for first name, {parent_name} for the parent/guardian's name" rows={7}
                      style={{ width: '100%', fontSize: 15, padding: '10px 12px', marginBottom: 6, resize: 'vertical' }} />
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px', flex: 1 }} disabled={savingTemplate}
                        onClick={() => saveTemplate(i)}>{savingTemplate ? 'Saving…' : 'Save'}</button>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setEditingTemplateIdx(null)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div key={i}
                    onClick={() => setSelectedTemplateIdx(selectedTemplateIdx === i ? null : i)}
                    style={{
                      padding: 8, borderRadius: 'var(--radius)', cursor: 'pointer', position: 'relative',
                      background: selectedTemplateIdx === i ? '#378ADD20' : 'var(--bg-secondary)',
                      border: selectedTemplateIdx === i ? '2px solid #378ADD' : '1px solid var(--border)',
                      minHeight: 92, display: 'flex', flexDirection: 'column',
                    }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 600 }}>{t.label || `Template ${i + 1}`}</span>
                      <button className="btn btn-sm" style={{ fontSize: 9, padding: '1px 6px' }}
                        onClick={e => { e.stopPropagation(); setEditingTemplateIdx(i); setTemplateDraft(t) }}>Edit</button>
                    </div>
                    <p style={{ fontSize: 10, color: 'var(--text-tertiary)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical' }}>
                      {t.body || 'No message set yet — click Edit'}
                    </p>
                  </div>
                )
              ))}
            </div>

            {selectedTemplateIdx != null && (
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 10, marginBottom: 12 }}>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Send "{templates[selectedTemplateIdx].label}" to:</p>
                <input value={templateRecipientSearch} onChange={e => { setTemplateRecipientSearch(e.target.value); setTemplateRecipientId(null) }}
                  placeholder="Search students…" style={{ width: '100%', fontSize: 12, marginBottom: 6 }} />
                {templateRecipientSearch && !templateRecipientId && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 160, overflowY: 'auto', marginBottom: 6 }}>
                    {students.filter(s => studentFullName(s).toLowerCase().includes(templateRecipientSearch.toLowerCase())).slice(0, 8).map(s => (
                      <div key={s.id} onClick={() => { setTemplateRecipientId(s.id); setTemplateRecipientSearch(studentFullName(s)) }}
                        style={{ fontSize: 12, padding: '4px 8px', borderRadius: 'var(--radius)', cursor: 'pointer', background: 'var(--bg)' }}>
                        {studentFullName(s)}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm btn-primary" disabled={!templateRecipientId}
                    onClick={() => {
                      const recipient = students.find(s => s.id === templateRecipientId)
                      const text = (templates[selectedTemplateIdx].body || '')
                        .replace(/\{name\}/gi, recipient?.members?.first_name || '')
                        .replace(/\{parent_name\}/gi, recipient?.guardian_name || '')
                      shareText(text)
                    }}>
                    📤 Share to {templateRecipientId ? studentFullName(students.find(s => s.id === templateRecipientId)) : 'selected student'}
                  </button>
                  {(() => {
                    const recipient = students.find(s => s.id === templateRecipientId)
                    const email = recipient?.members?.email && !recipient.members.email.includes('@kr-centre.placeholder') ? recipient.members.email : null
                    if (!templateRecipientId || !email) return null
                    return (
                      <button className="btn btn-sm" title={`Send a real email to ${email}`}
                        onClick={() => {
                          const text = (templates[selectedTemplateIdx].body || '')
                            .replace(/\{name\}/gi, recipient?.members?.first_name || '')
                            .replace(/\{parent_name\}/gi, recipient?.guardian_name || '')
                          sendRealEmail(email, templates[selectedTemplateIdx].label || 'Message from KR Centre', text)
                        }}>✉️ Email</button>
                    )
                  })()}
                </div>
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 12, border: '1px dashed #378ADD', background: '#378ADD12', color: '#378ADD', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>
              <KcIcon name="upload" size={20} /> Upload bank statement (.xlsx)
              <input type="file" accept=".xlsx,.xls" onChange={handleFile} style={{ display: 'none' }} />
            </label>
            {/* at-a-glance counters once a statement is loaded -- tap to jump to that list */}
            {payments.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginTop: 10, textAlign: 'center' }}>
                {[['Paid', matchedStudentIds.size, '#1D9E75', null], ['Not paid', unpaidStudents.length, '#E24B4A', 'so-unpaid'], ['To link', unmatchedPayments.length, '#EF9F27', 'so-unmatched']].map(([l, n, c, id]) => (
                  <button key={l} type="button" onClick={() => id && document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    style={{ background: c + '18', border: `1px solid ${c}55`, borderRadius: 10, padding: '8px 0', cursor: id ? 'pointer' : 'default', fontFamily: 'var(--font-sans)' }}>
                    <div style={{ fontSize: 22, fontWeight: 800, color: c, lineHeight: 1.1 }}>{n}</div><div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{l}</div>
                  </button>
                ))}
              </div>
            )}
            {pastUploads.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-sm" onClick={() => setPastListsOpen(v => !v)} style={{ marginBottom: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><KcIcon name="folder" size={16} /> Past lists ({pastUploads.length}) {pastListsOpen ? '▲' : '▼'}</span></button>
                {pastListsOpen && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 6 }}>
                  {pastUploads.map(u => (
                    <button key={u.id} className="btn btn-sm" onClick={() => openPastUpload(u.id)}
                      title={u.filename || undefined}
                      style={{ justifyContent: 'center', width: '100%', ...(activeUploadId === u.id ? { background: 'var(--text)', color: 'var(--bg)' } : {}) }}>
                      {new Date(u.uploaded_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      {' '}{new Date(u.uploaded_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                      {u.statement_month && <span style={{ display: 'block', fontSize: 10, opacity: 0.8 }}>for {new Date(u.statement_month + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</span>}
                    </button>
                  ))}
                </div>}
                {/* the open statement: which month is it for? (Money in counts it there) */}
                {activeUploadId && (() => {
                  const u = pastUploads.find(x => x.id === activeUploadId)
                  if (!u) return null
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 12, flexWrap: 'wrap' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>This statement is for</span>
                      {(() => {
                        const save = async v => {
                          setPastUploads(list => list.map(x => x.id === u.id ? { ...x, statement_month: v } : x))
                          const { error } = await supabase.from('standing_order_uploads').update({ statement_month: v }).eq('id', u.id)
                          if (error) alert('Could not save: ' + error.message + (/statement_month/.test(error.message) ? ' (run supabase_statement_month.sql)' : ''))
                        }
                        const upMonth = new Date(u.uploaded_at).toISOString().slice(0, 7)
                        return <>
                          <input type="month" value={u.statement_month || upMonth} onChange={e => save(e.target.value || null)} />
                          {u.statement_month
                            ? <span style={{ color: '#1D9E75', fontWeight: 700 }}>✓ saved</span>
                            : <>
                                <span style={{ color: '#EF9F27' }}>not saved -- using the upload month</span>
                                <button type="button" className="btn btn-sm" onClick={() => save(upMonth)}>✓ Use {new Date(upMonth + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'long' })}</button>
                              </>}
                        </>
                      })()}
                    </div>
                  )
                })()}
              </div>
            )}
            {payments.length > 0 && (
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                {payments.length} payments loaded · {matchedStudentIds.size} matched · {unmatchedPayments.length} unmatched · {adhocPayments.length} ad-hoc (excluded)
                <button className="btn btn-sm" onClick={clearPayments}>✕ Clear</button>
              </p>
            )}
          </div>

          <div className="card" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              <KcIcon name="note" size={16} /> Ad-hoc payment keywords
              <button className="btn btn-sm" title="What does this do?" onClick={() => setShowAdhocHelp(v => !v)}
                style={{ width: 28, height: 28, minHeight: 28, padding: 0, borderRadius: '50%', fontSize: 12, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>?</button>
            </div>
            {showAdhocHelp && <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>
              Any payment whose description contains one of these words is treated as a one-off (Level Up sessions, equipment, etc.) — shown separately below, never matched to a student or counted as their standing order.
            </p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
              {adhocKeywords.map((kw, i) => (
                <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '3px 8px', borderRadius: 12, background: 'var(--bg-secondary)' }}>
                  {kw}
                  <button onClick={() => saveAdhocKeywords(adhocKeywords.filter((_, j) => j !== i))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', fontSize: 12, padding: 0 }}>✕</button>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input type="text" value={adhocKeywordDraft} onChange={e => setAdhocKeywordDraft(e.target.value)}
                placeholder="e.g. equipment" style={{ fontSize: 12, flex: 1 }}
                onKeyDown={e => { if (e.key === 'Enter' && adhocKeywordDraft.trim()) { saveAdhocKeywords([...adhocKeywords, adhocKeywordDraft.trim()]); setAdhocKeywordDraft('') } }} />
              <button className="btn btn-sm" onClick={() => { if (adhocKeywordDraft.trim()) { saveAdhocKeywords([...adhocKeywords, adhocKeywordDraft.trim()]); setAdhocKeywordDraft('') } }}>+ Add</button>
            </div>
          </div>

          {adhocPayments.length > 0 && (
            <div className="card" style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Ad-hoc payments in this upload ({adhocPayments.length})</div>
              <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>For reference only — not counted anywhere above.</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {adhocPayments.map(({ payment: p, idx }) => (
                  <div key={idx} style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between', padding: '4px 8px', background: 'var(--bg-secondary)', borderRadius: 6 }}>
                    <span>{p.name}</span>
                    {p.amount != null && <span style={{ color: 'var(--text-tertiary)' }}>{p.amount}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {loading ? <p>Loading…</p> : payments.length > 0 && (
            <>
            {lastAction && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-tertiary)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius)', padding: '8px 14px', marginBottom: 14, fontSize: 13 }}>
                <span>{lastAction.label}</span>
                <button className="btn btn-sm" onClick={() => { lastAction.undo(); setLastAction(null) }}>Undo</button>
              </div>
            )}
            <div className="so-columns">
              <div className="card" id="so-unmatched">
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}><KcIcon name="card" size={18} color="#EF9F27" /> Unmatched payments ({unmatchedPayments.length})</h3>
                <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 10 }}>
                  Drag onto a student, or click one here then click a student, to link them
                </p>
                <input value={unmatchedSearch} onChange={e => setUnmatchedSearch(e.target.value)} placeholder="Search…"
                  style={{ width: '100%', fontSize: 12, marginBottom: 10 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {unmatchedPayments.filter(({ payment: p }) => !unmatchedSearch || p.name.toLowerCase().includes(unmatchedSearch.toLowerCase())).length === 0 ? (
                    <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{unmatchedSearch ? 'No matches' : 'Everything matched 🎉'}</p>
                  ) : unmatchedPayments.filter(({ payment: p }) => !unmatchedSearch || p.name.toLowerCase().includes(unmatchedSearch.toLowerCase())).map(({ payment: p, idx }) => (
                    <div key={idx} draggable
                      onDragStart={() => setDraggedPayment(p)} onDragEnd={() => setDraggedPayment(null)}
                      onClick={() => setSelectedPaymentIdx(selectedPaymentIdx === idx ? null : idx)}
                      style={{
                        padding: '8px 10px', borderRadius: 'var(--radius)', cursor: 'pointer',
                        background: selectedPaymentIdx === idx ? '#378ADD20' : 'var(--bg-secondary)',
                        border: selectedPaymentIdx === idx ? '2px solid #378ADD' : '1px dashed var(--border-strong)',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8,
                      }}>
                      <div>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</span>
                        {p.amount != null && <span style={{ fontSize: 12, color: 'var(--text-tertiary)', marginLeft: 8 }}>{p.amount}</span>}
                        {selectedPaymentIdx === idx && <div style={{ fontSize: 10, color: '#378ADD', marginTop: 2 }}>Selected — click a student on the right →</div>}
                        {/* link straight from here (no dragging needed -- works on a phone) */}
                        <select value="" onClick={e => e.stopPropagation()} onChange={e => { const sid = e.target.value; if (sid) linkPayment(p, sid) }} aria-label={`Link ${p.name} to a student`}
                          style={{ marginTop: 6, fontSize: 12, maxWidth: 220, display: 'block' }}>
                          <option value="">Link to…</option>
                          {unpaidStudents.map(st => <option key={st.id} value={st.id}>{studentFullName(st)}</option>)}
                        </select>
                      </div>
                      <button
                        title="Not a student payment / not needed here" aria-label="Remove -- not a student payment"
                        onClick={e => { e.stopPropagation(); removePayment(idx) }}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: 6, flexShrink: 0 }}><KcIcon name="cross" size={16} /></button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card" id="so-unpaid">
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}><KcIcon name="alert" size={18} color="#E24B4A" /> Students not paid ({unpaidStudents.length})</h3>
                <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 10 }}>
                  {selectedPaymentIdx != null ? 'Click a student to link the selected payment' : 'Drop an unmatched payment here to link'}
                </p>
                <input value={unpaidSearch} onChange={e => setUnpaidSearch(e.target.value)} placeholder="Search…"
                  style={{ width: '100%', fontSize: 12, marginBottom: 10 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {unpaidStudents.filter(s => !unpaidSearch || studentFullName(s).toLowerCase().includes(unpaidSearch.toLowerCase())).length === 0 ? (
                    <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{unpaidSearch ? 'No matches' : "Everyone's paid 🎉"}</p>
                  ) : unpaidStudents.filter(s => !unpaidSearch || studentFullName(s).toLowerCase().includes(unpaidSearch.toLowerCase())).map(s => {
                    const email = s.members?.email && !s.members.email.includes('@kr-centre.placeholder') ? s.members.email : null
                    const phone = s.members?.phone
                    const msgText = `Hi ${s.members?.first_name}, just checking in about your membership payment — let us know if there's anything we can help with. Thanks, KR Centre`
                    const msgBody = encodeURIComponent(msgText)
                    const hasNotes = (athleteNotesByStudent[s.id] || []).length > 0
                    // Notes are kept, but only this month's notes highlight the row (last month's no longer do)
                    const ym = new Date().toISOString().slice(0, 7)
                    const hasNotesThisMonth = (athleteNotesByStudent[s.id] || []).some(n => String(n.created_at || '').slice(0, 7) === ym)
                    return (
                    <div key={s.id}
                      onDragOver={e => { e.preventDefault(); setDragOverStudentId(s.id) }}
                      onDragLeave={() => setDragOverStudentId(null)}
                      onDrop={e => { e.preventDefault(); if (draggedPayment) linkPayment(draggedPayment, s.id); setDragOverStudentId(null) }}
                      onClick={() => { if (selectedPaymentIdx != null) linkPayment(payments[selectedPaymentIdx], s.id) }}
                      style={{
                        // name + ref on their own line, buttons wrap underneath (they overlapped on narrow columns)
                        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6,
                        padding: '8px 10px', borderRadius: 'var(--radius)', cursor: selectedPaymentIdx != null ? 'pointer' : 'default',
                        background: dragOverStudentId === s.id ? '#1D9E7520' : hasNotesThisMonth ? '#EF9F2720' : 'var(--bg-secondary)',
                        border: dragOverStudentId === s.id ? '2px solid #1D9E75' : hasNotesThisMonth ? '1px solid #EF9F27' : '1px solid transparent',
                      }}>
                      <span style={{ minWidth: 0, flex: '1 1 160px', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, rowGap: 2 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{studentFullName(s)}</span>
                        {s.members?.status === 'pending' && <span style={{ fontSize: 10, fontWeight: 700, color: '#B45309', background: '#EF9F2722', borderRadius: 8, padding: '1px 6px' }}>pending</span>}
                        <span style={{ fontSize: 11, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>{s.student_ref}</span>
                      </span>
                      {/* the same 6 buttons, lined up, on every student (own icons) */}
                      <span style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 4, flex: '1 1 260px', maxWidth: 360 }}>
                        {(() => {
                          const ib = (on = true, extra = {}) => ({ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, minHeight: 44, padding: '2px 0',
                            fontSize: 9, fontWeight: 600, borderRadius: 8, border: '1px solid var(--border-strong)', background: 'transparent', color: 'var(--text)', cursor: on ? 'pointer' : 'default', opacity: on ? 1 : 0.3, fontFamily: 'var(--font-sans)', ...extra })
                          return <>
                            <button type="button" style={ib(true, { color: '#25D366', borderColor: '#25D36688' })} title="Share a payment reminder (WhatsApp, text, email...)" onClick={e => { e.stopPropagation(); sharePaymentReminder(s.members?.first_name, msgBody) }}><KcIcon name="share" />Remind</button>
                            <button type="button" style={ib(!!email)} disabled={!email} title={email ? `Send a real email to ${email}` : 'No email on file'} onClick={e => { e.stopPropagation(); if (email) sendRealEmail(email, 'Membership payment', msgText) }}><KcIcon name="mail" />Email</button>
                            <button type="button" style={ib(true, hasNotesThisMonth ? { borderColor: '#EF9F27', color: '#EF9F27' } : {})} title={hasNotes ? `${athleteNotesByStudent[s.id].length} note(s) -- view / add` : 'Add a note about this student'}
                              onClick={e => { e.stopPropagation(); setAddingNoteForStudent(s); setQuickNoteDraft('') }}><KcIcon name="note" />{hasNotes ? `Notes ${athleteNotesByStudent[s.id].length}` : 'Note'}</button>
                            <button type="button" style={ib(true, { color: '#8B5CF6', borderColor: '#8B5CF666' })} title="Mark as sponsored -- moves to paid list, won't be chased for payment" onClick={e => { e.stopPropagation(); markSponsored(s.id, true) }}><KcIcon name="ribbon" />Sponsor</button>
                            <button type="button" style={ib(true, { color: '#1D9E75', borderColor: '#1D9E7566' })} title="Paid in cash this month -- moves to 'Paid cash this month'" onClick={e => { e.stopPropagation(); setCash(s.id, true) }}><KcIcon name="cash" />Cash</button>
                            <label style={{ ...ib(), position: 'relative' }} title="Pays another coach directly -- moves to that coach's list" onClick={e => e.stopPropagation()}>
                              <KcIcon name="coach" />Pays…
                              <select value="" aria-label="Pays another coach" onChange={e => { const c = e.target.value; if (c) setPaysCoach(s.id, c) }}
                                style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%' }}>
                                <option value="">Pays another coach…</option>
                                {payCoachOptions.map(c => <option key={c} value={c}>Pays – {c}</option>)}
                              </select>
                            </label>
                          </>
                        })()}
                      </span>
                    </div>
                    )
                  })}
                </div>
              </div>

              <div className="card">
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>✅ Paid students ({paidStudents.length})</h3>
                <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 10 }}>Matched against this upload{paidStudents.some(s => s.sponsored) ? ', plus sponsored students' : ''}</p>
                <input value={paidSearch} onChange={e => setPaidSearch(e.target.value)} placeholder="Search…"
                  style={{ width: '100%', fontSize: 12, marginBottom: 10 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {paidStudents.filter(s => !paidSearch || studentFullName(s).toLowerCase().includes(paidSearch.toLowerCase())).length === 0 ? (
                    <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{paidSearch ? 'No matches' : 'No matches yet'}</p>
                  ) : paidStudents.filter(s => !paidSearch || studentFullName(s).toLowerCase().includes(paidSearch.toLowerCase())).map(s => {
                    const matchedPayments = paymentsByStudentId[s.id] || []
                    // Only manually-created payer_links can be unlinked --
                    // a direct name match has nothing stored to remove,
                    // it would just re-match immediately anyway.
                    const isManualLink = payment => payerLinks.some(l => normalizeName(l.payer_name) === normalizeName(payment.name) && l.student_id === s.id)
                    return (
                      <div key={s.id} style={{ padding: '8px 10px', borderRadius: 'var(--radius)', background: s.sponsored && !matchedStudentIds.has(s.id) ? '#EF9F2712' : '#1D9E7512' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                            {studentFullName(s)}
                            {s.sponsored && (
                              <span style={{ fontSize: 10, fontWeight: 600, color: '#EF9F27', background: '#EF9F2720', borderRadius: 10, padding: '1px 8px' }}>🎗️ Sponsored</span>
                            )}
                          </span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{s.student_ref}</span>
                            {s.sponsored && (
                              <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => markSponsored(s.id, false)}>Unmark</button>
                            )}
                          </span>
                        </div>
                        {matchedPayments.map(({ payment: p, idx }) => (
                          <div key={idx} style={{ marginTop: 4, paddingTop: 4, borderTop: idx === matchedPayments[0].idx ? '1px solid #1D9E7530' : 'none' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                💳 {p.name}{p.amount != null ? ` — ${p.amount}` : ''}
                              </span>
                              {isManualLink(p) ? (
                                <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }}
                                  onClick={() => unlinkPayment(p.name, s.id)}>Unlink</button>
                              ) : (
                                <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }}
                                  title="This was matched automatically. Use this if it's the wrong student — it won't be suggested for this payment again."
                                  onClick={() => rejectAutoMatch(p, s.id)}>Wrong student ✕</button>
                              )}
                            </div>
                            {/* Lets one payment be linked to MORE than one student --
                                e.g. a single standing order covering several siblings.
                                Selecting here re-uses the same click-a-student flow as
                                unmatched payments, just seeded with this payment's index. */}
                            <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px', marginTop: 2 }}
                              onClick={() => setSelectedPaymentIdx(selectedPaymentIdx === idx ? null : idx)}>
                              {selectedPaymentIdx === idx ? 'Selected — click another student →' : '+ Link another student to this payment'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>
                {cashStudents.length > 0 && (
                  <div style={{ marginTop: 14, paddingTop: 10, borderTop: '2px dashed #1D9E7550' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>💵 Paid cash this month ({cashStudents.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {cashStudents.map(s => (
                        <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 'var(--radius)', background: '#1D9E7512' }}>
                          <span style={{ fontSize: 13, fontWeight: 600 }}>{studentFullName(s)} <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 400 }}>{s.student_ref}</span></span>
                          <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setCash(s.id, false)}>Undo</button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {coachLists.map(({ coach, students: list }) => (
                <div key={coach} className="card">
                  <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>↪ Pays – {coach} ({list.length})</h3>
                  <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 10 }}>Pays {coach} directly — kept here each month until you undo it</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {!list.length ? <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Nobody yet</p> : list.map(s => (
                      <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 'var(--radius)', background: 'var(--bg-secondary)' }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{studentFullName(s)} <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 400 }}>{s.student_ref}</span></span>
                        <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setPaysCoach(s.id, null)}>Undo</button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            </>
          )}
          {/* 💷 money in -- bottom of the page */}
          {isAdmin && <MoneyIn adhocKeywords={adhocKeywords} />}
        </div>
      )}

      {tab === 'missed_training' && (
        <div>
          {bulkHoliday && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={() => setBulkHoliday(null)}>
              <div className="card" style={{ width: '100%', maxWidth: 420 }} onClick={e => e.stopPropagation()} role="dialog" aria-label="Holiday for selected students">
                <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>🏖️ Holiday for {selectedMissed.size} student{selectedMissed.size === 1 ? '' : 's'}</h3>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12 }}>These dates won't count against their attendance.</p>
                <div className="field"><label>Reason</label>
                  <input value={bulkHoliday.name} onChange={e => setBulkHoliday(h => ({ ...h, name: e.target.value }))} placeholder="e.g. Registers not taken" /></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div className="field" style={{ flex: 1 }}><label>From</label>
                    <input type="date" value={bulkHoliday.start_date} onChange={e => setBulkHoliday(h => ({ ...h, start_date: e.target.value }))} /></div>
                  <div className="field" style={{ flex: 1 }}><label>To</label>
                    <input type="date" value={bulkHoliday.end_date} onChange={e => setBulkHoliday(h => ({ ...h, end_date: e.target.value }))} /></div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={savingBulkHoliday} onClick={saveBulkHoliday}>{savingBulkHoliday ? 'Saving…' : 'Save holiday'}</button>
                  <button className="btn" onClick={() => setBulkHoliday(null)}>Cancel</button>
                </div>
              </div>
            </div>
          )}
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: showMissedTrainingHelp ? 6 : 10 }}>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>Missed training</h2>
              <button className="btn btn-sm" title="What does this do?" onClick={() => setShowMissedTrainingHelp(v => !v)}
                style={{ width: 20, height: 20, padding: 0, borderRadius: '50%', fontSize: 11, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                ?
              </button>
              <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => exportToExcel(missedShown.map(r => ({
                Name: `${r.student.members?.first_name || ''} ${r.student.members?.last_name || ''}`.trim(),
                Phone: r.student.members?.phone || '',
                Email: r.student.members?.email || '',
                'Last attended': r.lastDate || 'Never',
                'Weeks missed': r.weeksMissed ?? '',
              })), 'missed_training')}>⬇️ Export</button>
            </div>
            {showMissedTrainingHelp && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
                Active students with an assigned class who haven't attended anything in 4+ weeks (28 days) — or have never attended at all.
                <br /><br />
                <b>Template placeholders:</b> use <code>{'{name}'}</code> for the student's first name, <code>{'{weeks}'}</code> for the number of weeks since their last session, and <code>{'{parent_name}'}</code> for the parent/guardian's name — all filled in automatically when you share a template.
              </p>
            )}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, opacity: 0.6, marginBottom: 14 }}>
              <input type="checkbox" checked={autoSendMissedTraining} disabled onChange={() => {}} />
              Auto-send a reminder automatically
              <span style={{ fontStyle: 'italic' }}>— needs an email/SMS service connected first (not set up yet); manual send below works now</span>
            </label>

            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Message templates — press to select, then choose who to send it to</p>
            <div className="template-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 12 }}>
              {mtTemplates.map((t, i) => (
                mtEditingIdx === i ? (
                  <div key={i} className="card" style={{ padding: 8, background: 'var(--bg-secondary)' }}>
                    <input value={mtTemplateDraft.label} onChange={e => setMtTemplateDraft(d => ({ ...d, label: e.target.value }))}
                      placeholder="Label" style={{ width: '100%', fontSize: 11, fontWeight: 600, marginBottom: 6, padding: '3px 6px' }} />
                    <textarea value={mtTemplateDraft.body} onChange={e => setMtTemplateDraft(d => ({ ...d, body: e.target.value }))}
                      placeholder="Message text — use {name} for first name, {weeks} for weeks missed, {parent_name} for the parent/guardian's name" rows={7}
                      style={{ width: '100%', fontSize: 15, padding: '10px 12px', marginBottom: 6, resize: 'vertical' }} />
                    <div style={{ marginBottom: 6 }}>
                      {mtTemplateDraft.image_data_url && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <img src={mtTemplateDraft.image_data_url} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} />
                          <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setMtTemplateDraft(d => ({ ...d, image_data_url: null, image_filename: null }))}>Remove image</button>
                        </div>
                      )}
                      <input type="file" accept="image/*" onChange={e => handleTemplateImageChange(e, setMtTemplateDraft)} style={{ fontSize: 10 }} />
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px', flex: 1 }} disabled={mtSavingTemplate}
                        onClick={() => saveMtTemplate(i)}>{mtSavingTemplate ? 'Saving…' : 'Save'}</button>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setMtEditingIdx(null)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div key={i}
                    onClick={() => setMtSelectedTemplateIdx(mtSelectedTemplateIdx === i ? null : i)}
                    style={{
                      padding: 8, borderRadius: 'var(--radius)', cursor: 'pointer', position: 'relative',
                      background: mtSelectedTemplateIdx === i ? '#378ADD20' : 'var(--bg-secondary)',
                      border: mtSelectedTemplateIdx === i ? '2px solid #378ADD' : '1px solid var(--border)',
                      minHeight: 92, display: 'flex', flexDirection: 'column',
                    }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 600 }}>{t.label || `Template ${i + 1}`}</span>
                      <button className="btn btn-sm" style={{ fontSize: 9, padding: '1px 6px' }}
                        onClick={e => { e.stopPropagation(); setMtEditingIdx(i); setMtTemplateDraft(t) }}>Edit</button>
                    </div>
                    <p style={{ fontSize: 10, color: 'var(--text-tertiary)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical' }}>
                      {t.body || 'No message set yet — click Edit'}
                    </p>
                  </div>
                )
              ))}
            </div>

            {mtSelectedTemplateIdx != null && (
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 10 }}>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Send "{mtTemplates[mtSelectedTemplateIdx].label}" to:</p>
                <input value={mtRecipientSearch} onChange={e => { setMtRecipientSearch(e.target.value); setMtRecipientId(null) }}
                  placeholder="Search students missing training…" style={{ width: '100%', fontSize: 12, marginBottom: 6 }} />
                {mtRecipientSearch && !mtRecipientId && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 160, overflowY: 'auto', marginBottom: 6 }}>
                    {missedTraining.filter(r => studentFullName(r.student).toLowerCase().includes(mtRecipientSearch.toLowerCase())).slice(0, 8).map(r => (
                      <div key={r.student.id} onClick={() => { setMtRecipientId(r.student.id); setMtRecipientSearch(studentFullName(r.student)) }}
                        style={{ fontSize: 12, padding: '4px 8px', borderRadius: 'var(--radius)', cursor: 'pointer', background: 'var(--bg)' }}>
                        {studentFullName(r.student)}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm btn-primary" disabled={!mtRecipientId}
                    onClick={() => {
                      const recipientRow = missedTraining.find(r => r.student.id === mtRecipientId)
                      const text = (mtTemplates[mtSelectedTemplateIdx].body || '')
                        .replace(/\{name\}/gi, recipientRow?.student?.members?.first_name || '')
                        .replace(/\{weeks\}/gi, recipientRow?.weeksMissed ?? '')
                        .replace(/\{parent_name\}/gi, recipientRow?.student?.guardian_name || '')
                      shareText(text)
                    }}>
                    📤 Share to {mtRecipientId ? studentFullName(missedTraining.find(r => r.student.id === mtRecipientId)?.student) : 'selected student'}
                  </button>
                  {(() => {
                    const recipientRow = missedTraining.find(r => r.student.id === mtRecipientId)
                    const email = recipientRow?.student?.members?.email && !recipientRow.student.members.email.includes('@kr-centre.placeholder') ? recipientRow.student.members.email : null
                    if (!mtRecipientId || !email) return null
                    return (
                      <button className="btn btn-sm" title={`Send a real email to ${email}`}
                        onClick={() => {
                          const text = (mtTemplates[mtSelectedTemplateIdx].body || '')
                            .replace(/\{name\}/gi, recipientRow?.student?.members?.first_name || '')
                            .replace(/\{weeks\}/gi, recipientRow?.weeksMissed ?? '')
                            .replace(/\{parent_name\}/gi, recipientRow?.student?.guardian_name || '')
                          sendRealEmail(email, mtTemplates[mtSelectedTemplateIdx].label || 'Message from KR Centre', text, false, mtTemplates[mtSelectedTemplateIdx].image_data_url || null, mtTemplates[mtSelectedTemplateIdx].image_filename || null)
                        }}>✉️ Email</button>
                    )
                  })()}
                </div>
              </div>
            )}
          </div>

          {/* Filters: group and individual class, with counts; remembered for next time */}
          {!missedTrainingLoading && missedTraining.length > 0 && (
            <div className="card" style={{ marginBottom: 12, padding: 12 }}>
              {/* two pills -- press to step to the next group / class (remembered) */}
              {(() => {
                const groups = MT_GROUPS.filter(([k]) => k === 'all' || missedTraining.some(r => mtInGroup(r.student, k) && !r.onHoliday))
                const gi = Math.max(0, groups.findIndex(g => g[0] === mtGroup)), [gk, gl] = groups[gi] || MT_GROUPS[0]
                const gn = missedTraining.filter(r => mtInGroup(r.student, gk) && !r.onHoliday).length
                const classes = [{ id: 'all', label: 'All classes', n: missedInGroup.filter(r => !r.onHoliday).length }, ...mtClassList.map(({ c, n }) => ({ id: c.id, label: `${c.day_of_week?.slice(0, 3)} ${c.start_time?.slice(0, 5)} ${c.name}`, n }))]
                const ci = Math.max(0, classes.findIndex(c => c.id === mtClass)), cur = classes[ci]
                const pill = (on, colour) => ({ padding: '6px 14px', borderRadius: 18, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-sans)', minHeight: 36, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%',
                  border: `1px solid ${on ? colour : 'var(--border-strong)'}`, background: on ? colour + '22' : 'transparent', color: 'var(--text)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 })
                return (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" title="Press for the next group" style={pill(gk !== 'all', '#EF9F27')} onClick={() => { setMtGroup(groups[(gi + 1) % groups.length][0]); setMtClass('all') }}>
                      <KcIcon name="users" size={15} /> {gl} <b>{gn}</b> ↻</button>
                    {classes.length > 1 && <button type="button" title="Press for the next class" style={pill(cur.id !== 'all', '#378ADD')} onClick={() => setMtClass(classes[(ci + 1) % classes.length].id)}>
                      <KcIcon name="calendar" size={15} /> {cur.label} <b>{cur.n}</b> ↻</button>}
                  </div>
                )
              })()}
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 8 }}>
                Showing <b style={{ color: 'var(--text)' }}>{mtActiveRows.length}</b> of {missedActiveCount} missing training{mtHolidayRows.length ? ` · ${mtHolidayRows.length} on holiday` : ''}
              </div>
            </div>
          )}
          {missedTrainingLoading ? (
            <div className="loading">Loading…</div>
          ) : missedTraining.length === 0 ? (
            <div className="empty-state"><h3>Nobody's missing training</h3><p>Every assigned, active student has trained within the last 4 weeks.</p></div>
          ) : missedShown.length === 0 ? (
            <div className="empty-state"><h3>No one in this filter</h3><p>Nobody in this group or class has missed training.</p></div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <button className="btn btn-sm" onClick={() => setSelectedMissed(
                  selectedMissed.size === mtActiveRows.length && mtActiveRows.length ? new Set() : new Set(mtActiveRows.map(r => r.student.id))
                )}>
                  {selectedMissed.size === mtActiveRows.length && mtActiveRows.length ? 'Deselect all' : 'Select all'}
                </button>
                <button className="btn btn-sm" disabled={selectedMissed.size === 0}
                  title={selectedMissed.size ? 'Put the selected students on holiday for a date range' : 'Select students first'}
                  onClick={() => {
                    const d = new Date(), from = new Date(); from.setDate(from.getDate() - 28)
                    const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
                    setBulkHoliday({ name: 'Holiday', start_date: iso(from), end_date: iso(d) })
                  }}>
                  🏖️ Holiday{selectedMissed.size ? ` (${selectedMissed.size})` : ''}
                </button>
                {selectedMissed.size > 0 && (() => {
                  const selectedRows = missedShown.filter(r => selectedMissed.has(r.student.id))
                  const people = selectedRows
                    .filter(r => !r.student.members?.do_not_contact)
                    .map(r => ({
                      name: `${r.student.members?.first_name || ''} ${r.student.members?.last_name || ''}`.trim(),
                      email: r.student.members?.email && !r.student.members.email.includes('@kr-centre.placeholder') ? r.student.members.email : null,
                      phone: r.student.members?.phone || null,
                      row: r,
                    }))
                  return (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-tertiary)', alignSelf: 'center' }}>{selectedMissed.size} selected</span>
                      <BulkSendOptions people={people} noun="students"
                        subjectText="We've missed you at training!"
                        bodyText={"Hi,\n\nWe noticed it's been a few weeks since your last session — we'd love to see you back on the mats/in the ring soon!\n\nLet us know if there's anything stopping you from training, we're happy to help.\n\nSee you soon,\nKR Centre"} />
                      <button className="btn btn-sm" onClick={() => setShowMtSendModal(true)}>📝 Send with template</button>
                      {showMtSendModal && (
                        <TemplateSendModal templates={mtTemplates} recipients={people} sendRealEmail={sendRealEmail}
                          onClose={() => setShowMtSendModal(false)}
                          placeholderFn={(body, p) => body
                            .replace(/\{name\}/gi, p.row?.student?.members?.first_name || '')
                            .replace(/\{weeks\}/gi, p.row?.weeksMissed ?? '')
                            .replace(/\{parent_name\}/gi, p.row?.student?.guardian_name || '')} />
                      )}
                    </div>
                  )
                })()}
              </div>
              <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
                <table>
                  <thead><tr>
                    <th style={{ width: 30 }}></th>
                    <th>Student</th>
                    <th>Last attended</th>
                    <th>Weeks missed</th>
                    <th>Contact</th>
                    <th>Holiday</th>
                    <th>Stop</th>
                  </tr></thead>
                  <tbody>
                    {[...mtActiveRows, ...(mtHolidayRows.length ? ['__holiday'] : []), ...(mtShowHoliday ? mtHolidayRows : [])].map((r, i) => {
                      if (r === '__holiday') return (
                        <tr key="__holiday">
                          <td colSpan={7} style={{ padding: 0 }}>
                            <button type="button" onClick={() => setMtShowHoliday(v => !v)} aria-expanded={mtShowHoliday}
                              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', border: 'none', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-sans)', textAlign: 'left' }}>
                              {mtShowHoliday ? '▾' : '▸'} 🏖️ On holiday ({mtHolidayRows.length}) — not counted as missing{mtShowHoliday ? '' : ' · tap to view'}
                            </button>
                          </td>
                        </tr>
                      )
                      const m = r.student.members
                      const dnc = !!m?.do_not_contact
                      const email = m?.email && !m.email.includes('@kr-centre.placeholder') ? m.email : null
                      const phone = m?.phone
                      const smsBody = encodeURIComponent(`Hi ${m?.first_name}, we've missed you at training — it's been a few weeks since your last session. Hope to see you back soon! - KR Centre`)
                      const isFirstHoliday = r.onHoliday && (i === 0 || !missedShown[i - 1].onHoliday)
                      return (
                        <Fragment key={r.student.id}>
                          {isFirstHoliday && (
                            <tr><td colSpan={7} style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', padding: '10px 12px', background: 'var(--bg-secondary)' }}>🏖️ Holidays</td></tr>
                          )}
                          <tr style={dnc ? { opacity: 0.5 } : undefined}>
                          <td><input type="checkbox" checked={selectedMissed.has(r.student.id)} disabled={dnc}
                            onChange={() => setSelectedMissed(prev => {
                              const next = new Set(prev)
                              next.has(r.student.id) ? next.delete(r.student.id) : next.add(r.student.id)
                              return next
                            })} /></td>
                          <td style={{ fontSize: 13 }}>{m?.first_name} {m?.last_name}{dnc ? ' 🚫' : ''}</td>
                          <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{r.lastDate ? new Date(r.lastDate).toLocaleDateString('en-GB') : 'Never'}</td>
                          <td style={{ fontSize: 13, fontWeight: 600, color: '#E24B4A' }}>{r.weeksMissed ?? '—'}</td>
                          <td>
                            <button className="btn btn-sm" style={{ fontSize: 11 }} title="Share reminder (text, WhatsApp, email...)"
                              onClick={() => shareText(decodeURIComponent(smsBody))}>📤</button>
                          </td>
                          <td>
                            <button className="btn btn-sm" style={{ fontSize: 11 }} title="Set a holiday period for this student — excludes them from missed-training/attendance tracking while away"
                              onClick={() => { setHolidayForm({ name: '', start_date: '', end_date: '' }); setHolidayModalFor({ id: r.student.id, name: `${m?.first_name || ''} ${m?.last_name || ''}`.trim() }) }}>
                              🏖️ Holiday
                            </button>
                          </td>
                          <td>
                            <button className="btn btn-sm" style={{ fontSize: 11, color: '#E24B4A', borderColor: '#E24B4A' }} title="Mark this student as stopped training"
                              onClick={() => setConfirmStopFor({ memberId: r.student.member_id, studentId: r.student.id, name: `${m?.first_name || ''} ${m?.last_name || ''}`.trim() })}>
                              🛑 Stop
                            </button>
                          </td>
                        </tr>
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Stopped training -- lists everyone with status='stopped', with
          the same search/select/select-all/bulk-message pattern as
          Missed training, plus a Do Not Contact flag that permanently
          excludes someone from bulk sends (and removes them from any
          current selection the moment it's turned on). */}
      {tab === 'stopped_training' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: showStoppedHelp ? 6 : 10 }}>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>Stopped training</h2>
              <button className="btn btn-sm" title="What does this do?" onClick={() => setShowStoppedHelp(v => !v)}
                style={{ width: 20, height: 20, padding: 0, borderRadius: '50%', fontSize: 11, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                ?
              </button>
              <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => exportToExcel(stoppedStudents.map(s => ({
                Name: `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim(),
                Phone: s.members?.phone || '',
                Email: s.members?.email || '',
                'Do not contact': s.members?.do_not_contact ? 'Yes' : 'No',
              })), 'stopped_training')}>⬇️ Export</button>
            </div>
            {showStoppedHelp && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
                Everyone with a "stopped" status.
                <br /><br />
                <b>Template placeholders:</b> use <code>{'{name}'}</code> for the student's first name and <code>{'{parent_name}'}</code> for the parent/guardian's name — filled in automatically when you share a template.
              </p>
            )}
            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Message templates — press to select, then choose who to send it to</p>
            <div className="template-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 12 }}>
              {stTemplates.map((t, i) => (
                stEditingIdx === i ? (
                  <div key={i} className="card" style={{ padding: 8, background: 'var(--bg-secondary)' }}>
                    <input value={stTemplateDraft.label} onChange={e => setStTemplateDraft(d => ({ ...d, label: e.target.value }))}
                      placeholder="Label" style={{ width: '100%', fontSize: 11, fontWeight: 600, marginBottom: 6, padding: '3px 6px' }} />
                    <textarea value={stTemplateDraft.body} onChange={e => setStTemplateDraft(d => ({ ...d, body: e.target.value }))}
                      placeholder="Message text — use {name} for first name, {parent_name} for the parent/guardian's name" rows={7}
                      style={{ width: '100%', fontSize: 15, padding: '10px 12px', marginBottom: 6, resize: 'vertical' }} />
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px', flex: 1 }} disabled={stSavingTemplate}
                        onClick={() => saveStTemplate(i)}>{stSavingTemplate ? 'Saving…' : 'Save'}</button>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setStEditingIdx(null)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div key={i}
                    onClick={() => setStSelectedTemplateIdx(stSelectedTemplateIdx === i ? null : i)}
                    style={{
                      padding: 8, borderRadius: 'var(--radius)', cursor: 'pointer', position: 'relative',
                      background: stSelectedTemplateIdx === i ? '#378ADD20' : 'var(--bg-secondary)',
                      border: stSelectedTemplateIdx === i ? '2px solid #378ADD' : '1px solid var(--border)',
                      minHeight: 92, display: 'flex', flexDirection: 'column',
                    }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 600 }}>{t.label || `Template ${i + 1}`}</span>
                      <button className="btn btn-sm" style={{ fontSize: 9, padding: '1px 6px' }}
                        onClick={e => { e.stopPropagation(); setStEditingIdx(i); setStTemplateDraft(t) }}>Edit</button>
                    </div>
                    <p style={{ fontSize: 10, color: 'var(--text-tertiary)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical' }}>
                      {t.body || 'No message set yet — click Edit'}
                    </p>
                  </div>
                )
              ))}
            </div>

            {stSelectedTemplateIdx != null && (
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 10 }}>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Send "{stTemplates[stSelectedTemplateIdx].label}" to:</p>
                <input value={stRecipientSearch} onChange={e => { setStRecipientSearch(e.target.value); setStRecipientId(null) }}
                  placeholder="Search stopped students…" style={{ width: '100%', fontSize: 12, marginBottom: 6 }} />
                {stRecipientSearch && !stRecipientId && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 160, overflowY: 'auto', marginBottom: 6 }}>
                    {stoppedStudents.filter(s => `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.toLowerCase().includes(stRecipientSearch.toLowerCase())).slice(0, 8).map(s => (
                      <div key={s.id} onClick={() => { setStRecipientId(s.id); setStRecipientSearch(`${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()) }}
                        style={{ fontSize: 12, padding: '4px 8px', borderRadius: 'var(--radius)', cursor: 'pointer', background: 'var(--bg)' }}>
                        {s.members?.first_name} {s.members?.last_name}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm btn-primary" disabled={!stRecipientId}
                    onClick={() => {
                      const recipient = stoppedStudents.find(s => s.id === stRecipientId)
                      const text = (stTemplates[stSelectedTemplateIdx].body || '')
                        .replace(/\{name\}/gi, recipient?.members?.first_name || '')
                        .replace(/\{parent_name\}/gi, recipient?.guardian_name || '')
                      shareText(text)
                    }}>
                    📤 Share to {stRecipientId ? `${stoppedStudents.find(s => s.id === stRecipientId)?.members?.first_name || ''} ${stoppedStudents.find(s => s.id === stRecipientId)?.members?.last_name || ''}`.trim() : 'selected student'}
                  </button>
                  {(() => {
                    const recipient = stoppedStudents.find(s => s.id === stRecipientId)
                    const email = recipient?.members?.email && !recipient.members.email.includes('@kr-centre.placeholder') ? recipient.members.email : null
                    if (!stRecipientId || !email) return null
                    return (
                      <button className="btn btn-sm" title={`Send a real email to ${email}`}
                        onClick={() => {
                          const text = (stTemplates[stSelectedTemplateIdx].body || '')
                            .replace(/\{name\}/gi, recipient?.members?.first_name || '')
                            .replace(/\{parent_name\}/gi, recipient?.guardian_name || '')
                          sendRealEmail(email, stTemplates[stSelectedTemplateIdx].label || 'Message from KR Centre', text)
                        }}>✉️ Email</button>
                    )
                  })()}
                </div>
              </div>
            )}
          </div>

          {stoppedLoading ? (
            <div className="loading">Loading…</div>
          ) : stoppedStudents.length === 0 ? (
            <div className="empty-state"><h3>No stopped students</h3><p>Nobody currently has a "stopped" status.</p></div>
          ) : (() => {
            const filtered = stoppedStudents.filter(s => {
              const name = `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.toLowerCase()
              return name.includes(stoppedSearch.toLowerCase())
            })
            const contactable = filtered.filter(s => !s.members?.do_not_contact)
            return (
              <>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input value={stoppedSearch} onChange={e => setStoppedSearch(e.target.value)}
                    placeholder="Search by name…" style={{ maxWidth: 240 }} />
                  <button className="btn btn-sm" onClick={() => setSelectedStopped(
                    selectedStopped.size === contactable.length ? new Set() : new Set(contactable.map(s => s.id))
                  )}>
                    {selectedStopped.size === contactable.length && contactable.length > 0 ? 'Deselect all' : 'Select all'}
                  </button>
                  {selectedStopped.size > 0 && (() => {
                    const selectedRows = filtered.filter(s => selectedStopped.has(s.id))
                    const people = selectedRows.map(s => ({
                      name: `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim(),
                      email: s.members?.email && !s.members.email.includes('@kr-centre.placeholder') ? s.members.email : null,
                      phone: s.members?.phone || null,
                    }))
                    return (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <span style={{ fontSize: 12, color: 'var(--text-tertiary)', alignSelf: 'center' }}>{selectedStopped.size} selected</span>
                        <BulkSendOptions people={people} noun="people"
                          subjectText="We'd love to have you back!"
                          bodyText={"Hi,\n\nIt's been a while since you trained with us and we wanted to reach out — the door's always open if you'd like to come back.\n\nLet us know if you have any questions.\n\nKR Centre"} />
                      </div>
                    )
                  })()}
                </div>
                <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
                  <table>
                    <thead><tr>
                      <th style={{ width: 30 }}></th>
                      <th>Student</th>
                      <th>Contact</th>
                      <th>Message</th>
                      <th>Do not contact</th>
                    </tr></thead>
                    <tbody>
                      {filtered.map(s => {
                        const m = s.members
                        const dnc = !!m?.do_not_contact
                        const email = m?.email && !m.email.includes('@kr-centre.placeholder') ? m.email : null
                        const smsBody = encodeURIComponent(`Hi ${m?.first_name}, it's been a while since you trained with us — we'd love to have you back if you're interested! - KR Centre`)
                        return (
                          <tr key={s.id} style={dnc ? { opacity: 0.5 } : undefined}>
                            <td>
                              <input type="checkbox" checked={selectedStopped.has(s.id)} disabled={dnc}
                                onChange={() => setSelectedStopped(prev => {
                                  const next = new Set(prev)
                                  next.has(s.id) ? next.delete(s.id) : next.add(s.id)
                                  return next
                                })} />
                            </td>
                            <td style={{ fontSize: 13 }}>{m?.first_name} {m?.last_name}</td>
                            <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{email || m?.phone || '—'}</td>
                            <td>
                              <button className="btn btn-sm" style={{ fontSize: 11 }} disabled={dnc}
                                title={dnc ? 'This person has opted out of contact' : 'Share a message (text, WhatsApp, email...)'}
                                onClick={() => shareText(decodeURIComponent(smsBody))}>📤</button>
                            </td>
                            <td>
                              <button className="btn btn-sm" style={{ fontSize: 11, background: dnc ? '#E24B4A15' : undefined, borderColor: dnc ? '#E24B4A' : undefined, color: dnc ? '#E24B4A' : undefined }}
                                title={dnc ? 'Currently opted out — click to allow contact again' : 'Mark as do not contact — excludes from all messaging, especially bulk sends'}
                                onClick={() => toggleDoNotContact(s)}>
                                {dnc ? '🚫 Opted out' : 'Do not contact'}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )
          })()}
        </div>
      )}

      {/* Grading requests -- review screen for grading_expressions, which
          previously had a student-facing submit form but nothing for a
          coach to actually see and approve them. Shows the student's
          self-reported classes attended alongside their ACTUAL attendance
          from the last 3 months (pulled from the attendance table), so a
          coach can spot a mismatch between what's claimed and what
          actually happened before approving. */}
      {tab === 'grading_requests' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <button className={gradingView === 'requests' ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => setGradingView('requests')}>Requests</button>
            <button className={gradingView === 'list' ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => setGradingView('list')}>Grading list</button>
            <button className="btn btn-sm" onClick={loadGradingRequests} disabled={gradingLoading}>{gradingLoading ? 'Refreshing…' : '🔄 Refresh'}</button>
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={gradingQ} onChange={e => setGradingQ(e.target.value)} placeholder="🔍 Type a name to search…" style={{ flex: '1 1 200px', maxWidth: 320 }} />
            {/* three folded pills (Paid / Approved / Coach OK): press one to open its choices, pick one and it closes */}
            {(() => {
              const isPaid = r => r.fee && r.fee.paid + 0.001 >= r.fee.price && r.fee.price > 0
              const groups = [
                { id: 'paid', icon: '💷', all: 'Paid: all', val: gradingPaidF, set: setGradingPaidF, opts: [['paid', 'Paid', gradingRequests.filter(isPaid).length], ['unpaid', 'Not paid', gradingRequests.filter(r => !isPaid(r)).length]] },
                { id: 'appr', icon: '✓', all: 'Approved: all', val: gradingApprF, set: setGradingApprF, opts: [['approved', 'Approved', gradingRequests.filter(r => r.coach_approved).length], ['not', 'Not approved', gradingRequests.filter(r => !r.coach_approved).length]] },
                { id: 'ok', icon: '🥋', all: 'Coach OK: all', val: gradingOkF, set: setGradingOkF, opts: [['ok', "Coach OK'd", gradingRequests.filter(r => r.coach_ok).length], ['waiting', "Not OK'd by coach", gradingRequests.filter(r => !r.coach_ok).length]] },
              ]
              return groups.map(g => {
                const cur = g.opts.find(o => o[0] === g.val)
                return (
                  <span key={g.id} style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className={`btn btn-sm${cur ? ' btn-primary' : ''}`} onClick={() => setGradeFilterOpen(o => o === g.id ? null : g.id)}>
                      {g.icon} {cur ? `${cur[1]} (${cur[2]})` : g.all} {gradeFilterOpen === g.id ? '▲' : '▼'}
                    </button>
                    {gradeFilterOpen === g.id && <>
                      <button type="button" className={`btn btn-sm${!cur ? ' btn-primary' : ''}`} onClick={() => { g.set('all'); setGradeFilterOpen(null) }}>All</button>
                      {g.opts.map(([k, l, n]) => <button key={k} type="button" className={`btn btn-sm${g.val === k ? ' btn-primary' : ''}`} onClick={() => { g.set(k); setGradeFilterOpen(null) }}>{l} ({n})</button>)}
                    </>}
                  </span>
                )
              })
            })()}
            <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => exportToExcel(gradingRequests.map(r => ({
              Name: `${r.students?.members?.first_name || ''} ${r.students?.members?.last_name || ''}`.trim(),
              Discipline: r.students?.discipline || '',
              'Current belt/level': r.students?.pka_belt || r.students?.krba_level || '',
              'Grading for': r.grading_for || '',
              'Sessions attended (claimed)': r.notes?.sessions_attended ?? '',
              'Sessions attended (actual, last 3mo)': r.attendanceCount ?? '',
              Approved: r.coach_approved ? 'Yes' : 'No',
              'Submitted': r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : '',
            })), 'grading_requests')}>⬇️ Export</button>
          </div>

          {gradingLoading ? (
            <div className="loading">Loading…</div>
          ) : gradingRequests.length === 0 ? (
            <div className="empty-state"><h3>No grading requests</h3><p>Nobody has submitted a grading expression of interest yet.</p></div>
          ) : gradingView === 'requests' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {gradingMsg && <MessagePrompt kind="grading" recipients={gradingMsg} onClose={() => setGradingMsg(null)} />}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
                <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Tick requests to approve and message them together.</span>
                {gradingSel.length > 0 && <>
                  <button className="btn btn-sm btn-primary" onClick={approveSelectedGradings}>✓ Approve &amp; message ({gradingSel.length})</button>
                  <button className="btn btn-sm" onClick={() => setGradingMsg(gradingRequests.filter(r => gradingSel.includes(r.id)).map(gradingRecipient))}>✉️ Message only ({gradingSel.length})</button>
                  <button className="btn btn-sm" onClick={() => moveGradings(gradingSel, 'Black belt grading')}>🥋 Move to Black belt grading</button>
                  <button className="btn btn-sm" onClick={() => moveGradings(gradingSel, null)}>↩ Move to next grading</button>
                  <button className="btn btn-sm" onClick={() => setGradingSel([])}>Clear</button>
                </>}
                <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setGradingSel(gradingRequests.filter(r => !r.coach_approved && gradingPass(r)).map(r => r.id))}>
                  Tick all waiting{gradingOkF !== 'all' || gradingQ.trim() ? ' (shown)' : ''}</button>
              </div>
              {gradingSheet && <GradingRequestSheet r={gradingSheet} isAdmin={isAdmin}
                name={gradingSheet.students?.members ? `${gradingSheet.students.members.first_name} ${gradingSheet.students.members.last_name}` : (gradingTypedName(gradingSheet) || 'Student')}
                byName={[profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || 'Admin'}
                onClose={() => setGradingSheet(null)} onSaved={u => setGradingRequests(prev => prev.map(x => x.id === u.id ? { ...x, ...u } : x))} />}
              {resultsFor && <GradingResults group={{ ...resultsFor, rows: (() => { const comp = computeGradingRows(); return resultsFor.rows.map(x => ({ ...x, ...(comp.find(r => r.id === x.id) || {}) })) })() }}
                nextDate={nextGradingDate} byName={[profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || 'Admin'}
                onClose={() => setResultsFor(null)} onDone={() => { setResultsFor(null); loadGradingRequests?.() }} />}
              {/* ✓ completed gradings (results recorded) -- folded */}
              {(() => {
                const done = gradingRequests.filter(r => r.completed_at)
                if (!done.length) return null
                const byDate = {}
                done.forEach(r => { const k = r.grading_date || 'none'; (byDate[k] ||= []).push(r) })
                return (
                  <details className="card" style={{ padding: '10px 14px', order: 99 }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>✓ Completed gradings ({Object.keys(byDate).length})</summary>
                    {Object.entries(byDate).sort(([a], [b]) => b.localeCompare(a)).map(([d, rows]) => (
                      <details key={d} style={{ borderTop: '1px solid var(--border)', padding: '8px 0' }}>
                        <summary style={{ cursor: 'pointer', fontSize: 13 }}>{d === 'none' ? 'No date' : new Date(d + 'T12:00:00').toLocaleDateString('en-GB')} · {rows.length} passed</summary>
                        {rows.map(r => <div key={r.id} style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '2px 0 2px 12px' }}>✓ {r.students?.members ? `${r.students.members.first_name} ${r.students.members.last_name}` : (r.student_name || r.name)} → {r.grading_for}</div>)}
                      </details>
                    ))}
                  </details>
                )
              })()}
              {gradingDateGroups().map(g => (
                <div key={g.key} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  <button type="button" onClick={() => setOpenGradingGroups(o => ({ ...o, [g.key]: !o[g.key] }))}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', textAlign: 'left', fontFamily: 'var(--font-sans)' }}>
                    <b style={{ fontSize: 15, flex: 1 }}>📅 {g.label}</b>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{g.rows.length} request{g.rows.length === 1 ? '' : 's'}{g.waiting ? ` · ${g.waiting} waiting` : ''}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{openGradingGroups[g.key] ? '▲' : '▼'}</span>
                  </button>
                  {(g.listName || isAdmin) && <div style={{ padding: '0 14px 10px', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    {g.listName && <button type="button" className="btn btn-sm" onClick={() => setListDate(g.listName)}>📅 Set date</button>}
                    {/* Next grading (no date yet): set its date -- everyone on it moves there, and it becomes the date new requests go to */}
                    {isAdmin && g.key === 'none' && <label className="btn btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>📅 Set date
                      <input type="date" style={{ fontSize: 13 }} onChange={async e => {
                        const v = e.target.value; if (!v) return
                        if (!confirm(`Set the next grading for ${new Date(v + 'T12:00:00').toLocaleDateString('en-GB')}? The ${g.rows.length} on it move there, and new requests will be filed under it.`)) return
                        const ids = g.rows.map(r => r.id)
                        const { error } = await supabase.from('grading_expressions').update({ grading_date: v }).in('id', ids)
                        if (error) return alert(error.message)
                        await supabase.from('settings').upsert({ key: 'grading_next_date', value: v }, { onConflict: 'key' })
                        setNextGradingDate(v)
                        setGradingRequests(prev => prev.map(x => ids.includes(x.id) ? { ...x, grading_date: v } : x))
                      }} /></label>}
                    {isAdmin && g.key !== 'none' && (!g.listName || g.rows.some(r => r.grading_date)) && <button type="button" className="btn btn-sm" style={{ color: '#1D9E75', borderColor: '#1D9E7588' }} onClick={() => setResultsFor(g)}>✓ Grading done -- record results</button>}
                  </div>}
                  <div className={`kc-slide${openGradingGroups[g.key] ? ' open' : ''}`}><div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: openGradingGroups[g.key] ? '0 10px 10px' : 0 }}>
              {g.rows.map(r => {
                const m = r.students?.members
                let extra = {}
                try { extra = JSON.parse(r.notes || '{}') } catch { /* ignore malformed notes */ }
                // Flags when "grading for" skips one or more grades ahead
                // of "current belt" in the age-appropriate PKA order --
                // e.g. Yellow -> Green, skipping Orange -- so a coach
                // reviewing this can catch an accidental (or deliberate)
                // double-grade request before approving it.
                const ageBand = ageBandFor(m?.date_of_birth)
                const order = r.discipline === 'PKA' ? (PKA_GRADE_ORDERS[ageBand] || []) : []
                const currentIdx = order.indexOf(r.current_belt)
                const gradingForIdx = order.indexOf(r.grading_for)
                const isDoubleGrade = r.discipline === 'PKA' && currentIdx >= 0 && gradingForIdx >= 0 && (gradingForIdx - currentIdx) > 1
                return (
                  <div key={r.id} className="card" title="Tap to change the status / add a note"
                    onClick={e => { if (e.target.closest('button, input, select, textarea, a, label')) return; setGradingSheet(r) }}
                    style={{ padding: 14, cursor: 'pointer', background: isDoubleGrade ? '#EF9F2718' : r.coach_approved ? '#1D9E7512' : undefined, border: isDoubleGrade ? '1px solid #EF9F27' : undefined }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                      <div>
                        <p style={{ fontSize: 14, fontWeight: 700 }}>{m ? `${m.first_name} ${m.last_name}` : (gradingTypedName(r) || 'Unknown student')}
                          {!m && <span style={{ fontSize: 10, fontWeight: 700, color: '#B45309', background: '#EF9F2722', borderRadius: 8, padding: '1px 6px', marginLeft: 6 }}>not linked</span>}</p>
                        {!m && (gradingLinking?.id === r.id ? (
                          <div style={{ position: 'relative', margin: '4px 0 6px', maxWidth: 280 }}>
                            <input autoFocus value={gradingLinking.q || ''} onChange={e => searchGradingLink(e.target.value)} placeholder="Search the student's name…"
                              style={{ width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }} />
                            {(gradingLinking.results || []).map(st => (
                              <button key={st.id} type="button" onClick={() => linkGradingStudent(r.id, st.id)}
                                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderBottom: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text)', cursor: 'pointer', fontSize: 13 }}>
                                {st.members.first_name} {st.members.last_name} <span style={{ color: 'var(--text-tertiary)' }}>· {st.discipline}{st.pka_belt ? ` · ${st.pka_belt}` : ''}{st.members.date_of_birth ? ` · ${ageFromDOB(st.members.date_of_birth)}` : ''}</span>
                              </button>
                            ))}
                            <button type="button" className="btn btn-sm" style={{ marginTop: 4 }} onClick={() => setGradingLinking(null)}>Cancel</button>
                          </div>
                        ) : (
                          <button type="button" className="btn btn-sm" style={{ margin: '4px 0 6px', fontSize: 11 }} onClick={() => { const n = gradingTypedName(r)?.replace(/ \(age.*$/, '') || ''; setGradingLinking({ id: r.id, q: '', results: [] }); if (n) searchGradingLink(n.split(' ')[0]) }}>🔗 Link to student</button>
                        ))}
                        {(r.sent_to_coach_at || r.coach_ok || r.coach_not_ready) && (
                          <p style={{ fontSize: 12, margin: '2px 0', fontWeight: 600, color: r.coach_ok ? '#1D9E75' : r.coach_not_ready ? '#E24B4A' : '#EF9F27' }}>
                            {r.coach_ok ? `🧑‍🏫 Coach OK ✓${r.coach_ok_by ? ` · ${r.coach_ok_by}` : ''}`
                              : r.coach_not_ready ? `🧑‍🏫 Coach says NOT READY${r.coach_ok_by ? ` (${r.coach_ok_by})` : ''}: ${r.coach_note || ''}`
                              : '🧑‍🏫 With coach — waiting for their OK'}
                          </p>
                        )}
                        <BbbcLine r={r} />
                        <div style={{ fontSize: 12, fontWeight: 600, margin: '2px 0', color: !r.fee ? 'var(--text-tertiary)' : r.fee.refunded > 0 ? '#8B5CF6' : r.fee.paid + 0.001 >= r.fee.price ? '#1D9E75' : r.fee.paid > 0 ? '#EF9F27' : '#E24B4A' }}>
                          💷 {!r.fee ? 'Grading fee: not booked' : r.fee.refunded > 0 ? (r.fee.paid > 0.001 ? `↩ Part refunded £${r.fee.refunded.toFixed(2)} (kept £${r.fee.paid.toFixed(2)})` : `↩ Fee refunded £${r.fee.refunded.toFixed(2)}`) : r.fee.paid + 0.001 >= r.fee.price ? `Paid £${r.fee.price.toFixed(2)}` : r.fee.paid > 0 ? `Part paid £${r.fee.paid.toFixed(2)} of £${r.fee.price.toFixed(2)}` : `Booked -- owes £${r.fee.price.toFixed(2)}`}
                        </div>
                        <button type="button" className="btn btn-sm" style={{ fontSize: 10, padding: '1px 7px', margin: '2px 0' }}
                          onClick={async () => {
                            const t = prompt('Note on this grading request (shown to you and the coach, e.g. "Needs a BBBC course first"):', r.admin_note || '')
                            if (t == null) return
                            const { error } = await supabase.from('grading_expressions').update({ admin_note: t.trim() || null }).eq('id', r.id)
                            if (error) return alert('Could not save: ' + error.message + (/admin_note/.test(error.message) ? ' (run supabase_grading_bbbc.sql)' : ''))
                            setGradingRequests(prev => prev.map(x => x.id === r.id ? { ...x, admin_note: t.trim() || null } : x))
                          }}>📌 {r.admin_note ? 'Edit note' : 'Add note'}</button>
                        {r.trainClasses?.length > 0 && (
                          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 0' }}>
                            🏫 {r.trainClasses.map(c => `${c.day_of_week?.slice(0, 3) || ''} ${String(c.start_time || '').slice(0, 5)} · Class: ${c.name}${c.age_category ? ` (${c.age_category})` : ''}${c.instructor ? ` · Coach: ${c.instructor}` : ''}`).join('  |  ')}
                          </p>
                        )}
                        {gradingEdit?.id === r.id ? (() => {
                          // grades for their age group (plus whatever they typed, if it isn't in the list)
                          const opts = [...new Set([...(order.length ? order : []), r.current_belt, r.grading_for].filter(Boolean))]
                          const sel = (key, label) => order.length ? (
                            <select value={gradingEdit[key] || ''} onChange={e => {
                                const v = e.target.value
                                setGradingEdit(g => ({ ...g, [key]: v, ...(key === 'current_belt' && order.indexOf(v) >= 0 && order[order.indexOf(v) + 1] ? { grading_for: order[order.indexOf(v) + 1] } : {}) }))
                              }}
                              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14 }} aria-label={label}>
                              <option value="">{label}…</option>
                              {opts.map(o => <option key={o} value={o}>{o}</option>)}
                            </select>
                          ) : (
                            <input value={gradingEdit[key] || ''} onChange={e => setGradingEdit(g => ({ ...g, [key]: e.target.value }))} placeholder={label}
                              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14, width: 140 }} />
                          )
                          return (
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '6px 0' }}>
                              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{r.discipline}</span>
                              {sel('current_belt', 'Current grade')}
                              <span>→</span>
                              {sel('grading_for', 'Grading for')}
                              <button className="btn btn-sm btn-primary" onClick={saveGradingEdit}>Save</button>
                              <button className="btn btn-sm" onClick={() => setGradingEdit(null)}>Cancel</button>
                            </div>
                          )
                        })() : (
                          <p style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span>{r.discipline} · {r.current_belt || '—'} → <strong style={beltStyle(r.grading_for)}>{r.grading_for}</strong></span>
                            {!r.coach_approved && (
                              <button type="button" className="btn btn-sm" style={{ fontSize: 11, padding: '2px 8px' }} title="Fix the grade if they picked the wrong one"
                                onClick={() => setGradingEdit({ id: r.id, current_belt: r.current_belt || '', grading_for: r.grading_for || '' })}>✏️ Edit grade</button>
                            )}
                          </p>
                        )}
                        {isDoubleGrade && (
                          <p style={{ fontSize: 12, fontWeight: 600, color: '#b8720a', marginTop: 2 }}>
                            ⚠️ Skips {gradingForIdx - currentIdx - 1} grade{gradingForIdx - currentIdx - 1 === 1 ? '' : 's'} ({order.slice(currentIdx + 1, gradingForIdx).join(', ')})
                          </p>
                        )}
                        <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                          Submitted {r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : '—'}
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                        {r.students?.photo_url && <img src={r.students.photo_url} alt="" loading="lazy" style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border)', order: 9 }} />}
                        <input type="checkbox" checked={gradingSel.includes(r.id)} title="Tick to approve / message together"
                          onChange={e => setGradingSel(sel => e.target.checked ? [...sel, r.id] : sel.filter(x => x !== r.id))} style={{ width: 18, height: 18 }} />
                        {r.coach_approved ? (
                          <>
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#1D9E75' }}>✓ Approved{r.coach_approved_by ? ` · ${r.coach_approved_by}` : ''}</span>
                          <button className="btn btn-sm" title="Send the grading approved message" onClick={() => setGradingMsg([gradingRecipient(r)])}>✉️</button>
                          </>
                        ) : (
                          <button className="btn btn-sm btn-primary" disabled={approvingGradingId === r.id}
                            onClick={() => approveGrading(r.id)}>
                            {approvingGradingId === r.id ? 'Approving…' : 'Approve grading'}
                          </button>
                        )}
                        <button className="btn btn-sm" style={{ color: '#E24B4A' }} title="Delete" onClick={() => deleteGradingRequest(r.id)}>🗑️</button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
                      <div style={{ fontSize: 12 }}>
                        <span style={{ color: 'var(--text-tertiary)' }}>Self-reported sessions: </span>
                        <strong>{extra.sessions_attended != null ? `${extra.sessions_attended} of ${extra.sessions_possible ?? '?'}` : '—'}</strong>
                      </div>
                      <div style={{ fontSize: 12 }}>
                        <span style={{ color: 'var(--text-tertiary)' }}>Actual attendance (last 3 months): </span>
                        <strong style={{ color: r.attendanceCount === 0 ? '#E24B4A' : undefined }}>
                          {r.attendanceCount === null ? 'No student record linked' : `${r.attendanceCount} session${r.attendanceCount === 1 ? '' : 's'}`}
                        </strong>
                      </div>
                      {extra.contact_phone && (
                        <div style={{ fontSize: 12 }}>
                          <span style={{ color: 'var(--text-tertiary)' }}>Contact: </span>
                          <strong>{extra.contact_phone}</strong>
                        </div>
                      )}
                    </div>

                    {(extra.fitness_comments || extra.coach_name || extra.student_notes) && (
                      <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {extra.fitness_comments && <p style={{ fontSize: 12 }}><span style={{ color: 'var(--text-tertiary)' }}>Fitness/technique comments: </span>{extra.fitness_comments}</p>}
                        {extra.coach_name && <p style={{ fontSize: 12 }}><span style={{ color: 'var(--text-tertiary)' }}>Coach named: </span>{extra.coach_name}</p>}
                        {extra.student_notes && <p style={{ fontSize: 12 }}><span style={{ color: 'var(--text-tertiary)' }}>Student notes: </span>{extra.student_notes}</p>}
                      </div>
                    )}
                  </div>
                )
              })}
                  </div></div>
                </div>
              ))}
            </div>
          ) : (() => {
            const allRows = computeGradingRows()
            const selectedRows = allRows.filter(r => gradingSelected[r.id])
            const tally = computeBeltTally(selectedRows)
            let currentBand = null
            return (
              <div>
                {/* Filters */}
                <div className="card" style={{ padding: 12, marginBottom: 12, display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: 11 }}>Discipline</label>
                    <select value={gradingDisciplineFilter} onChange={e => setGradingDisciplineFilter(e.target.value)}>
                      <option value="all">All</option>
                      <option value="PKA">PKA</option>
                      <option value="KRBA">KRBA</option>
                    </select>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: 11 }}>Grading date</label>
                    <select value={gradingCol.date} onChange={e => setGradingCol(f => ({ ...f, date: e.target.value }))}>
                      <option value="next">Next grading{nextGradingDate ? ` (${new Date(nextGradingDate + 'T12:00:00').toLocaleDateString('en-GB')})` : ''}</option>
                      {[...new Set(gradingRequests.map(r => r.grading_date).filter(Boolean))].sort().reverse().filter(d => d !== nextGradingDate)
                        .map(d => <option key={d} value={d}>{new Date(d + 'T12:00:00').toLocaleDateString('en-GB')}</option>)}
                      <option value="list:black">🥋 Black belt grading</option>
                      <option value="none">No date</option>
                      <option value="all">All dates</option>
                    </select>
                  </div>
                  <button className="btn btn-sm" onClick={() => setGradingCol({ date: 'next', current: '', gradingFor: '', cls: '', coach: '', approved: '' })}>Clear filters</button>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                    <input type="checkbox" checked={gradingApprovedOnly} onChange={e => setGradingApprovedOnly(e.target.checked)} />
                    Approved only
                  </label>
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                    <button className="btn btn-sm" onClick={() => setGradingSelected(Object.fromEntries(allRows.map(r => [r.id, true])))}>Select all</button>
                    <button className="btn btn-sm" onClick={() => setGradingSelected(Object.fromEntries(allRows.map(r => [r.id, false])))}>Deselect all</button>
                  </div>
                </div>

                {/* Belt size rule */}
                <div className="card" style={{ padding: 12, marginBottom: 12 }}>
                  {editingBeltSizeRule ? (
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                      <div className="field" style={{ marginBottom: 0 }}><label style={{ fontSize: 11 }}>Under this age (yo)</label>
                        <input type="number" style={{ width: 70 }} value={beltSizeRule.threshold_age}
                          onChange={e => setBeltSizeRule(r => ({ ...r, threshold_age: parseInt(e.target.value) || 0 }))} />
                      </div>
                      <div className="field" style={{ marginBottom: 0 }}><label style={{ fontSize: 11 }}>Size under threshold</label>
                        <input style={{ width: 80 }} value={beltSizeRule.under_size}
                          onChange={e => setBeltSizeRule(r => ({ ...r, under_size: e.target.value }))} />
                      </div>
                      <div className="field" style={{ marginBottom: 0 }}><label style={{ fontSize: 11 }}>Size at/above threshold</label>
                        <input style={{ width: 80 }} value={beltSizeRule.over_size}
                          onChange={e => setBeltSizeRule(r => ({ ...r, over_size: e.target.value }))} />
                      </div>
                      <button className="btn btn-sm btn-primary" disabled={savingBeltSettings} onClick={() => saveBeltSizeRule(beltSizeRule)}>
                        {savingBeltSettings ? 'Saving…' : 'Save'}
                      </button>
                      <button className="btn btn-sm" onClick={() => setEditingBeltSizeRule(false)}>Cancel</button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Belt size rule: under <strong>{beltSizeRule.threshold_age}yo</strong> → <strong>{beltSizeRule.under_size}</strong>,
                        {' '}{beltSizeRule.threshold_age}+ → <strong>{beltSizeRule.over_size}</strong>
                      </p>
                      <button className="btn btn-sm" onClick={() => setEditingBeltSizeRule(true)}>Edit</button>
                    </div>
                  )}
                </div>

                {/* Actions (on a phone they fold under one Actions button) */}
                <div className="kc-only-phone" style={{ marginBottom: 8 }}>
                  <button type="button" className={`btn btn-sm${gradeActionsOpen ? ' btn-primary' : ''}`} onClick={() => setGradeActionsOpen(v => !v)}>⚙️ Actions · {selectedRows.length} of {allRows.length} selected {gradeActionsOpen ? '▲' : '▼'}</button>
                </div>
                <div className={gradeActionsOpen ? '' : 'kc-hide-phone'} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                  <span style={{ fontSize: 12, alignSelf: 'center', color: 'var(--text-secondary)' }}><b>{selectedRows.length}</b> of {allRows.length} selected</span>
                  <button className="btn btn-sm" onClick={() => setGradingSelected(p => ({ ...p, ...Object.fromEntries(allRows.map(r => [r.id, true])) }))}>Select all shown</button>
                  <button className="btn btn-sm" onClick={() => setGradingSelected(p => ({ ...p, ...Object.fromEntries(allRows.map(r => [r.id, false])) }))}>Select none</button>
                  <button className="btn btn-sm btn-primary" onClick={() => exportGradingList(selectedRows)}>⬇ Download selected (Excel)</button>
                  <button className="btn btn-sm" onClick={() => printGradingSelected(selectedRows)}>🖨️ Print / PDF selected</button>
                  <button className="btn btn-sm" style={{ borderColor: '#8B5CF6', color: '#8B5CF6', fontWeight: 700 }} onClick={() => sendGradingToCoaches(selectedRows)}>📤 Send to coaches</button>
                  <button className="btn btn-sm" onClick={() => setShowOrderForm(v => !v)}>📋 Generate belt order form</button>
                  <button className="btn btn-sm" onClick={() => printExaminersForm(selectedRows)}>🖨️ Print examiners form</button>
                  <button className={`btn btn-sm${showSlots ? ' btn-primary' : ''}`} onClick={() => setShowSlots(v => !v)}>🕘 Time slots</button>
                  <button className="btn btn-sm" onClick={() => printCertificateList(selectedRows)}>🖨️ Print certificate list</button>
                  <button className="btn btn-sm btn-primary" onClick={() => printAllCertificates(selectedRows)} title="Every selected student's certificate, one per page, ready for the certificate paper">🏅 Print certificates</button>
                  <button className="btn btn-sm" onClick={() => printAllCertificates(selectedRows, true)} title="One certificate with guide lines and a mm ruler -- print on plain paper and hold it against a certificate to check the positions">📏 Test print</button>
                  <button className="btn btn-sm" onClick={async () => { setCertLayout(await loadCertLayout()); setCertLayoutOpen(o => !o) }}>⚙️ Certificate layout</button>
                  <button className="btn btn-sm" onClick={() => setShowBeltStock(v => !v)}>📦 Stock list of belts</button>
                </div>

                {certLayoutOpen && certLayout && (
                  <div className="card" style={{ padding: 12, marginBottom: 12, fontSize: 13 }}>
                    <b>🏅 Certificate layout</b> <span style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>-- millimetres from the top-left corner of the certificate (A5 landscape, 210 × 148). Do a 📏 Test print, hold it against a certificate, adjust, save, test again.</span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 8, marginTop: 10 }}>
                      {[['name', 'Name (centre)'], ['belt', 'Belt (centre)'], ['day', 'Day e.g. 21st (centre)'], ['monthYear', 'Month + year (left edge)']].map(([k, l]) => (
                        <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{l}
                          <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            across <input type="number" step="0.5" value={certLayout[k].x} onChange={e => setCertLayout(c => ({ ...c, [k]: { ...c[k], x: Number(e.target.value) } }))} style={{ width: 64 }} />
                            down <input type="number" step="0.5" value={certLayout[k].y} onChange={e => setCertLayout(c => ({ ...c, [k]: { ...c[k], y: Number(e.target.value) } }))} style={{ width: 64 }} />
                          </span>
                        </label>
                      ))}
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>Move everything (printer feed)
                        <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          → <input type="number" step="0.5" value={certLayout.nudgeX} onChange={e => setCertLayout(c => ({ ...c, nudgeX: Number(e.target.value) }))} style={{ width: 64 }} />
                          ↓ <input type="number" step="0.5" value={certLayout.nudgeY} onChange={e => setCertLayout(c => ({ ...c, nudgeY: Number(e.target.value) }))} style={{ width: 64 }} />
                        </span>
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>Writing size (pt)
                        <input type="number" step="1" value={certLayout.size} onChange={e => setCertLayout(c => ({ ...c, size: Number(e.target.value) }))} style={{ width: 64 }} />
                      </label>
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm btn-primary" onClick={async () => { const { error } = await supabase.from('settings').upsert({ key: 'cert_layout', value: certLayout }, { onConflict: 'key' }); if (error) alert(error.message); else alert('Certificate layout saved.') }}>Save layout</button>
                      <button className="btn btn-sm" onClick={() => printCertificates([{ name: 'Leonardo Pang', belt: 'Purple', date: nextGradingDate || null }], certLayout, { test: true })}>📏 Test print with these numbers</button>
                      <button className="btn btn-sm" onClick={() => setCertLayout(DEFAULT_CERT_LAYOUT)}>Reset to template</button>
                    </div>
                  </div>
                )}
                {showSlots && <GradingSlots rows={allRows.filter(r => !r.grading_list)} onPrintExaminers={(list, title) => printExaminersForm(list, title)}
                  onSaved={(ids, time) => setGradingRequests(prev => prev.map(x => ids.includes(x.id) ? { ...x, time_slot: time } : x))} />}
                {/* Belt order form (tally) */}
                {showOrderForm && (
                  <div className="card" style={{ padding: 14, marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <h3 style={{ fontSize: 14, fontWeight: 600 }}>Belt order form ({selectedRows.length} selected)</h3>
                      <button className="btn btn-sm btn-primary" onClick={() => exportOrderForm(selectedRows)}>⬇ Export order form (Excel)</button>
                    </div>
                    {tally.length === 0 ? <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Nothing selected.</p> : (
                      <table style={{ width: '100%', fontSize: 12 }}>
                        <thead><tr><th style={{ textAlign: 'left' }}>Size</th><th style={{ textAlign: 'left' }}>Belt</th><th style={{ textAlign: 'right' }}>Needed</th></tr></thead>
                        <tbody>
                          {tally.map(t => (
                            <tr key={t.size + t.belt}><td>{t.size}</td><td>{t.belt}</td><td style={{ textAlign: 'right' }}>{t.qty}{t.doubles ? <span style={{ color: '#EF9F27', fontSize: 11 }}> (incl. {t.doubles} double grade{t.doubles === 1 ? '' : 's'})</span> : null}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {/* Stock list */}
                {showBeltStock && (
                  <div className="card" style={{ padding: 14, marginBottom: 14 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Stock list of belts</h3>
                    {beltStock.map((s, i) => (
                      <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center' }}>
                        <input style={{ width: 70 }} placeholder="Size" value={s.size}
                          onChange={e => setBeltStock(prev => prev.map((row, ri) => ri === i ? { ...row, size: e.target.value } : row))} />
                        <input style={{ flex: 1 }} placeholder="Belt" value={s.belt}
                          onChange={e => setBeltStock(prev => prev.map((row, ri) => ri === i ? { ...row, belt: e.target.value } : row))} />
                        <input type="number" style={{ width: 80 }} placeholder="Qty" value={s.qty}
                          onChange={e => setBeltStock(prev => prev.map((row, ri) => ri === i ? { ...row, qty: parseInt(e.target.value) || 0 } : row))} />
                        <button className="btn btn-sm" onClick={() => setBeltStock(prev => prev.filter((_, ri) => ri !== i))}>✕</button>
                      </div>
                    ))}
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button className="btn btn-sm" onClick={() => setBeltStock(prev => [...prev, { size: '', belt: '', qty: 0 }])}>+ Add row</button>
                      <button className="btn btn-sm btn-primary" disabled={savingBeltSettings} onClick={() => saveBeltStock(beltStock)}>
                        {savingBeltSettings ? 'Saving…' : 'Save stock list'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Main table, grouped by age group then belt order -- scrolls sideways on a phone (Class / Coach on the right) */}
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4 }} className="kc-phone-only">⇆ Swipe the list sideways for Class, Coach and Approved</div>
                <div className="card" style={{ padding: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                  <table style={{ width: '100%', minWidth: 900, fontSize: 12, borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)' }}>
                        <th style={{ padding: 8, textAlign: 'left' }}></th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Name</th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Age</th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Belt size</th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Current belt</th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Grading for</th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Class</th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Coach</th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Coach OK</th>
                        <th style={{ padding: 8, textAlign: 'left' }}>Approved</th>
                      </tr>
                      {(() => {
                        // drop-down filters on each column (options from all requests for the chosen grading date)
                        const base = gradingRequests.map(r => ({ ...r,
                          cl: (r.trainClasses || []).slice(0, 1).map(c => `${String(c.day_of_week || '').includes('/') ? c.day_of_week : (c.day_of_week || '').slice(0, 3)} ${String(c.start_time || '').slice(0, 5)} ${c.name}${c.age_category ? ` (${c.age_category})` : ''}`.trim()),
                          co: (r.trainClasses || []).slice(0, 1).map(c => c.instructor).filter(Boolean) }))
                        const uniq = arr => [...new Set(arr.filter(Boolean))].sort()
                        const sel = (key, opts) => (
                          <select value={gradingCol[key]} onChange={e => setGradingCol(f => ({ ...f, [key]: e.target.value }))} style={{ fontSize: 11, padding: '3px 4px', maxWidth: 150 }}>
                            <option value="">All</option>
                            {opts.map(o => <option key={o} value={o}>{o}</option>)}
                          </select>
                        )
                        return (
                          <tr style={{ background: 'var(--bg-secondary)' }}>
                            <th></th><th></th><th></th><th></th>
                            <th style={{ padding: '0 6px 6px' }}>{sel('current', uniq(base.map(r => r.current_belt || '—')))}</th>
                            <th style={{ padding: '0 6px 6px' }}>{sel('gradingFor', uniq(base.map(r => r.grading_for)))}</th>
                            <th style={{ padding: '0 6px 6px' }}>{sel('cls', uniq(base.flatMap(r => r.cl)))}</th>
                            <th style={{ padding: '0 6px 6px' }}>{sel('coach', uniq(base.flatMap(r => r.co)))}</th>
                            <th></th>
                            <th style={{ padding: '0 6px 6px' }}>
                              <select value={gradingCol.approved} onChange={e => setGradingCol(f => ({ ...f, approved: e.target.value }))} style={{ fontSize: 11, padding: '3px 4px' }}>
                                <option value="">All</option><option value="yes">✓ Approved</option><option value="no">Not yet</option>
                              </select>
                            </th>
                          </tr>
                        )
                      })()}
                    </thead>
                    <tbody>
                      {allRows.map(r => {
                        const showBandHeader = r.band !== currentBand
                        currentBand = r.band
                        return (
                          <Fragment key={r.id}>
                            {showBandHeader && (
                              <tr key={r.band + '-header'} style={{ background: 'var(--bg-tertiary)' }}>
                                <td colSpan={10} style={{ padding: '6px 8px', fontWeight: 700, fontSize: 12 }}>{r.band}</td>
                              </tr>
                            )}
                            <tr style={{ borderTop: '1px solid var(--border)' }}>
                              <td style={{ padding: 8 }}><input type="checkbox" checked={!!gradingSelected[r.id]}
                                onChange={e => setGradingSelected(prev => ({ ...prev, [r.id]: e.target.checked }))} /></td>
                              <td style={{ padding: 8, fontWeight: 500 }}>{r.name}</td>
                              <td style={{ padding: 8 }}>{r.age ?? '—'}</td>
                              <td style={{ padding: 8 }}>{r.size}</td>
                              <td style={{ padding: 8 }}>{r.current_belt || '—'}</td>
                              <td style={{ padding: 8 }}><span style={beltStyle(r.grading_for)}>{r.grading_for}</span>{r.beltsNeeded?.length > 1 && <div style={{ fontSize: 10, color: '#EF9F27', fontWeight: 700 }}>double grade · belts: {r.beltsNeeded.join(' + ')}</div>}</td>
                              <td style={{ padding: 8 }}>{r.clsLabel || '—'}</td>
                              <td style={{ padding: 8 }}>{r.coachLabel || '—'}</td>
                              <td style={{ padding: 8 }} title={r.coach_ok_by || ''}>{r.coach_ok ? <span style={{ color: '#1D9E75' }}>✓ {r.coach_ok_by?.split(' ')[0] || ''}</span> : r.coach_not_ready ? <span style={{ color: '#E24B4A' }} title={r.coach_note || ''}>✗ not ready</span> : r.sent_to_coach_at ? <span style={{ color: '#EF9F27' }}>waiting</span> : '—'}</td>
                              <td style={{ padding: 8 }}>{r.coach_approved ? <span style={{ color: '#1D9E75' }}>✓</span> : '—'}</td>
                            </tr>
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                  {allRows.length === 0 && <p style={{ padding: 14, fontSize: 12, color: 'var(--text-tertiary)', textAlign: 'center' }}>No rows match the current filters.</p>}
                </div>
              </div>
            )
          })()}
        </div>
      )}

      {/* Confirmation before marking a student as stopped, from the
          Missed Training list -- a status change worth double-checking
          before committing, since it moves them to the Stopped
          training tab and out of active tracking. */}
      {confirmStopFor && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
          onClick={() => !stoppingInProgress && setConfirmStopFor(null)}>
          <div className="card" style={{ width: '100%', maxWidth: 360 }} onClick={e => e.stopPropagation()}>
            <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Mark as stopped?</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
              This will mark <strong>{confirmStopFor.name}</strong> as stopped training. They'll move to the
              "Stopped training" tab and drop out of Missed Training and attendance tracking.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" style={{ flex: 1, justifyContent: 'center' }} disabled={stoppingInProgress} onClick={() => setConfirmStopFor(null)}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center', background: '#E24B4A', borderColor: '#E24B4A' }} disabled={stoppingInProgress} onClick={markAsStopped}>
                {stoppingInProgress ? 'Marking…' : '🛑 Yes, mark as stopped'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Set an individual holiday for a student, from the Missed
          Training list -- same underlying holidays table (student_id)
          used on the main Calendar page, so it's excluded from
          attendance/missed-training tracking consistently everywhere. */}
      {holidayModalFor && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
          onClick={() => setHolidayModalFor(null)}>
          <div className="card" style={{ width: '100%', maxWidth: 380 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>🏖️ Set holiday — {holidayModalFor.name}</h2>
              <button onClick={() => setHolidayModalFor(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--text-secondary)' }}>✕</button>
            </div>
            <div className="field"><label>Holiday name (optional)</label>
              <input value={holidayForm.name} onChange={e => setHolidayForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Family holiday" />
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <div className="field" style={{ flex: 1, marginBottom: 0 }}><label>From</label>
                <input type="date" value={holidayForm.start_date} onChange={e => setHolidayForm(f => ({ ...f, start_date: e.target.value }))} />
              </div>
              <div className="field" style={{ flex: 1, marginBottom: 0 }}><label>To</label>
                <input type="date" value={holidayForm.end_date} onChange={e => setHolidayForm(f => ({ ...f, end_date: e.target.value }))} />
              </div>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6 }}>Quick add — from today:</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
              {[1, 2, 3, 4].map(weeks => (
                <button key={weeks} className="btn btn-sm" onClick={() => {
                  const today = new Date()
                  const to = new Date(today); to.setDate(to.getDate() + weeks * 7)
                  setHolidayForm(f => ({ ...f, start_date: today.toISOString().split('T')[0], end_date: to.toISOString().split('T')[0] }))
                }}>+{weeks} week{weeks > 1 ? 's' : ''}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" onClick={() => setHolidayModalFor(null)}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={saveStudentHoliday} disabled={savingHoliday}>
                {savingHoliday ? 'Saving…' : '✓ Save holiday'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'messages' && msgList === 'birthdays' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: showBirthdaysHelp ? 6 : 10 }}>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>Birthdays</h2>
              <button className="btn btn-sm" title="What does this do?" onClick={() => setShowBirthdaysHelp(v => !v)}
                style={{ width: 20, height: 20, padding: 0, borderRadius: '50%', fontSize: 11, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                ?
              </button>
              <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => exportToExcel(birthdays.map(b => ({
                Name: `${b.student.members?.first_name || ''} ${b.student.members?.last_name || ''}`.trim(),
                Phone: b.student.members?.phone || '',
                Email: b.student.members?.email || '',
                'Birthday': b.nextBirthday ? new Date(b.nextBirthday).toLocaleDateString('en-GB') : '',
                'Turning': b.turningAge ?? '',
                'Days until': b.daysUntil ?? '',
              })), 'birthdays')}>⬇️ Export</button>
            </div>
            {showBirthdaysHelp && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
                Active students with a birthday in the next 4 weeks.
                <br /><br />
                <b>Template placeholders:</b> use <code>{'{name}'}</code> for the student's first name, <code>{'{age}'}</code> for the age they're turning, and <code>{'{parent_name}'}</code> for the parent/guardian's name — all filled in automatically when you share a template.
              </p>
            )}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, opacity: 0.6, marginBottom: 14 }}>
              <input type="checkbox" checked={autoSendBirthdays} disabled onChange={() => {}} />
              Auto-send a birthday message on the morning of their birthday
              <span style={{ fontStyle: 'italic' }}>— needs an email/SMS service + a daily scheduled job (not set up yet); manual send below works now</span>
            </label>

            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Message templates — press to select, then choose who to send it to</p>
            <div className="template-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 12 }}>
              {bdTemplates.map((t, i) => (
                bdEditingIdx === i ? (
                  <div key={i} className="card" style={{ padding: 8, background: 'var(--bg-secondary)' }}>
                    <input value={bdTemplateDraft.label} onChange={e => setBdTemplateDraft(d => ({ ...d, label: e.target.value }))}
                      placeholder="Label" style={{ width: '100%', fontSize: 11, fontWeight: 600, marginBottom: 6, padding: '3px 6px' }} />
                    <textarea value={bdTemplateDraft.body} onChange={e => setBdTemplateDraft(d => ({ ...d, body: e.target.value }))}
                      placeholder="Message text — use {name} for first name, {age} for the age they're turning, {parent_name} for the parent/guardian's name" rows={7}
                      style={{ width: '100%', fontSize: 15, padding: '10px 12px', marginBottom: 6, resize: 'vertical' }} />
                    <div style={{ marginBottom: 6 }}>
                      {bdTemplateDraft.image_data_url && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <img src={bdTemplateDraft.image_data_url} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} />
                          <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setBdTemplateDraft(d => ({ ...d, image_data_url: null, image_filename: null }))}>Remove image</button>
                        </div>
                      )}
                      <input type="file" accept="image/*" onChange={e => handleTemplateImageChange(e, setBdTemplateDraft)} style={{ fontSize: 10 }} />
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px', flex: 1 }} disabled={bdSavingTemplate}
                        onClick={() => saveBdTemplate(i)}>{bdSavingTemplate ? 'Saving…' : 'Save'}</button>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setBdEditingIdx(null)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div key={i}
                    onClick={() => setBdSelectedTemplateIdx(bdSelectedTemplateIdx === i ? null : i)}
                    style={{
                      padding: 8, borderRadius: 'var(--radius)', cursor: 'pointer', position: 'relative',
                      background: bdSelectedTemplateIdx === i ? '#378ADD20' : 'var(--bg-secondary)',
                      border: bdSelectedTemplateIdx === i ? '2px solid #378ADD' : '1px solid var(--border)',
                      minHeight: 92, display: 'flex', flexDirection: 'column',
                    }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 600 }}>{t.label || `Template ${i + 1}`}</span>
                      <button className="btn btn-sm" style={{ fontSize: 9, padding: '1px 6px' }}
                        onClick={e => { e.stopPropagation(); setBdEditingIdx(i); setBdTemplateDraft(t) }}>Edit</button>
                    </div>
                    <p style={{ fontSize: 10, color: 'var(--text-tertiary)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical' }}>
                      {t.body || 'No message set yet — click Edit'}
                    </p>
                  </div>
                )
              ))}
            </div>

            {bdSelectedTemplateIdx != null && (
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 10 }}>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Send "{bdTemplates[bdSelectedTemplateIdx].label}" to:</p>
                <input value={bdRecipientSearch} onChange={e => { setBdRecipientSearch(e.target.value); setBdRecipientId(null) }}
                  placeholder="Search students with a birthday coming up…" style={{ width: '100%', fontSize: 12, marginBottom: 6 }} />
                {bdRecipientSearch && !bdRecipientId && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 160, overflowY: 'auto', marginBottom: 6 }}>
                    {birthdays.filter(r => studentFullName(r.student).toLowerCase().includes(bdRecipientSearch.toLowerCase())).slice(0, 8).map(r => (
                      <div key={r.student.id} onClick={() => { setBdRecipientId(r.student.id); setBdRecipientSearch(studentFullName(r.student)) }}
                        style={{ fontSize: 12, padding: '4px 8px', borderRadius: 'var(--radius)', cursor: 'pointer', background: 'var(--bg)' }}>
                        {studentFullName(r.student)}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm btn-primary" disabled={!bdRecipientId}
                    onClick={() => {
                      const recipientRow = birthdays.find(r => r.student.id === bdRecipientId)
                      const text = (bdTemplates[bdSelectedTemplateIdx].body || '')
                        .replace(/\{name\}/gi, recipientRow?.student?.members?.first_name || '')
                        .replace(/\{age\}/gi, recipientRow?.turningAge ?? '')
                        .replace(/\{parent_name\}/gi, recipientRow?.student?.guardian_name || '')
                      shareText(text)
                    }}>
                    📤 Share to {bdRecipientId ? studentFullName(birthdays.find(r => r.student.id === bdRecipientId)?.student) : 'selected student'}
                  </button>
                  {(() => {
                    const recipientRow = birthdays.find(r => r.student.id === bdRecipientId)
                    const email = recipientRow?.student?.members?.email && !recipientRow.student.members.email.includes('@kr-centre.placeholder') ? recipientRow.student.members.email : null
                    if (!bdRecipientId || !email) return null
                    return (
                      <button className="btn btn-sm" title={`Send a real email to ${email}`}
                        onClick={() => {
                          const text = (bdTemplates[bdSelectedTemplateIdx].body || '')
                            .replace(/\{name\}/gi, recipientRow?.student?.members?.first_name || '')
                            .replace(/\{age\}/gi, recipientRow?.turningAge ?? '')
                            .replace(/\{parent_name\}/gi, recipientRow?.student?.guardian_name || '')
                          sendRealEmail(email, bdTemplates[bdSelectedTemplateIdx].label || 'Message from KR Centre', text, false, bdTemplates[bdSelectedTemplateIdx].image_data_url || null, bdTemplates[bdSelectedTemplateIdx].image_filename || null)
                        }}>✉️ Email</button>
                    )
                  })()}
                </div>
              </div>
            )}
          </div>

          {birthdays.length === 0 ? (
            <div className="empty-state"><h3>No birthdays in the next 4 weeks</h3></div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <button className="btn btn-sm" onClick={() => setSelectedBirthdays(
                  selectedBirthdays.size === birthdays.length ? new Set() : new Set(birthdays.map(r => r.student.id))
                )}>
                  {selectedBirthdays.size === birthdays.length ? 'Deselect all' : 'Select all'}
                </button>
                {selectedBirthdays.size > 0 && (() => {
                  const selectedRows = birthdays.filter(r => selectedBirthdays.has(r.student.id))
                  const people = selectedRows.map(r => ({
                    name: `${r.student.members?.first_name || ''} ${r.student.members?.last_name || ''}`.trim(),
                    email: r.student.members?.email && !r.student.members.email.includes('@kr-centre.placeholder') ? r.student.members.email : null,
                    phone: r.student.members?.phone || null,
                    row: r,
                  }))
                  return (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-tertiary)', alignSelf: 'center' }}>{selectedBirthdays.size} selected</span>
                      <BulkSendOptions people={people} noun="students"
                        subjectText="Happy Birthday!"
                        bodyText={"Hi,\n\nWishing you a very happy birthday from everyone at KR Centre! Hope you have a great day.\n\nSee you at training soon,\nKR Centre"} />
                      <button className="btn btn-sm" onClick={() => setShowBdSendModal(true)}>📝 Send with template</button>
                      {showBdSendModal && (
                        <TemplateSendModal templates={bdTemplates} recipients={people} sendRealEmail={sendRealEmail}
                          onClose={() => setShowBdSendModal(false)}
                          placeholderFn={(body, p) => body
                            .replace(/\{name\}/gi, p.row?.student?.members?.first_name || '')
                            .replace(/\{age\}/gi, p.row?.turningAge ?? '')
                            .replace(/\{parent_name\}/gi, p.row?.student?.guardian_name || '')} />
                      )}
                    </div>
                  )
                })()}
              </div>
              <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
                <table>
                  <thead><tr>
                    <th style={{ width: 30 }}></th>
                    <th>Student</th>
                    <th>Birthday</th>
                    <th>Turning</th>
                    <th>Contact</th>
                  </tr></thead>
                  <tbody>
                    {birthdays.map(r => {
                      const m = r.student.members
                      const email = m?.email && !m.email.includes('@kr-centre.placeholder') ? m.email : null
                      const phone = m?.phone
                      const whenLabel = r.daysUntil === 0 ? 'Today! 🎉' : r.daysUntil === 1 ? 'Tomorrow' : `In ${r.daysUntil} days`
                      const msgBody = encodeURIComponent(`Hi ${m?.first_name}, happy birthday from everyone at KR Centre! Hope you have a great day 🎉`)
                      return (
                        <tr key={r.student.id}>
                          <td><input type="checkbox" checked={selectedBirthdays.has(r.student.id)}
                            onChange={() => setSelectedBirthdays(prev => {
                              const next = new Set(prev)
                              next.has(r.student.id) ? next.delete(r.student.id) : next.add(r.student.id)
                              return next
                            })} /></td>
                          <td style={{ fontSize: 13 }}>{m?.first_name} {m?.last_name}</td>
                          <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            {r.nextBirthday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} — {whenLabel}
                          </td>
                          <td style={{ fontSize: 13, fontWeight: 600, color: '#EF9F27' }}>{r.turningAge}</td>
                          <td>
                            <button className="btn btn-sm" style={{ fontSize: 11 }} title="Share birthday message (text, WhatsApp, email...)"
                              onClick={() => shareText(decodeURIComponent(msgBody))}>📤</button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'messages' && msgList !== 'birthdays' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: showMessagesHelp ? 6 : 10 }}>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>Messages</h2>
              <button className="btn btn-sm" title="What does this do?" onClick={() => setShowMessagesHelp(v => !v)}
                style={{ width: 20, height: 20, padding: 0, borderRadius: '50%', fontSize: 11, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                ?
              </button>
            </div>
            {showMessagesHelp && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
                Every active student, so you can message anyone regardless of payments, attendance, or birthday.
                <br /><br />
                <b>Template placeholders:</b> use <code>{'{name}'}</code> for the student's first name and <code>{'{parent_name}'}</code> for the parent/guardian's name — both are filled in automatically when you share a template.
              </p>
            )}

            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Message templates — press to select, then use the 📤 button on any student below</p>
            <div className="template-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 4 }}>
              {msgTemplates.map((t, i) => (
                msgEditingIdx === i ? (
                  <div key={i} className="card" style={{ padding: 8, background: 'var(--bg-secondary)' }}>
                    <input value={msgTemplateDraft.label} onChange={e => setMsgTemplateDraft(d => ({ ...d, label: e.target.value }))}
                      placeholder="Label" style={{ width: '100%', fontSize: 11, fontWeight: 600, marginBottom: 6, padding: '3px 6px' }} />
                    <textarea value={msgTemplateDraft.body} onChange={e => setMsgTemplateDraft(d => ({ ...d, body: e.target.value }))}
                      placeholder="Message text — use {name} for first name, {parent_name} for the parent/guardian's name" rows={7}
                      style={{ width: '100%', fontSize: 15, padding: '10px 12px', marginBottom: 6, resize: 'vertical' }} />
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px', flex: 1 }} disabled={msgSavingTemplate}
                        onClick={() => saveMsgTemplate(i)}>{msgSavingTemplate ? 'Saving…' : 'Save'}</button>
                      <button className="btn btn-sm" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setMsgEditingIdx(null)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div key={i}
                    onClick={() => setMsgSelectedTemplateIdx(msgSelectedTemplateIdx === i ? null : i)}
                    style={{
                      padding: 8, borderRadius: 'var(--radius)', cursor: 'pointer', position: 'relative',
                      background: msgSelectedTemplateIdx === i ? '#378ADD20' : 'var(--bg-secondary)',
                      border: msgSelectedTemplateIdx === i ? '2px solid #378ADD' : '1px solid var(--border)',
                      minHeight: 92, display: 'flex', flexDirection: 'column',
                    }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 600 }}>{t.label || `Template ${i + 1}`}</span>
                      <button className="btn btn-sm" style={{ fontSize: 9, padding: '1px 6px' }}
                        onClick={e => { e.stopPropagation(); setMsgEditingIdx(i); setMsgTemplateDraft(t) }}>Edit</button>
                    </div>
                    <p style={{ fontSize: 10, color: 'var(--text-tertiary)', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical' }}>
                      {t.body || 'No message set yet — click Edit'}
                    </p>
                  </div>
                )
              ))}
            </div>
            {msgSelectedTemplateIdx == null && (
              <p style={{ fontSize: 11, color: 'var(--text-tertiary)', fontStyle: 'italic', marginBottom: 4 }}>Select a template above to enable the send buttons below.</p>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
            <input type="text" placeholder="🔍 Search by name…" value={msgNameSearch} onChange={e => setMsgNameSearch(e.target.value)} style={{ fontSize: 13, flex: 1, minWidth: 160 }} />
            {msgSelectedStudentIds.size > 0 && (
              <>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{msgSelectedStudentIds.size} selected</span>
                <button className="btn btn-sm" onClick={() => setMsgSelectedStudentIds(new Set())}>Clear</button>
                <button className="btn btn-sm btn-primary" disabled={msgSelectedTemplateIdx == null || msgBatchSending}
                  title={msgSelectedTemplateIdx == null ? 'Select a template first' : 'Emails every selected student who has a real email address on file'}
                  onClick={async () => {
                    setMsgBatchSending(true)
                    const targets = students.filter(s => msgSelectedStudentIds.has(s.id))
                    let sent = 0, skipped = 0
                    for (const s of targets) {
                      const email = s.members?.email && !s.members.email.includes('@kr-centre.placeholder') ? s.members.email : null
                      if (!email) { skipped++; continue }
                      const text = (msgTemplates[msgSelectedTemplateIdx].body || '')
                        .replace(/\{name\}/gi, s.members?.first_name || '')
                        .replace(/\{parent_name\}/gi, s.guardian_name || '')
                      const ok = await sendRealEmail(email, msgTemplates[msgSelectedTemplateIdx].label || 'Message from KR Centre', text, true)
                      if (ok) sent++; else skipped++
                    }
                    setMsgBatchSending(false)
                    alert(`Sent to ${sent} student${sent === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped (no email on file, or send failed)` : ''}`)
                  }}>
                  {msgBatchSending ? 'Sending…' : `✉️ Send to ${msgSelectedStudentIds.size} selected`}
                </button>
              </>
            )}
          </div>

          <div className="card" style={{ overflowX: 'auto' }}>
            <table style={{ minWidth: 700 }}>
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input type="checkbox"
                      checked={sortedMessagesStudents().filter(s => !msgNameSearch.trim() || studentFullName(s).toLowerCase().includes(msgNameSearch.trim().toLowerCase())).length > 0 && sortedMessagesStudents().filter(s => !msgNameSearch.trim() || studentFullName(s).toLowerCase().includes(msgNameSearch.trim().toLowerCase())).every(s => msgSelectedStudentIds.has(s.id))}
                      onChange={e => {
                        const visible = sortedMessagesStudents().filter(s => !msgNameSearch.trim() || studentFullName(s).toLowerCase().includes(msgNameSearch.trim().toLowerCase()))
                        setMsgSelectedStudentIds(prev => {
                          const next = new Set(prev)
                          if (e.target.checked) visible.forEach(s => next.add(s.id))
                          else visible.forEach(s => next.delete(s.id))
                          return next
                        })
                      }} />
                  </th>
                  {[
                    ['student_ref', 'ID'], ['name', 'Name'], ['age', 'Age'], ['house', 'House'],
                    ['grade', 'Grade'],
                  ].map(([col, label]) => (
                    <th key={col} onClick={() => toggleMessagesSort(col)} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>
                      {label}{messagesSortKey === col ? (messagesSortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                    </th>
                  ))}
                  <th style={{ whiteSpace: 'nowrap', position: 'relative' }}>
                    <span onClick={e => { e.stopPropagation(); setMessagesGroupFilterOpen(v => !v) }}
                      style={{ cursor: 'pointer', userSelect: 'none', textDecoration: messagesGroupFilter ? 'underline' : 'none' }}>
                      {messagesGroupFilter ? `Groups: ${{ is_kr: 'KR', is_pts: 'PTs', is_leader: 'Leader', is_coach: 'Coach' }[messagesGroupFilter]}` : 'Groups'}
                    </span>
                    <span onClick={e => { e.stopPropagation(); toggleMessagesSort('groups') }}
                      style={{ marginLeft: 4, fontSize: 9, cursor: 'pointer', padding: '4px 2px' }}>
                      {messagesSortKey === 'groups' ? (messagesSortDir === 'asc' ? '▲' : '▼') : '↕'}
                    </span>
                    {messagesGroupFilterOpen && (
                      <div className="card" onClick={e => e.stopPropagation()}
                        style={{ position: 'absolute', top: '100%', left: 0, zIndex: 25, padding: 6, minWidth: 130, marginTop: 2 }}>
                        <button onClick={() => { setMessagesGroupFilter(''); setMessagesGroupFilterOpen(false) }}
                          style={{ display: 'block', width: '100%', textAlign: 'left', padding: '5px 8px', borderRadius: 6, fontSize: 12, background: !messagesGroupFilter ? 'var(--bg-secondary)' : 'none', border: 'none', cursor: 'pointer', fontWeight: !messagesGroupFilter ? 600 : 400, fontFamily: 'var(--font-sans)', color: 'var(--text)' }}>
                          All groups
                        </button>
                        {[['is_kr', 'KR'], ['is_pts', 'PTs'], ['is_leader', 'Leader'], ['is_coach', 'Coach']].map(([val, label]) => (
                          <button key={val} onClick={() => { setMessagesGroupFilter(val); setMessagesGroupFilterOpen(false) }}
                            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '5px 8px', borderRadius: 6, fontSize: 12, background: messagesGroupFilter === val ? 'var(--bg-secondary)' : 'none', border: 'none', cursor: 'pointer', fontWeight: messagesGroupFilter === val ? 600 : 400, fontFamily: 'var(--font-sans)', color: 'var(--text)' }}>
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </th>
                  <th key="media" onClick={() => toggleMessagesSort('media')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>
                    Media{messagesSortKey === 'media' ? (messagesSortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sortedMessagesStudents().filter(s => !msgNameSearch.trim() || studentFullName(s).toLowerCase().includes(msgNameSearch.trim().toLowerCase())).map(s => (
                  <tr key={s.id}>
                    <td>
                      <input type="checkbox" checked={msgSelectedStudentIds.has(s.id)} onChange={e => {
                        setMsgSelectedStudentIds(prev => {
                          const next = new Set(prev)
                          if (e.target.checked) next.add(s.id); else next.delete(s.id)
                          return next
                        })
                      }} />
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{s.student_ref}</td>
                    <td style={{ fontSize: 13, fontWeight: 500 }}>{studentFullName(s)}</td>
                    <td style={{ fontSize: 13 }}>{studentAge(s) ?? '—'}</td>
                    <td style={{ fontSize: 13 }}>{s.house_name || s.members?.houses?.name || '—'}</td>
                    <td style={{ fontSize: 13 }}>{s.pka_belt || s.krba_level || '—'}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{studentGroupsLabel(s) || '—'}</td>
                    <td>
                      {s.media_restriction && (
                        <span className={`badge ${s.media_restriction === 'Yes' ? 'badge-green' : s.media_restriction === 'Limited' ? 'badge-amber' : s.media_restriction === 'No' ? 'badge-red' : 'badge-gray'}`} style={{ fontSize: 10 }}>
                          {s.media_restriction === 'Yes' ? 'OK' : s.media_restriction === 'Limited' ? 'Limited' : s.media_restriction === 'No' ? '⚠ No' : 'Not asked'}
                        </span>
                      )}
                    </td>
                    <td>
                      <button className="btn btn-sm" style={{ fontSize: 11 }} disabled={msgSelectedTemplateIdx == null}
                        title={msgSelectedTemplateIdx == null ? 'Select a template first' : 'Share this template (text, WhatsApp, email...)'}
                        onClick={() => {
                          const text = (msgTemplates[msgSelectedTemplateIdx].body || '')
                            .replace(/\{name\}/gi, s.members?.first_name || '')
                            .replace(/\{parent_name\}/gi, s.guardian_name || '')
                          shareText(text)
                        }}>📤</button>
                      {(() => {
                        const email = s.members?.email && !s.members.email.includes('@kr-centre.placeholder') ? s.members.email : null
                        if (!email) return null
                        return (
                          <button className="btn btn-sm" style={{ fontSize: 11, marginLeft: 4 }} disabled={msgSelectedTemplateIdx == null}
                            title={msgSelectedTemplateIdx == null ? 'Select a template first' : `Send a real email to ${email}`}
                            onClick={() => {
                              const text = (msgTemplates[msgSelectedTemplateIdx].body || '')
                                .replace(/\{name\}/gi, s.members?.first_name || '')
                                .replace(/\{parent_name\}/gi, s.guardian_name || '')
                              sendRealEmail(email, msgTemplates[msgSelectedTemplateIdx].label || 'Message from KR Centre', text)
                            }}>✉️</button>
                        )
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'email' && (
        <div>
          {emailNote && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 12px', marginBottom: 10, borderRadius: 10, background: '#1D9E7518', border: '1px solid #1D9E7555', fontSize: 14 }}>
              <span>{emailNote}</span>
              <span style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-sm" onClick={() => { setEmailNote(null); setTab('enquiries') }}>Open Enquiries</button>
                <button className="btn btn-sm" onClick={() => setEmailNote(null)}>✕</button>
              </span>
            </div>
          )}
          <div className="card" style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>📧 Email — info@derbykickboxing.org.uk</h2>
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
              <div>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>Inbox connection (IMAP)</p>
                {inboxLoading ? (
                  <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Checking…</span>
                ) : inboxError ? (
                  <span style={{ fontSize: 13, color: '#a32d2d' }}>✕ {inboxError}</span>
                ) : inboxLoaded ? (
                  <span style={{ fontSize: 13, color: '#1D9E75' }}>✓ Connected — {inboxMessages.length} recent message{inboxMessages.length === 1 ? '' : 's'}</span>
                ) : (
                  <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Not checked yet</span>
                )}
              </div>
              <div>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>Sending (SMTP)</p>
                <button className="btn btn-sm" onClick={sendTestEmail} disabled={testEmailStatus === 'sending'}>
                  {testEmailStatus === 'sending' ? 'Sending…' : '📤 Send test email'}
                </button>
                {testEmailStatus === 'sent' && <span style={{ fontSize: 13, color: '#1D9E75', marginLeft: 8 }}>✓ Sent — check the inbox below</span>}
                {testEmailStatus === 'error' && <span style={{ fontSize: 13, color: '#a32d2d', marginLeft: 8 }}>✕ Failed to send</span>}
              </div>
              <button className="btn btn-sm" onClick={() => loadInbox()} disabled={inboxLoading} style={{ alignSelf: 'flex-end', marginLeft: 'auto' }}>
                ↻ Refresh inbox
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            {['INBOX', 'Contacted', 'Notes'].map(f => (
              <button key={f} className={emailFolder === f ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => switchEmailFolder(f)}>
                {f === 'INBOX' ? '📥 Inbox' : f}
              </button>
            ))}
            {emailFolder === 'INBOX' && (
              <button className="btn btn-sm" disabled={autoChecking} title="Website enquiry-form and booking emails go to Enquiries by themselves every 15 minutes -- this does it now"
                onClick={async () => {
                  setAutoChecking(true)
                  try {
                    const { data: sd } = await supabase.auth.getSession()
                    const res = await fetch('/.netlify/functions/auto-email-enquiries-now', { method: 'POST', headers: { Authorization: `Bearer ${sd?.session?.access_token}` } })
                    const r = await res.json().catch(() => ({}))
                    if (!res.ok) throw new Error(r.error || res.statusText)
                    const moved = (r.added || 0) + (r.updated || 0)
                    alert(moved ? `✓ ${r.added || 0} added to Enquiries${r.updated ? `, ${r.updated} already there (updated)` : ''}.${r.failed ? `\n${r.failed} couldn't be done and stay in the Inbox.` : ''}`
                      : `No website enquiry-form or booking emails in the Inbox.${r.failed ? `\n${r.failed} couldn't be read.` : ''}\n\nOther emails stay here for you to deal with.`)
                    loadInbox('INBOX'); if (enquiriesLoaded) loadEnquiries()
                  } catch (e) { alert('Check failed: ' + e.message) }
                  setAutoChecking(false)
                }}>{autoChecking ? 'Checking…' : '⚡ Check website emails now'}</button>
            )}
          </div>

          <div className="card" style={{ padding: 0 }}>
            {inboxLoading ? (
              <div className="loading">Loading inbox…</div>
            ) : inboxError ? (
              <p style={{ fontSize: 13, color: 'var(--text-tertiary)', padding: 20, textAlign: 'center' }}>
                Couldn't load the inbox — see the error above. This usually means CLUB_EMAIL_PASSWORD isn't set correctly in Netlify's environment variables yet.
              </p>
            ) : inboxMessages.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-tertiary)', padding: 20, textAlign: 'center' }}>No messages found.</p>
            ) : (
              inboxMessages.map(m => (
                pendingDeleteUids.has(m.uid) ? (
                  <div key={m.uid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '14px 16px', minHeight: 64, borderTop: '1px solid var(--border)', background: 'var(--bg-secondary)' }}>
                    <span style={{ fontSize: 14, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>Deleted "{m.subject}"</span>
                    <button className="btn btn-sm" style={{ flexShrink: 0 }} onClick={() => undoDeleteEmail(m.uid)}>↺ Undo</button>
                  </div>
                ) : pendingMoveUids.has(m.uid) ? (
                  <div key={m.uid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '14px 16px', minHeight: 64, borderTop: '1px solid var(--border)', background: 'var(--bg-secondary)' }}>
                    <span style={{ fontSize: 14, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>Moved "{m.subject}" to Notes</span>
                    <button className="btn btn-sm" style={{ flexShrink: 0 }} onClick={() => undoMoveToNotes(m.uid)}>↺ Undo</button>
                  </div>
                ) : pendingContactUids.has(m.uid) ? (
                  <div key={m.uid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '14px 16px', minHeight: 64, borderTop: '1px solid var(--border)', background: 'var(--bg-secondary)' }}>
                    <span style={{ fontSize: 14, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>Sending {previewOf(m)?.name || m.fromName || m.from} to Enquiries…</span>
                    <button className="btn btn-sm btn-primary" style={{ flexShrink: 0 }} onClick={() => undoMarkContacted(m.uid)}>↺ Undo ({undoSecs(m.uid)}s)</button>
                  </div>
                ) : (
                  <div key={m.uid} className="email-row" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', minHeight: 64, borderTop: '1px solid var(--border)', background: addedToEnquiriesUids.has(m.uid) ? '#1D9E7518' : undefined }}>
                    <div className="email-row-btns" style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
                      {emailFolder === 'INBOX' && (
                        <button className="btn btn-sm" title="Send to Enquiries (as a new enquiry) -- 8 seconds to undo" onClick={() => markContactedForMessage(m)}>➕ Enquiries</button>
                      )}
                      {emailFolder !== 'INBOX' && (
                        <button className="btn btn-sm" title="Add to Enquiries" disabled={addedToEnquiriesUids.has(m.uid)}
                          style={addedToEnquiriesUids.has(m.uid) ? { color: '#1D9E75', borderColor: '#1D9E75' } : undefined}
                          onClick={() => addToEnquiries(m)}>{addedToEnquiriesUids.has(m.uid) ? '✓ Added' : '✓ Enquiries'}</button>
                      )}
                      {emailFolder !== 'INBOX' && (
                        <button className="btn btn-sm" title="Move to Inbox" onClick={() => moveMessageToFolderWithUndo(m, 'INBOX')}>📥</button>
                      )}
                      {emailFolder !== 'Notes' && (
                        <button className="btn btn-sm" title="Move to Notes folder" onClick={() => moveMessageToFolderWithUndo(m, 'Notes')}>📝</button>
                      )}
                      {emailFolder !== 'Contacted' && (
                        <button className="btn btn-sm" title="Move to Contacted folder" onClick={() => moveMessageToFolderWithUndo(m, 'Contacted')}>📇</button>
                      )}
                      <button className="btn btn-sm" style={{ color: '#E24B4A' }} title="Delete" onClick={() => deleteEmailWithUndo(m)}>🗑️</button>
                    </div>
                    <div className="email-row-main" onClick={() => openInboxMessage(m.uid)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, cursor: 'pointer' }}>
                      <div style={{ minWidth: 0, overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          {!m.seen && <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#378ADD', flexShrink: 0 }} />}
                          {m.flagged && <span style={{ fontSize: 14, flexShrink: 0 }}>⭐</span>}
                          <span style={{ fontSize: 15, fontWeight: m.seen ? 400 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                            {m.fromName || m.from}{' '}
                            <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--text-tertiary)' }}>{m.from}</span>
                          </span>
                        </div>
                        <div style={{ fontSize: 15, fontWeight: m.seen ? 400 : 600, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.subject}</div>
                        {previewOf(m) && (previewOf(m).name || previewOf(m).phone) && (
                          <div style={{ fontSize: 13, marginTop: 3, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {previewOf(m).name && <>👤 {previewOf(m).name}</>}
                            {previewOf(m).phone && <> · 📞 <a href={`tel:${previewOf(m).phone}`} onClick={e => e.stopPropagation()} style={{ color: '#378ADD' }}>{previewOf(m).phone}</a></>}
                          </div>
                        )}
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--text-tertiary)', flexShrink: 0 }}>
                        {m.date ? new Date(m.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}
                      </span>
                    </div>
                  </div>
                )
              ))
            )}
          </div>

          {/* Message detail / reply modal */}
          {openMessage && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
              onClick={() => { setOpenMessage(null); setReplyDraft(null) }}>
              <div className="card" style={{ width: '100%', maxWidth: 560, maxHeight: 'calc(var(--kc-vh, 1vh) * 85)', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
                {/* Top toolbar -- navigation, star, close. Always visible, even
                    while loading, so switching messages doesn't feel like it
                    resets the modal each time. */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button className="btn btn-sm" title="Previous message" disabled={inboxMessages.findIndex(m => m.uid === openMessage.uid) <= 0} onClick={() => goToAdjacentMessage(-1)}>⬅️</button>
                    <button className="btn btn-sm" title="Next message" disabled={inboxMessages.findIndex(m => m.uid === openMessage.uid) === inboxMessages.length - 1} onClick={() => goToAdjacentMessage(1)}>➡️</button>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {!openMessageLoading && !openMessageError && (
                      <button className="btn btn-sm" title={openMessage.flagged ? 'Unstar' : 'Star'} onClick={toggleStarOpenMessage}>{openMessage.flagged ? '⭐' : '☆'}</button>
                    )}
                    <button className="btn btn-sm" title="Close" onClick={() => { setOpenMessage(null); setReplyDraft(null) }}>✕</button>
                  </div>
                </div>

                {openMessageLoading ? (
                  <div className="loading">Loading message…</div>
                ) : openMessageError ? (
                  <p style={{ fontSize: 13, color: '#a32d2d' }}>Couldn't load this message: {openMessageError}</p>
                ) : (
                  <>
                    <div style={{ marginBottom: 12 }}>
                      <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{openMessage.subject}</h3>
                      <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        From {openMessage.fromName ? `${openMessage.fromName} <${openMessage.from}>` : openMessage.from}
                        {openMessage.date && ` · ${new Date(openMessage.date).toLocaleString('en-GB')}`}
                      </p>
                    </div>
                    <div style={{ overflowY: 'auto', flex: 1, marginBottom: 14, whiteSpace: 'pre-line', fontSize: 13, lineHeight: 1.5, padding: '10px 12px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius)' }}>
                      {openMessage.body}
                    </div>

                    {!replyDraft && (() => {
                      const phone = extractPhoneNumber(openMessage.body) || extractPhoneNumber(openMessage.subject)
                      const isMobile = phone && /^(?:\+447|07)/.test(phone)
                      return (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                          <button className="btn btn-sm btn-primary" onClick={() => setReplyDraft({
                            to: openMessage.from, subject: openMessage.subject?.toLowerCase().startsWith('re:') ? openMessage.subject : `Re: ${openMessage.subject}`,
                            body: `\n\n---\nOn ${openMessage.date ? new Date(openMessage.date).toLocaleString('en-GB') : ''}, ${openMessage.fromName || openMessage.from} wrote:\n${openMessage.body}`,
                          })}>↩️ Reply</button>
                          {phone && <a className="btn btn-sm" href={`tel:${phone}`}>📞 Call {phone}</a>}
                          {phone && <a className="btn btn-sm" href={`https://wa.me/${phone.replace(/[^0-9]/g, '').replace(/^0/, '44')}`} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
                          {phone && isMobile && <a className="btn btn-sm" href={`sms:${phone}`}>💬 Text {phone}</a>}
                          {emailFolder === 'INBOX' && (
                            <button className="btn btn-sm" onClick={markMessageContacted}>➕ Send to Enquiries</button>
                          )}
                          {emailFolder !== 'INBOX' && (
                            <button className="btn btn-sm" onClick={() => { addToEnquiries(openMessage); setOpenMessage(null) }}>✓ Add to Enquiries</button>
                          )}
                          {emailFolder !== 'INBOX' && (
                            <button className="btn btn-sm" onClick={() => { moveMessageToFolderWithUndo(openMessage, 'INBOX'); setOpenMessage(null) }}>📥 Move to Inbox</button>
                          )}
                          {emailFolder !== 'Notes' && (
                            <button className="btn btn-sm" onClick={() => { moveMessageToFolderWithUndo(openMessage, 'Notes'); setOpenMessage(null) }}>📝 Move to Notes</button>
                          )}
                          {emailFolder !== 'Contacted' && (
                            <button className="btn btn-sm" onClick={() => { moveMessageToFolderWithUndo(openMessage, 'Contacted'); setOpenMessage(null) }}>📇 Move to Contacted</button>
                          )}
                          <button className="btn btn-sm" style={{ color: '#E24B4A' }} onClick={deleteOpenMessage}>🗑️ Delete</button>
                        </div>
                      )
                    })()}

                    {replyDraft && (
                      <div>
                        <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 6 }}>Replying to {replyDraft.to}</p>
                        <textarea value={replyDraft.body} onChange={e => setReplyDraft(d => ({ ...d, body: e.target.value }))}
                          rows={6} style={{ width: '100%', fontSize: 14, padding: '10px 12px', marginBottom: 10, resize: 'vertical' }} />
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button className="btn btn-primary" disabled={replySending || !replyDraft.body.trim()} onClick={sendReply}>
                            {replySending ? 'Sending…' : '✉️ Send reply'}
                          </button>
                          <button className="btn" onClick={() => setReplyDraft(null)}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'courses' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Courses, gradings, and seminars — also shown on the club calendar.
            </p>
            {isAdmin && <button className="btn btn-primary btn-sm" onClick={() => startEditCourse(null)}>+ Add notice</button>}
            <button className="btn btn-sm" onClick={() => exportToExcel(courses.map(c => ({
              Title: c.title, Description: c.description || '', 'Start date': c.start_date, 'End date': c.end_date || '',
              Location: c.location || '', Price: c.price || '',
            })), 'notices')}>⬇️ Export</button>
          </div>

          {courses.length === 0 ? (
            <div className="empty-state"><h3>No courses yet</h3><p>Add your first course to get started</p></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {courses.map(c => {
                const isOpen = expandedCourseId === c.id
                const isPast = c.start_date < new Date().toISOString().split('T')[0]
                const daysUntil = Math.round((new Date(c.start_date + 'T00:00:00') - new Date(new Date().toISOString().split('T')[0] + 'T00:00:00')) / (24 * 60 * 60 * 1000))
                const untilLabel = isPast ? null : daysUntil === 0 ? 'Today' : daysUntil < 7 ? `${daysUntil} day${daysUntil === 1 ? '' : 's'} away` : `${Math.floor(daysUntil / 7)} week${Math.floor(daysUntil / 7) === 1 ? '' : 's'}${daysUntil % 7 ? ` ${daysUntil % 7} day${daysUntil % 7 === 1 ? '' : 's'}` : ''} away`
                return (
                  <div key={c.id} className="card" style={{ padding: 0, opacity: isPast ? 0.6 : 1 }}>
                    <button onClick={() => { const next = isOpen ? null : c.id; setExpandedCourseId(next); if (next) loadCourseInterest(next) }}
                      style={{ width: '100%', textAlign: 'left', display: 'flex', gap: 12, padding: 12, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-sans)' }}>
                      {c.poster_url ? (
                        <img src={c.poster_url} alt="" style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: 56, height: 56, borderRadius: 8, background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>🎓</div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{c.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {new Date(c.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                          {c.end_date ? ` – ${new Date(c.end_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}
                          {c.location ? ` · ${c.location}` : ''}
                        </div>
                        {untilLabel && <div style={{ fontSize: 11, color: '#378ADD', fontWeight: 600, marginTop: 2 }}>{untilLabel}</div>}
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--text-tertiary)', alignSelf: 'center' }}>{isOpen ? '▲' : '▼'}</span>
                    </button>
                    {isOpen && (
                      <div style={{ padding: '0 12px 12px' }}>
                        {c.poster_url && (
                          <div style={{ marginBottom: 10 }}>
                            <img src={c.poster_url} alt="" style={{ width: '100%', maxWidth: 320, borderRadius: 8, marginBottom: 6, display: 'block' }} />
                            {isAdmin && (
                              <button className="btn btn-sm" onClick={() => downloadPosterImage(c)} title="Downloads the original file, full quality, for editing/updating">
                                ⬇️ Download image
                              </button>
                            )}
                          </div>
                        )}
                        {c.description && <p style={{ fontSize: 13, whiteSpace: 'pre-line', marginBottom: 10 }}>{c.description}</p>}
                        {c.price && <p style={{ fontSize: 13, marginBottom: 10 }}><strong>Price:</strong> {c.price}</p>}
                        {isAdmin && (
                          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                            <button className="btn btn-sm" onClick={() => startEditCourse(c)}>Edit</button>
                            <button className="btn btn-sm" onClick={() => deleteCourse(c.id)} style={{ color: '#E24B4A' }}>Delete</button>
                          </div>
                        )}

                        {isAdmin && (() => {
                          const interestUrl = `${window.location.origin}/course-interest?course_id=${c.id}`
                          const posterLine = c.poster_url ? `\n${c.poster_url}` : ''
                          const messageBody = `${c.message_text || `Check out our upcoming course: ${c.title}`}${posterLine}\n\nExpress your interest here: ${interestUrl}`
                          const encodedBody = encodeURIComponent(messageBody)
                          const hasNativeFileShare = typeof navigator !== 'undefined' && !!navigator.canShare
                          return (
                            <div className="card" style={{ background: 'var(--bg-secondary)', marginBottom: 14 }}>
                              <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>📢 Send details</p>
                              {c.poster_url && (
                                <>
                                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                                    {hasNativeFileShare && (
                                      <button className="btn btn-sm btn-primary" style={{ flex: 1, justifyContent: 'center' }}
                                        onClick={() => sharePosterFile(c)}>
                                        🖼️ Send poster image
                                      </button>
                                    )}
                                    <button className="btn btn-sm" style={{ flex: 1, justifyContent: 'center' }} title="Share the poster with a print request (50 × A5, 10 × A4)"
                                      onClick={() => sendPosterToPrinters(c)}>
                                      🖨️ Send to printers
                                    </button>
                                  </div>
                                  <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 10 }}>
                                    {hasNativeFileShare ? "Send poster image attaches the actual picture via your phone's share menu. " : ''}Send to printers shares the poster with the print request (50 in A5, 10 in A4), also copied so you can paste it.
                                  </p>
                                </>
                              )}
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                                <a className="btn btn-sm" href={`mailto:?subject=${encodeURIComponent(c.title)}&body=${encodedBody}`}>✉️ Email</a>
                                <a className="btn btn-sm" href={`sms:?body=${encodedBody}`}>📱 Text</a>
                                <a className="btn btn-sm" href={`https://wa.me/?text=${encodedBody}`} target="_blank" rel="noreferrer">💬 WhatsApp</a>
                                <button className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(interestUrl); alert('Interest form link copied!') }}>🔗 Copy interest link</button>
                              </div>
                              <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                                These send the saved message plus a link to the poster (not the image itself — text links can't attach files) and a link to the expression of interest form. Edit the course to change the message.
                              </p>
                            </div>
                          )
                        })()}

                        {isAdmin && <NoticeTargetedSend notice={c} students={students} sendRealEmail={sendRealEmail} studentFullName={studentFullName} />}

                        {isAdmin && (
                          <div>
                            <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
                              📋 Expressions of interest {courseInterest[c.id] ? `(${courseInterest[c.id].length})` : ''}
                            </p>
                            {loadingInterestFor === c.id ? (
                              <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Loading…</p>
                            ) : !courseInterest[c.id] || courseInterest[c.id].length === 0 ? (
                              <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No responses yet — share the interest link above.</p>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {courseInterest[c.id].map(r => (
                                  <div key={r.id} style={{
                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
                                    padding: '8px 10px', borderRadius: 'var(--radius)',
                                    background: r.status === 'confirmed' ? '#1D9E7512' : 'var(--bg-secondary)',
                                  }}>
                                    <span style={{ minWidth: 0 }}>
                                      <span style={{ fontSize: 13, fontWeight: 600 }}>{r.name}</span>
                                      <span style={{ fontSize: 11, color: 'var(--text-tertiary)', marginLeft: 8 }}>
                                        {r.email || r.phone || ''}
                                      </span>
                                      <span style={{ display: 'block', fontSize: 11, marginTop: 2 }}>
                                        {r.attendanceCount === null ? (
                                          <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>Not an existing student</span>
                                        ) : (
                                          <span style={{ color: r.attendanceCount === 0 ? '#E24B4A' : 'var(--text-secondary)' }}>
                                            {r.attendanceCount} session{r.attendanceCount === 1 ? '' : 's'} in the last 3 months
                                          </span>
                                        )}
                                      </span>
                                      {r.notes && <span style={{ display: 'block', fontSize: 11, color: 'var(--text-secondary)' }}>{r.notes}</span>}
                                    </span>
                                    {r.status === 'confirmed' ? (
                                      <span style={{ fontSize: 11, fontWeight: 600, color: '#1D9E75', flexShrink: 0 }}>✓ Confirmed</span>
                                    ) : (
                                      <button className="btn btn-sm" style={{ flexShrink: 0 }} onClick={() => confirmAttendance(r.id, c.id)}>Confirm place</button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {editingCourse !== null && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
              onClick={() => setEditingCourse(null)}>
              <div className="card" style={{ width: '100%', maxWidth: 420, maxHeight: 'calc(var(--kc-vh, 1vh) * 90)', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>{editingCourse?.id ? 'Edit notice' : 'Add notice'}</h3>

                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Title</label>
                <input value={courseForm.title} onChange={e => setCourseForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Kickboxing Level 1 Grading" style={{ width: '100%', marginBottom: 10 }} />

                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Poster</label>
                {courseForm.poster_url && (
                  <div style={{ marginBottom: 8 }}>
                    <img src={courseForm.poster_url} alt="" style={{ width: 120, borderRadius: 8, marginBottom: 6, display: 'block' }} />
                    <button className="btn btn-sm" onClick={() => downloadPosterImage({ title: courseForm.title || 'course', poster_url: courseForm.poster_url })} title="Downloads the original file, full quality, for editing/updating">
                      ⬇️ Download image
                    </button>
                  </div>
                )}
                <input type="file" accept="image/*" style={{ marginBottom: 10 }} disabled={uploadingPoster}
                  onChange={e => { const f = e.target.files?.[0]; if (f) uploadCoursePoster(f) }} />
                {uploadingPoster && <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Uploading…</p>}

                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Start date</label>
                    <input type="date" value={courseForm.start_date} onChange={e => setCourseForm(f => ({ ...f, start_date: e.target.value }))} style={{ width: '100%' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>End date (optional)</label>
                    <input type="date" value={courseForm.end_date} onChange={e => setCourseForm(f => ({ ...f, end_date: e.target.value }))} style={{ width: '100%' }} />
                  </div>
                </div>

                {!editingCourse?.id && (
                  <div style={{ marginBottom: 10 }}>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Repeat</label>
                    <select value={courseForm.repeat_type} onChange={e => setCourseForm(f => ({ ...f, repeat_type: e.target.value }))} style={{ width: '100%', marginBottom: courseForm.repeat_type !== 'none' ? 8 : 0 }}>
                      <option value="none">Doesn't repeat</option>
                      <option value="daily">Every day</option>
                      <option value="weekly">Every week (same day)</option>
                      <option value="monthly">Every month (same date)</option>
                      <option value="yearly">Every year (same date)</option>
                    </select>
                    {courseForm.repeat_type !== 'none' && (
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Ends</label>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                            <input type="radio" checked={courseForm.repeat_ends === 'count'} onChange={() => setCourseForm(f => ({ ...f, repeat_ends: 'count' }))} />
                            After
                          </label>
                          <input type="number" min="2" max="260" value={courseForm.repeat_count} disabled={courseForm.repeat_ends !== 'count'}
                            onChange={e => setCourseForm(f => ({ ...f, repeat_count: Number(e.target.value), repeat_ends: 'count' }))} style={{ width: 70 }} />
                          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>occurrences</span>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                            <input type="radio" checked={courseForm.repeat_ends === 'until'} onChange={() => setCourseForm(f => ({ ...f, repeat_ends: 'until' }))} />
                            On
                          </label>
                          <input type="date" value={courseForm.repeat_until} disabled={courseForm.repeat_ends !== 'until'}
                            onChange={e => setCourseForm(f => ({ ...f, repeat_until: e.target.value, repeat_ends: 'until' }))} style={{ flex: 1 }} />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Location</label>
                <input value={courseForm.location} onChange={e => setCourseForm(f => ({ ...f, location: e.target.value }))}
                  placeholder="e.g. KR Centre" style={{ width: '100%', marginBottom: 10 }} />

                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Price</label>
                <input value={courseForm.price} onChange={e => setCourseForm(f => ({ ...f, price: e.target.value }))}
                  placeholder="e.g. £25" style={{ width: '100%', marginBottom: 10 }} />

                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Description</label>
                <textarea value={courseForm.description} onChange={e => setCourseForm(f => ({ ...f, description: e.target.value }))}
                  rows={4} style={{ width: '100%', marginBottom: 14, resize: 'vertical' }} />

                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Message to send (email/text/WhatsApp)</label>
                <textarea value={courseForm.message_text} onChange={e => setCourseForm(f => ({ ...f, message_text: e.target.value }))}
                  rows={4} placeholder="e.g. Places still available for our upcoming grading — let us know if you're interested!"
                  style={{ width: '100%', marginBottom: 14, resize: 'vertical' }} />

                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary" disabled={savingCourse} onClick={saveCourse}>{savingCourse ? 'Saving…' : 'Save'}</button>
                  <button className="btn" onClick={() => setEditingCourse(null)}>Cancel</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {addingNoteForStudent && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
          onClick={() => setAddingNoteForStudent(null)}>
          <div className="card" style={{ width: '100%', maxWidth: 480, maxHeight: 'calc(var(--kc-vh, 1vh) * 85)', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>📝 Notes for {studentFullName(addingNoteForStudent)}</h3>
            {(athleteNotesByStudent[addingNoteForStudent.id] || []).length > 0 && (
              <div style={{ overflowY: 'auto', marginBottom: 12, paddingRight: 4 }}>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Previous notes</p>
                {athleteNotesByStudent[addingNoteForStudent.id].map(n => (
                  <div key={n.id} style={{ padding: '8px 0', borderTop: '1px solid var(--border)' }}>
                    <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>
                      {new Date(n.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} at {new Date(n.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <p style={{ fontSize: 13, margin: '2px 0 0', whiteSpace: 'pre-line' }}>{n.note_text}</p>
                  </div>
                ))}
              </div>
            )}
            <textarea value={quickNoteDraft} onChange={e => setQuickNoteDraft(e.target.value)} rows={7} autoFocus
              placeholder="e.g. Spoke to parent, payment coming next week…"
              style={{ width: '100%', fontSize: 15, padding: '10px 12px', marginBottom: 12, resize: 'vertical' }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" disabled={!quickNoteDraft.trim() || savingQuickNote} onClick={saveQuickNote}>
                {savingQuickNote ? 'Saving…' : 'Save note'}
              </button>
              <button className="btn" onClick={() => setAddingNoteForStudent(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
