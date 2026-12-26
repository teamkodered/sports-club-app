import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import { matchesSearch } from '../../lib/searchMatch.js'
import * as XLSXModule from 'xlsx'
const XLSX = XLSXModule.utils ? XLSXModule : XLSXModule.default

// 📌 Notices (courses, gradings, seminars) -- moved from CRM to the Calendar page. Everything as it was:
// add / edit / repeat / poster / share / print / interest list / targeted send.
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
export function NoticeTargetedSend({ notice, students, sendRealEmail, studentFullName, nowOnly }) {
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
    if (nowOnly && !confirm(`Email this to ${ids.length} ${ids.length === 1 ? 'person' : 'people'} now?`)) return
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
        {(nowOnly ? [['now', 'Send now']] : [['now', 'Send now'], ['schedule', 'Schedule'], ['recurring', 'Repeat to this list']]).map(([val, label]) => (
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

export default function NoticesPanel() {
  const { isAdmin } = useAuth()
  const [courses, setCourses] = useState([])
  const [coursesLoaded, setCoursesLoaded] = useState(false)
  const [editingCourse, setEditingCourse] = useState(null) // {} for new, or the course object
  const [courseForm, setCourseForm] = useState({ title: '', description: '', poster_url: '', start_date: '', end_date: '', location: '', price: '', message_text: '', repeat_type: 'none', repeat_count: 8, repeat_ends: 'count', repeat_until: '' })
  const [courseInterest, setCourseInterest] = useState({}) // course_id -> array of responses
  const [loadingInterestFor, setLoadingInterestFor] = useState(null)
  const [savingCourse, setSavingCourse] = useState(false)
  const [uploadingPoster, setUploadingPoster] = useState(false)
  const [expandedCourseId, setExpandedCourseId] = useState(null)
  const [students, setStudents] = useState([])   // for the targeted send (admins)
  useEffect(() => { loadCourses() }, [])
  useEffect(() => {
    if (!isAdmin) return
    supabase.from('students').select('*, members!inner(*)').eq('members.status', 'active').then(({ data }) => setStudents(data || []))
  }, [isAdmin])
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

  function studentFullName(s) {
    return `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()
  }
  function exportToExcel(rows, filename) {
    if (!rows || rows.length === 0) { alert('Nothing to export yet.'); return }
    const sheet = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, sheet, 'Export')
    XLSX.writeFile(wb, `${filename}_${new Date().toISOString().split('T')[0]}.xlsx`)
  }
  async function sendRealEmail(to, subject, text, silent = false, imageDataUrl = null, imageFilename = null) {
    if (!to) { if (!silent) alert('No email address on file for this person.'); return false }
    if (!text || !text.trim()) { if (!silent) alert('This message is empty — add some text first.'); return false }
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const res = await fetch('/.netlify/functions/send-email', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionData?.session?.access_token}` },
        body: JSON.stringify({ to, subject, text, imageDataUrl, imageFilename }),
      })
      const result = await res.json()
      if (!res.ok || result.error) { if (!silent) alert('Could not send email: ' + (result.error || res.statusText)); return false }
      return true
    } catch (e) { if (!silent) alert('Could not send email: ' + e.message); return false }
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

  return (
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
  )
}
