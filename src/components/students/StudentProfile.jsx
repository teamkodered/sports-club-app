import { useState, useEffect, useRef } from 'react'
import KcIcon from '../shared/KcIcon.jsx'
import { useNavigate, useLocation } from 'react-router-dom'
import { useBackableTab } from '../../hooks/useBackableTab.js'
import { uploadMemberDoc, openMemberDoc } from '../../lib/memberDocs.js'
import AppInviteButton from '../parent/AppInviteButton.jsx'
import CreateLogin from '../shared/CreateLogin.jsx'
import StudentHolidays from './StudentHolidays.jsx'
import MembershipFormView from '../shared/MembershipFormView.jsx'
import { printMembershipForm } from '../../lib/printForm.jsx'
import { useAuth } from '../../hooks/useAuth.jsx'
import { supabase } from '../../lib/supabase.js'
import { assignmentActiveOn, isPastAssignment, isFutureAssignment, askAssignmentDates, insertAssignment, endAssignment, setAssignmentDates, todayISO, fmtDMY, sortByDayTime } from '../../lib/classAssignments.jsx'

const HOUSE_COLOURS = { Phoenix: '#e24b4a', Titan: '#378add', Viper: '#1d9e75', Storm: '#ef9f27' }

// classPoints: on a register, the points given in that class -- shows 'Class pts' (tap for the list) instead of house points
export default function StudentProfile({ student, onClose, isAdmin, embedded = false, swipeTabs = false, omitTabs = [], onSwipeBeforeFirst, hideIdentity = false, classPoints = null }) {
  const [showClassPts, setShowClassPts] = useState(false)
  const { isStaff: kcStaff, isAdmin: kcAdmin } = useAuth()
  // Does this person already have a login? (decides "Create login" vs "Reset password")
  const [hasLogin, setHasLogin] = useState(null)
  const location = useLocation()
  const navigate = useNavigate()
  const [tab, setTab] = useBackableTab('profile')
  const visibleTabs = ['profile', 'contact', 'points', 'grading'].filter(t => !omitTabs.includes(t))
  const tabSwipe = useRef(null)
  const [pointTypes, setPointTypes] = useState([])
  const [pointsLog, setPointsLog] = useState([])
  const [awardForm, setAwardForm] = useState({ point_type: '', scope: 'both', note: '' })
  const [awarding, setAwarding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({})
  const [belts, setBelts] = useState([])
  const [houses, setHouses] = useState([])
  const [saving, setSaving] = useState(false)
  const [localStudent, setLocalStudent] = useState(student)
  // The member's id: from the joined members row when present, otherwise the student's
  // member_id column (some callers -- e.g. the register -- load members without its id,
  // which made the membership form look missing).
  const memberId = localStudent?.members?.id || localStudent?.member_id || null
  const [assignedClasses, setAssignedClasses] = useState([])
  const [allClasses, setAllClasses] = useState([])
  const [addingClass, setAddingClass] = useState(false)
  const [addClassSelection, setAddClassSelection] = useState('')
  const [savingClassAdd, setSavingClassAdd] = useState(false)
  const [showMembershipForm, setShowMembershipForm] = useState(false)
  const [membershipForm, setMembershipForm] = useState(null)
  const [membershipFormLoading, setMembershipFormLoading] = useState(false)
  const [uploadingMembershipDoc, setUploadingMembershipDoc] = useState(false)

  async function openMembershipForm() {
    setShowMembershipForm(true)
    if (membershipForm || !memberId) return
    setMembershipFormLoading(true)
    // Fetches every row for this member rather than picking one via a
    // database-level ORDER BY -- a student can genuinely end up with
    // more than one row (e.g. one holding the original structured
    // submission, another created separately just to hold an attached
    // scan), and sorting by submitted_at is unreliable once any row
    // has a null value there, which is exactly what caused a student
    // with a newly-attached scan to still show "no form on file": the
    // wrong row (or neither) got picked. Prefers whichever row
    // actually has a document attached, since that's the most
    // recently-added, most complete one to show.
    const { data } = await supabase.from('membership_forms').select('*').eq('member_id', memberId)
    // the current form = the newest one not superseded by an updated form (updated forms win)
    const current = (data || []).filter(f => !f.superseded_at).sort((a, b) => String(b.submitted_at || '').localeCompare(String(a.submitted_at || '')))
    const best = current.find(f => f.updated_via_request) || current.find(f => f.document_url) || current[0] || (data || []).find(f => f.document_url) || (data || [])[0] || null
    setMembershipForm(best)
    setMembershipFormLoading(false)
  }

  // 📝 one-use link (14 days) for the parent / member to correct + re-sign the form on file; it saves onto
  // THIS record (start date, history, grade etc. untouched)
  async function requestUpdatedForm() {
    const age = student.members?.date_of_birth ? Math.floor((Date.now() - new Date(student.members.date_of_birth)) / (365.25 * 864e5)) : null
    const formType = student.discipline === 'KRBA' ? 'krba' : age != null && age >= 18 ? 'pka_adult' : 'pka_child'
    if (formType !== 'pka_child') return alert('Updated forms work for the PKA child form for now -- adult and KRBA forms are coming next.')
    const { data: { user } } = await supabase.auth.getUser()
    const { data, error } = await supabase.from('form_update_requests').insert({ member_id: student.member_id || student.members?.id, student_id: student.id, form_type: formType, created_by: user?.id }).select('token').single()
    if (error) return alert('Could not make the link: ' + error.message + (/form_update_requests/.test(error.message) ? ' (run supabase_form_update_requests.sql)' : ''))
    const link = `${window.location.origin}/join-pka-child?update=${data.token}`
    const name = `${student.members?.first_name || ''} ${student.members?.last_name || ''}`.trim()
    const text = `Hi, please could you check and update ${name}'s KR membership form (it only takes a couple of minutes, and nothing else changes): ${link}`
    try { await navigator.clipboard.writeText(text) } catch { /* */ }
    if (confirm(`Link made for ${name} (valid 14 days) and copied:\n\n${link}\n\nOpen WhatsApp to send it?`)) window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
  }

  // Attaches a scanned/photographed copy of the actual original form
  // (e.g. downloaded from wherever it was originally kept, like an old
  // Google Drive folder) to this student's record. If there's no
  // membership_forms row at all yet, this creates a minimal one just
  // to hold the document, rather than requiring a full structured
  // record to exist first -- some students may only ever have the
  // scanned original, with no separately-captured structured data.
  async function uploadMembershipDocument(file) {
    if (!memberId) return
    setUploadingMembershipDoc(true)
    try {
      // Sanitized the same way as the bulk-upload tool -- a raw
      // filename with spaces/parentheses/punctuation (e.g. "P.K.A
      // Membership Application for (De-Reece Williams).pdf") can
      // produce an invalid storage key and silently throw, rather
      // than returning a normal {error}, which is exactly the kind of
      // failure the try/catch below is now here to actually catch and
      // show, instead of failing with nothing visible to the user at
      // all.
      // Private storage: the document opens only for people allowed to see this member
      let docRef
      try { docRef = await uploadMemberDoc(memberId, file) }
      catch (uploadErr) { alert('Error uploading document: ' + uploadErr.message + (/bucket/i.test(uploadErr.message || '') ? '\n\n(Has supabase_private_membership_docs.sql been run?)' : '')); setUploadingMembershipDoc(false); return }
      const urlData = { publicUrl: docRef }
      if (membershipForm?.id) {
        // .select() after an update returns the actual updated row(s) --
        // an empty array here means the update genuinely matched zero
        // rows (e.g. a missing RLS update policy silently blocking it),
        // which Postgres/Supabase does NOT treat as an error by default.
        // Checking only for `error` previously meant this could silently
        // "succeed" while nothing was actually ever saved.
        const { data: updated, error } = await supabase.from('membership_forms').update({ document_url: urlData.publicUrl }).eq('id', membershipForm.id).select()
        if (error) { alert('Error saving document link: ' + error.message); setUploadingMembershipDoc(false); return }
        if (!updated || updated.length === 0) { alert('The document uploaded, but saving the link failed silently (matched 0 rows) -- likely a missing update permission. Please tell your admin.'); setUploadingMembershipDoc(false); return }
        setMembershipForm(f => ({ ...f, document_url: urlData.publicUrl }))
      } else {
        // form_type has a not-null CHECK constraint restricted to
        // 'pka_child' / 'pka_adult' / 'krba' -- 'unknown' isn't a
        // valid value at all, which is exactly what caused this to
        // fail. Best-guesses the correct one from the student's own
        // discipline and age, since a scanned file alone doesn't
        // carry this information the way a proper structured
        // submission would.
        const dob = localStudent.members?.date_of_birth
        const age = dob ? Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000)) : null
        const formType = localStudent.discipline === 'KRBA' ? 'krba' : (age != null && age < 18) ? 'pka_child' : 'pka_adult'
        const { data, error } = await supabase.from('membership_forms').insert({
          member_id: memberId, form_type: formType, document_url: urlData.publicUrl, submitted_at: new Date().toISOString(),
        }).select().single()
        if (error) { alert('Error creating record: ' + error.message); setUploadingMembershipDoc(false); return }
        setMembershipForm(data)
      }
    } catch (err) {
      // A genuine, previously-uncaught exception (as opposed to a
      // normal {error} response) would otherwise fail completely
      // silently here -- this is exactly the gap that let earlier
      // attempts show no error message at all despite nothing actually
      // saving.
      alert('Unexpected error: ' + (err?.message || String(err)))
    }
    setUploadingMembershipDoc(false)
  }

  useEffect(() => { setLocalStudent(student) }, [student?.id])

  const m = localStudent.members
  const houseName = m?.houses?.name
  const colour = HOUSE_COLOURS[houseName] || '#888'

  useEffect(() => {
    supabase.from('houses').select('id,name').order('name').then(({ data }) => setHouses(data || []))
  }, [])

  useEffect(() => {
    supabase.from('classes').select('*').eq('active', true).order('day_of_week').order('start_time')
      .then(({ data }) => setAllClasses(data || []))
  }, [])

  useEffect(() => {
    loadAssignedClasses()
  }, [localStudent?.id])

  async function loadAssignedClasses() {
    if (!localStudent?.id) return
    const { data } = await supabase.from('student_class_assignments').select('*, classes(*)').eq('student_id', localStudent.id)
    setAssignedClasses(sortByDayTime(data || []))
  }

  async function addClassAssignment() {
    if (!addClassSelection) return
    setSavingClassAdd(true)
    const cl = allClasses.find(c => c.id === addClassSelection)
    const dates = await askAssignmentDates({ mode: 'add', label: cl ? `${cl.name} (${cl.day_of_week} ${cl.start_time?.slice(0, 5) || ''})` : '' })
    if (!dates) { setSavingClassAdd(false); return }
    const { data, error } = await insertAssignment({ student_id: localStudent.id, class_id: addClassSelection, ...dates }, '*, classes(*)')
    if (error) { alert('Error adding class: ' + error.message); setSavingClassAdd(false); return }
    setAssignedClasses(prev => sortByDayTime([...prev, data]))
    setAddingClass(false)
    setAddClassSelection('')
    setSavingClassAdd(false)
  }

  // Removing ends the assignment (default today, can be backdated) -- the row is kept so past attendance stays right
  async function removeClassAssignment(assignmentId) {
    const a = assignedClasses.find(x => x.id === assignmentId)
    const d = await askAssignmentDates({ mode: 'remove', label: a?.classes ? `${a.classes.name} (${a.classes.day_of_week} ${a.classes.start_time?.slice(0, 5) || ''})` : '' })
    if (!d) return
    const { error } = await endAssignment(assignmentId, d.end_date)
    if (error) return alert('Error removing class: ' + error.message)
    setAssignedClasses(prev => prev.map(x => x.id === assignmentId ? { ...x, end_date: d.end_date } : x))
  }
  async function reinstateClassAssignment(assignmentId) {
    const { error } = await setAssignmentDates(assignmentId, { end_date: null })
    if (error) return alert('Error: ' + error.message)
    setAssignedClasses(prev => prev.map(x => x.id === assignmentId ? { ...x, end_date: null } : x))
  }
  const [showPastClasses, setShowPastClasses] = useState(false)

  useEffect(() => {
    loadSettings()
    loadPointsLog()
  }, [])

  async function loadSettings() {
    const { data } = await supabase.from('settings').select('key,value').in('key', ['point_types','pka_junior_belts','pka_senior_belts','krba_levels'])
    if (!data) return
    const map = Object.fromEntries(data.map(r => [r.key, r.value]))
    setPointTypes(map.point_types || [])
    const age = calcAge(m?.date_of_birth)
    if (localStudent.discipline === 'KRBA') setBelts(map.krba_levels || [])
    else if (age < 16) setBelts(map.pka_junior_belts || [])
    else setBelts(map.pka_senior_belts || [])
    if (awardForm.point_type === '' && map.point_types?.length) {
      setAwardForm(f => ({ ...f, point_type: map.point_types[0].label }))
    }
  }

  async function loadPointsLog() {
    const { data } = await supabase
      .from('points_log')
      .select('*')
      .eq('student_id', localStudent.id)
      .order('awarded_at', { ascending: false })
      .limit(20)
    setPointsLog(data || [])
  }

  function calcAge(dob) {
    if (!dob) return 0
    return Math.floor((Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25))
  }

  function getPointsForType(label) {
    return pointTypes.find(p => p.label === label)?.points || 0
  }

  async function awardPoints() {
    if (!awardForm.point_type) return
    setAwarding(true)
    const pts = getPointsForType(awardForm.point_type)

    const { error: logError } = await supabase.from('points_log').insert({
      student_id: localStudent.id,
      house_id: m?.house_id,
      point_type: awardForm.point_type,
      points_awarded: pts,
      point_scope: 'both',
      note: awardForm.note,
    })
    if (logError) {
      alert('Error awarding points: ' + logError.message)
      setAwarding(false)
      return
    }

    const updates = {
      house_points: (localStudent.house_points || 0) + pts,
      individual_points: (localStudent.individual_points || 0) + pts,
    }
    if (awardForm.point_type === 'Class Champion') updates.class_champion_count = (localStudent.class_champion_count || 0) + 1

    const { error: updateError } = await supabase.from('students').update(updates).eq('id', localStudent.id)
    if (updateError) {
      alert('Points were logged, but saving the student total failed: ' + updateError.message)
      setAwarding(false)
      return
    }

    if (houseName) {
      const { error: houseErr } = await supabase.rpc('adjust_house_points', { p_house_name: houseName, p_delta: pts })
      if (houseErr) alert('Points were logged, but the house total failed to update: ' + houseErr.message)
    }

    setLocalStudent(s => ({ ...s, ...updates }))
    setAwardForm(f => ({ ...f, note: '' }))
    await loadPointsLog()
    setAwarding(false)
  }

  async function saveEdit() {
    setSaving(true)
    const { house_id, house_name, date_of_birth, ...studentFields } = editForm
    // date of birth lives on the member record
    if (date_of_birth !== undefined && (date_of_birth || null) !== (localStudent.members?.date_of_birth || null)) {
      const { error } = await supabase.from('members').update({ date_of_birth: date_of_birth || null }).eq('id', localStudent.member_id)
      if (error) alert('Could not save date of birth: ' + error.message)
      else setLocalStudent(s => ({ ...s, members: { ...s.members, date_of_birth: date_of_birth || null } }))
    }
    await supabase.from('students').update({ ...studentFields, house_name }).eq('id', localStudent.id)
    const beltChanged = (studentFields.pka_belt !== undefined && studentFields.pka_belt !== localStudent.pka_belt) || (studentFields.krba_level !== undefined && studentFields.krba_level !== localStudent.krba_level)
    if (beltChanged) {
      const today = new Date().toISOString().split('T')[0]
      const { error: gErr } = await supabase.from('students').update({ last_grading_date: today }).eq('id', localStudent.id)
      if (!gErr) studentFields.last_grading_date = today
    }
    if (house_id !== undefined && memberId) {
      await supabase.from('members').update({ house_id }).eq('id', localStudent.member_id)
    }
    setLocalStudent(s => ({ ...s, ...studentFields, members: { ...s.members, house_id, ...(date_of_birth !== undefined ? { date_of_birth: date_of_birth || null } : {}) } }))
    setEditing(false)
    setSaving(false)
  }

  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  async function uploadStudentPhoto(file) {
    if (!file) return
    setUploadingPhoto(true)
    const path = `student-photos/${localStudent.id}-${Date.now()}-${file.name}`
    const { error } = await supabase.storage.from('athlete-media').upload(path, file)
    if (error) { alert('Error uploading photo: ' + error.message); setUploadingPhoto(false); return }
    const { data: urlData } = supabase.storage.from('athlete-media').getPublicUrl(path)
    const { error: updateError } = await supabase.from('students').update({ photo_url: urlData.publicUrl }).eq('id', localStudent.id)
    if (updateError) { alert('Photo uploaded but saving it to the profile failed: ' + updateError.message); setUploadingPhoto(false); return }
    setLocalStudent(s => ({ ...s, photo_url: urlData.publicUrl }))
    setUploadingPhoto(false)
  }

  const age = calcAge(m?.date_of_birth)
  const initials = `${m?.first_name?.[0] || ''}${m?.last_name?.[0] || ''}`.toUpperCase()
  const currentBelt = localStudent.discipline === 'KRBA' ? localStudent.krba_level : localStudent.pka_belt
  // Last grading date: saved on the student (set when the belt changes, or edited
  // below); if never set, fall back to the most recent 'Grading Pass' points award.
  const [gradingPassDate, setGradingPassDate] = useState(null)
  useEffect(() => {
    if (!localStudent?.id || localStudent.last_grading_date) return
    supabase.from('points_log').select('awarded_at').eq('student_id', localStudent.id).ilike('point_type', 'grading%')
      .order('awarded_at', { ascending: false }).limit(1)
      .then(({ data }) => setGradingPassDate(data?.[0]?.awarded_at ? String(data[0].awarded_at).slice(0, 10) : null))
  }, [localStudent?.id, localStudent?.last_grading_date])
  async function saveLastGradingDate(v) {
    const { error } = await supabase.from('students').update({ last_grading_date: v || null }).eq('id', localStudent.id)
    if (error) { alert('Could not save the grading date: ' + error.message + (/last_grading_date/.test(error.message) ? ' (run supabase_last_grading_date.sql first)' : '')); return }
    setLocalStudent(s => ({ ...s, last_grading_date: v || null }))
  }
  const fmtGradeDate = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null
  const lastGradingLabel = isAdmin
    ? <input type="date" defaultValue={localStudent.last_grading_date || ''} key={localStudent.last_grading_date || 'none'} onChange={e => saveLastGradingDate(e.target.value)}
        title={!localStudent.last_grading_date && gradingPassDate ? `From the last Grading Pass points: ${fmtGradeDate(gradingPassDate)}` : undefined}
        placeholder={gradingPassDate || ''} style={{ fontSize: 13, padding: '2px 4px' }} />
    : (fmtGradeDate(localStudent.last_grading_date) || (gradingPassDate ? `${fmtGradeDate(gradingPassDate)} (Grading Pass)` : '—'))

  useEffect(() => {
    if (!kcAdmin || !localStudent?.member_id) return
    supabase.from('members').select('auth_id').eq('id', localStudent.member_id).maybeSingle()
      .then(({ data }) => setHasLogin(!!data?.auth_id))
  }, [kcAdmin, localStudent?.member_id])

  return (
    <>
    <div
      onTouchStart={swipeTabs ? e => { e.stopPropagation(); tabSwipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } } : undefined}
      onTouchEnd={swipeTabs ? e => {
            e.stopPropagation()
            const c = tabSwipe.current; tabSwipe.current = null
            if (!c) return
            const dx = e.changedTouches[0].clientX - c.x, dy = e.changedTouches[0].clientY - c.y
            if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return
            const i = visibleTabs.indexOf(tab)
            if (dx < 0 && i < visibleTabs.length - 1) setTab(visibleTabs[i + 1])
            else if (dx > 0) { if (i > 0) setTab(visibleTabs[i - 1]); else onSwipeBeforeFirst?.() }
          } : undefined}
      style={embedded ? {} : { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}
      onClick={embedded ? undefined : onClose}>
      <div style={embedded
        ? { background: 'var(--bg)', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box', overflowX: 'hidden' }
        : { background: 'var(--bg)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: 580, maxHeight: 'calc(var(--kc-vh, 1vh) * 92)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        onClick={embedded ? undefined : e => e.stopPropagation()}>

        {/* Header */}
        <div style={{ padding: embedded ? '14px 12px' : '16px 20px', paddingRight: embedded ? 12 : 48, borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', minWidth: 0, position: 'relative' }}>
          {/* ✕ top-right corner */}
          {!embedded && (
            <button onClick={onClose} aria-label="Close" style={{ position: 'absolute', top: 10, right: 10, width: 34, height: 34, borderRadius: 17, border: '1px solid var(--border-strong)', background: 'var(--bg-secondary)', fontSize: 15, cursor: 'pointer', color: 'var(--text-secondary)', lineHeight: 1, zIndex: 2 }}>✕</button>
          )}
          {/* hideIdentity: shown inside a register card that already has the photo and name */}
          {hideIdentity ? null : localStudent.photo_url ? (
            <div style={{ position: 'relative', width: 44, height: 44, flexShrink: 0 }}>
              <img src={localStudent.photo_url} alt="" style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
              {isAdmin && (
                <>
                  <input type="file" accept="image/*" style={{ display: 'none' }} id="student-photo-replace"
                    onChange={e => uploadStudentPhoto(e.target.files?.[0])} />
                  <label htmlFor="student-photo-replace" title="Replace photo" style={{
                    position: 'absolute', bottom: -2, right: -2, width: 16, height: 16, borderRadius: '50%',
                    background: 'var(--text)', color: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 9, cursor: 'pointer', border: '2px solid var(--bg)',
                  }}>✎</label>
                </>
              )}
            </div>
          ) : isAdmin ? (
            <div style={{ position: 'relative', width: 44, height: 44, flexShrink: 0 }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: colour + '22', color: colour, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700 }}>
                {uploadingPhoto ? '…' : initials}
              </div>
              {!uploadingPhoto && (
                <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', display: 'flex' }}>
                  {/* one picker without 'capture': the phone offers Photo Library / Take Photo / Files */}
                  <input type="file" accept="image/*" style={{ display: 'none' }} id="student-photo-upload"
                    onChange={e => uploadStudentPhoto(e.target.files?.[0])} />
                  <label htmlFor="student-photo-upload" title="Add a photo (take one or choose from your photos)" style={{
                    flex: 1, cursor: 'pointer', background: 'rgba(0,0,0,0.35)', color: '#fff', fontSize: 16,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%',
                  }}>📷</label>
                </div>
              )}
            </div>
          ) : (
            <div style={{ width: 44, height: 44, borderRadius: '50%', background: colour + '22', color: colour, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
          )}
          <div style={{ flex: '1 1 150px', minWidth: 0 }}>
            {!hideIdentity && <div style={{ fontSize: 16, fontWeight: 600 }}>{m?.first_name} {m?.last_name}</div>}
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>
              {localStudent.student_ref} · Age {age} · {localStudent.discipline} · {currentBelt || 'No grade'}
              {localStudent.media_restriction === 'No' && <span style={{ marginLeft: 6, color: '#a32d2d', fontWeight: 600 }}>⚠ No media</span>}
            </div>
          </div>
          <div style={{ flexBasis: '100%', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, alignItems: 'center' }}>
            {classPoints ? (
              <button type="button" onClick={() => setShowClassPts(v => !v)} title="What was awarded in this class"
                style={{ textAlign: 'center', background: 'none', border: 'none', padding: 0, color: 'inherit', cursor: 'pointer' }}>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{classPoints.filter(p => p.point_scope !== 'comp').reduce((n, p) => n + (p.points_awarded || 0), 0)}</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Class pts {showClassPts ? '▴' : '▾'}</div>
              </button>
            ) : (
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{localStudent.house_points || 0}</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>House pts</div>
              </div>
            )}
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{localStudent.individual_points || 0}</div>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Indiv. pts</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>🏆 {localStudent.class_champion_count || 0}</div>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Champ</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#EF9F27' }}>{localStudent.comp_points || 0}</div>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Comp pts</div>
            </div>
          </div>
          {classPoints && showClassPts && (
            <div style={{ flexBasis: '100%', fontSize: 13, background: 'var(--bg-secondary)', borderRadius: 8, padding: '8px 10px' }}>
              {classPoints.length === 0 ? <span style={{ color: 'var(--text-tertiary)' }}>No points given in this class yet.</span>
                : classPoints.map(p => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '2px 0' }}>
                    <span>{p.point_scope === 'comp' ? '🏆 ' : ''}{p.point_type}{p.note ? ` — ${p.note}` : ''}{p.point_scope === 'comp' ? ' (comp pts)' : ''}</span>
                    <strong style={{ color: (p.points_awarded || 0) < 0 ? '#E24B4A' : '#1D9E75' }}>{(p.points_awarded || 0) > 0 ? '+' : ''}{p.points_awarded}</strong>
                  </div>
                ))}
            </div>
          )}
          <div className="kc-sp-actions" style={{ flexBasis: '100%', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {!embedded && (
              <button className="btn btn-sm" style={{ justifyContent: 'center', minHeight: 40, gap: 6, borderColor: '#E24B4A', background: '#E24B4A22' }} onClick={() => {
                const params = new URLSearchParams({ student_id: localStudent.id })
                if (assignedClasses[0]?.class_id) params.set('class_id', assignedClasses[0].class_id)
                // pressing back on the register brings you straight back to this record
                const here = new URLSearchParams(location.search); here.set('id', localStudent.id)
                navigate(`${location.pathname}?${here.toString()}`, { replace: true })
                navigate(`/registers?${params.toString()}`)
              }}><KcIcon name="clipboard" size={16} /> Register</button>
            )}
            <button className="btn btn-sm" style={{ justifyContent: 'center', minHeight: 40 }} onClick={openMembershipForm}><KcIcon name="note" size={16} /> Membership</button>
            {kcStaff && <AppInviteButton student={localStudent} />}
            {kcStaff && kcAdmin && localStudent?.member_id && (
              <CreateLogin memberId={localStudent.member_id} hasLogin={!!hasLogin} onDone={() => setHasLogin(true)}
                label={hasLogin ? '🔑 Reset password' : '🔑 Create login'}
                defaults={{ email: localStudent.members?.email, phone: localStudent.guardian_phone || localStudent.members?.phone }} />
            )}
            {/* to them in the Students list (flashes their row) -- only when you're not already there */}
            {!location.pathname.startsWith('/students') && (
              <button className="btn btn-sm" style={{ justifyContent: 'center', minHeight: 40 }} onClick={() => navigate(`/students?flash=${localStudent.id}&back=register`)}><KcIcon name="users" size={16} /> Students list</button>
            )}
          </div>
        </div>

        {/* Tabs (swipeTabs: no buttons -- swipe left / right, the tab title is the header) */}
        {swipeTabs ? (
          <div className="sp-swipe-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px 6px', borderBottom: '1px solid var(--border)' }}>
            <span style={{ fontSize: 14, fontWeight: 700, textTransform: 'capitalize' }}>{tab}</span>
            <span style={{ display: 'flex', gap: 5 }} aria-hidden="true">
              {visibleTabs.map(t => <i key={t} style={{ width: 6, height: 6, borderRadius: '50%', background: t === tab ? 'var(--text)' : 'var(--border-strong, #555)' }} />)}
            </span>
          </div>
        ) : (
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', paddingLeft: 20 }}>
          {visibleTabs.map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: '9px 14px', fontSize: 12, border: 'none', background: 'none', cursor: 'pointer',
              borderBottom: `2px solid ${tab === t ? 'var(--text)' : 'transparent'}`,
              color: tab === t ? 'var(--text)' : 'var(--text-secondary)',
              fontWeight: tab === t ? 500 : 400, textTransform: 'capitalize'
            }}>{t}</button>
          ))}
        </div>
        )}

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: swipeTabs ? 12 : 20 }}
          >

          {tab === 'profile' && (
            <div>
              {!editing ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
                    {[
                      ['Club', localStudent.discipline],
                      ['Belt / level', currentBelt || '—'],
                      ['Age category', localStudent.age_category || '—'],
                      ['House', houseName || '—'],
                      ['Competition team', localStudent.competition_team || '—'],
                      ['Weight', localStudent.weight_kg ? `${localStudent.weight_kg} kg` : '—'],
                      ['Weight category', localStudent.weight_category || '—'],
                      ['Media', localStudent.media_restriction || 'Not asked (treat as No)'],
                      ['Medical', localStudent.medical_conditions || 'None recorded'],
                      ['Medication', localStudent.medication || 'None'],
                      ['Groups', [localStudent.is_kr && 'KR', localStudent.is_pts && 'PTs', localStudent.is_leader && 'Leader', localStudent.is_coach && 'Coach', localStudent.app_access && '📱 Athlete app'].filter(Boolean).join(', ') || 'Main class only'],
                    ].map(([label, val]) => (
                      <div key={label} style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 2 }}>{label}</div>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>{val}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <h3 style={{ fontSize: 13, fontWeight: 600 }}>Classes</h3>
                      {isAdmin && (
                        <button className="btn btn-sm" onClick={() => { setAddingClass(v => !v); setAddClassSelection('') }}>
                          {addingClass ? 'Cancel' : '+ Add class'}
                        </button>
                      )}
                    </div>
                    {addingClass && (
                      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                        <select value={addClassSelection} onChange={e => setAddClassSelection(e.target.value)} style={{ flex: 1, minWidth: 160 }}>
                          <option value="">— Select a class —</option>
                          {allClasses.filter(cl => !assignedClasses.some(a => a.class_id === cl.id && !isPastAssignment(a))).map(cl => (
                            <option key={cl.id} value={cl.id}>{cl.name} ({cl.day_of_week} {cl.start_time?.slice(0,5)})</option>
                          ))}
                        </select>
                        <button className="btn btn-sm btn-primary" disabled={!addClassSelection || savingClassAdd} onClick={addClassAssignment}>
                          {savingClassAdd ? '…' : 'Add'}
                        </button>
                      </div>
                    )}
                    {(localStudent.class_schedule || assignedClasses.filter(a => !isPastAssignment(a)).length === 0) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: assignedClasses.filter(a => !isPastAssignment(a)).length > 0 ? 6 : 0 }}>
                        {localStudent.class_schedule ? (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--bg-secondary)' }}>
                            <span>{localStudent.class_schedule}{localStudent.class_time ? ` — ${localStudent.class_time}` : ''}</span>
                            <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>Main class</span>
                          </div>
                        ) : assignedClasses.filter(a => !isPastAssignment(a)).length === 0 && (
                          <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No classes assigned yet.</p>
                        )}
                      </div>
                    )}
                    {assignedClasses.some(a => isPastAssignment(a)) && (
                      <button type="button" onClick={() => setShowPastClasses(v => !v)} style={{ background: 'none', border: 'none', padding: 0, marginBottom: 6, fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer', textDecoration: 'underline' }}>
                        {showPastClasses ? 'Hide past classes' : `Show past classes (${assignedClasses.filter(a => isPastAssignment(a)).length})`}
                      </button>
                    )}
                    {assignedClasses.filter(a => showPastClasses || !isPastAssignment(a)).length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {assignedClasses.filter(a => showPastClasses || !isPastAssignment(a)).map(a => (
                          <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius)', fontSize: 13 }}>
                            <span style={{ opacity: isPastAssignment(a) ? 0.55 : 1 }}>{a.classes?.name} — {a.classes?.day_of_week} {a.classes?.start_time?.slice(0,5)}
                              {(a.start_date || a.end_date) && <span style={{ display: 'block', fontSize: 10, color: 'var(--text-tertiary)' }}>
                                {isPastAssignment(a) ? `ended ${fmtDMY(a.end_date)}` : isFutureAssignment(a) ? `starts ${fmtDMY(a.start_date)}` : a.end_date ? `temporary · until ${fmtDMY(a.end_date)}` : `since ${fmtDMY(a.start_date)}`}
                              </span>}
                            </span>
                            {isAdmin && (isPastAssignment(a)
                              ? <button onClick={() => reinstateClassAssignment(a.id)} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 11, padding: '2px 8px' }}>Reinstate</button>
                              : <button onClick={() => removeClassAssignment(a.id)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 14 }}>×</button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* 🏖️ the student's own holidays -- all sessions or just some */}
                  <StudentHolidays studentId={localStudent.id} canEdit={isAdmin}
                    classes={assignedClasses.filter(a => !isPastAssignment(a) && a.classes).map(a => ({ id: a.class_id, ...a.classes }))} />
                  {isAdmin && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm" onClick={() => { setEditForm({ date_of_birth: localStudent.members?.date_of_birth || '', pka_belt: localStudent.pka_belt, krba_level: localStudent.krba_level, age_category: localStudent.age_category, competition_team: localStudent.competition_team, weight_kg: localStudent.weight_kg, weight_category: localStudent.weight_category, media_restriction: localStudent.media_restriction, media_notes: localStudent.media_notes, medical_conditions: localStudent.medical_conditions, medication: localStudent.medication, house_id: localStudent.members?.house_id || '', is_kr: localStudent.is_kr || false, is_pts: localStudent.is_pts || false, is_leader: localStudent.is_leader || false, is_coach: localStudent.is_coach || false, ...('app_access' in localStudent ? { app_access: !!localStudent.app_access } : {}), class_schedule: localStudent.class_schedule || '', class_time: localStudent.class_time || '', class_time_2: localStudent.class_time_2 || '', house_name: localStudent.house_name || '' }); setEditing(true) }}>Edit record</button>
                      {!embedded && (localStudent.is_kr || localStudent.is_pts || localStudent.discipline === 'KRBA') && (
                        <a href={`/athletes?id=${localStudent.id}`} className="btn btn-sm btn-primary">🏅 View athlete profile</a>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <div className="field-row">
                    <div className="field"><label>{localStudent.discipline === 'KRBA' ? 'KRBA level' : 'PKA belt'}</label>
                      <select value={localStudent.discipline === 'KRBA' ? editForm.krba_level : editForm.pka_belt}
                        onChange={e => setEditForm(f => localStudent.discipline === 'KRBA' ? { ...f, krba_level: e.target.value } : { ...f, pka_belt: e.target.value })}>
                        <option value="">Select…</option>
                        {belts.map(b => <option key={b}>{b}</option>)}
                      </select>
                    </div>
                    <div className="field"><label>Date of birth</label><input type="date" value={editForm.date_of_birth || ''} onChange={e => setEditForm(f => ({ ...f, date_of_birth: e.target.value }))} /></div>
                    <div className="field"><label>Age category</label><input value={editForm.age_category || ''} onChange={e => setEditForm(f => ({ ...f, age_category: e.target.value }))} /></div>
                  </div>
                  <div className="field-row">
                    <div className="field"><label>Competition team</label><input value={editForm.competition_team || ''} onChange={e => setEditForm(f => ({ ...f, competition_team: e.target.value }))} /></div>
                    <div className="field"><label>Weight (kg)</label><input type="number" value={editForm.weight_kg || ''} onChange={e => setEditForm(f => ({ ...f, weight_kg: e.target.value }))} /></div>
                  </div>
                  <div className="field"><label>House</label>
                    <select value={editForm.house_id || ''} onChange={e => setEditForm(f => ({ ...f, house_id: e.target.value }))}>
                      <option value="">No house</option>
                      {houses.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
                    </select>
                  </div>
                  <div className="field"><label>House name (display)</label>
                    <select value={editForm.house_name || ''} onChange={e => setEditForm(f => ({ ...f, house_name: e.target.value }))}>
                      <option value="">— No house —</option>
                      <option>Dragon House</option>
                      <option>Super House</option>
                      <option>Ice House</option>
                      <option>Jet House</option>
                    </select>
                  </div>
                  <div className="field-row">
                    <div className="field"><label>Class schedule</label>
                      <select value={editForm.class_schedule || ''} onChange={e => setEditForm(f => ({ ...f, class_schedule: e.target.value }))}>
                        <option value="">— Not set —</option>
                        <option>Mon/Fri</option>
                        <option>Tue/Thu</option>
                        <option>Wed/Sun</option>
                        <option>Wednesday</option>
                        <option>Saturday</option>
                        <option>Sunday</option>
                        <option>Derby Moore</option>
                        <option>Moorways</option>
                      </select>
                    </div>
                    <div className="field"><label>Class time</label>
                      <select value={editForm.class_time || ''} onChange={e => setEditForm(f => ({ ...f, class_time: e.target.value }))}>
                        <option value="">— Not set —</option>
                        <option>17:00</option>
                        <option>18:00</option>
                        <option>19:00</option>
                        <option>20:00</option>
                      </select>
                    </div>
                  </div>
                  <div className="field"><label>2nd class time (optional)</label>
                    <select value={editForm.class_time_2 || ''} onChange={e => setEditForm(f => ({ ...f, class_time_2: e.target.value }))}>
                      <option value="">— None —</option>
                      <option>17:00</option>
                      <option>18:00</option>
                      <option>19:00</option>
                      <option>20:00</option>
                    </select>
                  </div>
                  <div className="field"><label>Media restriction</label>
                    <select value={editForm.media_restriction || ''} onChange={e => setEditForm(f => ({ ...f, media_restriction: e.target.value || null }))}>
                      <option value="">Not asked yet (treated as No)</option>
                      <option value="Yes">Yes — media OK</option>
                      <option value="No">No — no media</option>
                      <option value="Limited">Limited</option>
                    </select>
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500, display: 'block', marginBottom: 8 }}>Group membership</label>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {[
                        { key: 'is_kr',     label: 'KR Squad',  cls: 'badge-purple' },
                        { key: 'is_pts',    label: 'PTs Squad', cls: 'badge-blue' },
                        { key: 'is_leader', label: 'Leader',    cls: 'badge-green' },
                        { key: 'is_coach',  label: 'Coach',     cls: 'badge-amber' },
                        ...('app_access' in localStudent ? [{ key: 'app_access', label: '📱 Athlete app', cls: 'badge-gray' }] : []),
                      ].map(g => (
                        <button key={g.key} onClick={() => setEditForm(f => ({ ...f, [g.key]: !f[g.key] }))} style={{
                          padding: '5px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer',
                          border: `2px solid ${editForm[g.key] ? 'var(--text)' : 'var(--border-strong)'}`,
                          background: editForm[g.key] ? 'var(--text)' : 'var(--bg)',
                          color: editForm[g.key] ? 'var(--bg)' : 'var(--text-secondary)',
                          fontFamily: 'var(--font-sans)', fontWeight: 500,
                        }}>{g.label}</button>
                      ))}
                    </div>
                  </div>
                  <div className="field"><label>Medical conditions</label><textarea rows={2} value={editForm.medical_conditions || ''} onChange={e => setEditForm(f => ({ ...f, medical_conditions: e.target.value }))} style={{ resize: 'none' }} /></div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn" onClick={() => setEditing(false)}>Cancel</button>
                    <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={saveEdit} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'contact' && (
            <div>
              <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Contact details</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0, marginBottom: 16 }}>
                {[['Email', m?.email], ['Phone', m?.phone || '—']].map(([l, v]) => (
                  <div key={l} style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 2 }}>{l}</div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{v}</div>
                  </div>
                ))}
              </div>
              {(localStudent.guardian_name || age < 16) && (
                <>
                  <h3 style={{ fontSize: 13, fontWeight: 600, margin: '14px 0 10px' }}>Parent / guardian</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0, marginBottom: 16 }}>
                    {[['Name', localStudent.guardian_name || '—'], ['Relationship', localStudent.guardian_relationship || '—'], ['Phone', localStudent.guardian_phone || '—'], ['Email', localStudent.guardian_email || '—']].map(([l, v]) => (
                      <div key={l} style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 2 }}>{l}</div>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>{v}</div>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <h3 style={{ fontSize: 13, fontWeight: 600, margin: '14px 0 10px' }}>Emergency contact</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
                {[['Name', localStudent.ec_name || '—'], ['Relationship', localStudent.ec_relationship || '—'], ['Phone', localStudent.ec_phone || '—']].map(([l, v]) => (
                  <div key={l} style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 2 }}>{l}</div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'points' && (
            <div>
              {isAdmin && (
                <div style={{ background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', padding: 14, marginBottom: 16 }}>
                  <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Award points</h3>
                  <div className="field">
                    <label>Point type</label>
                    <select value={awardForm.point_type} onChange={e => setAwardForm(f => ({ ...f, point_type: e.target.value }))}>
                      {pointTypes.map(p => <option key={p.label} value={p.label}>{p.label} (+{p.points} pts)</option>)}
                    </select>
                  </div>
                  <div className="field"><label>Note (optional)</label><input value={awardForm.note} onChange={e => setAwardForm(f => ({ ...f, note: e.target.value }))} placeholder="e.g. Won Monday class champion" /></div>
                  <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 10 }}>Points always count toward both this athlete's individual total and their house's total.</p>
                  <button className="btn btn-primary" style={{ justifyContent: 'center', width: '100%' }} onClick={awardPoints} disabled={awarding}>
                    {awarding ? 'Awarding…' : `Award ${getPointsForType(awardForm.point_type)} points`}
                  </button>
                </div>
              )}

              <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Points history</h3>
              {pointsLog.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-tertiary)', textAlign: 'center', padding: 24 }}>No points awarded yet</p>
              ) : pointsLog.map(p => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <div>
                    <div style={{ fontWeight: 500 }}>{p.point_type}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{p.note || ''} · {new Date(p.awarded_at).toLocaleDateString()}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className={`badge ${p.point_scope === 'house' ? 'badge-blue' : p.point_scope === 'individual' ? 'badge-purple' : 'badge-green'}`} style={{ fontSize: 10 }}>
                      {p.point_scope}
                    </span>
                    <span style={{ fontWeight: 700, color: 'var(--success)' }}>+{p.points_awarded}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'grading' && (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0, marginBottom: 16 }}>
                {[
                  ['Club', localStudent.discipline],
                  ['Current belt', currentBelt || '—'],
                  ['Last grading', lastGradingLabel],
                  ['Class champion', `${localStudent.class_champion_count || 0}x`],
                  ['Individual pts', localStudent.individual_points || 0],
                ].map(([l, v]) => (
                  <div key={l} style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 2 }}>{l}</div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{v}</div>
                  </div>
                ))}
              </div>
              <div style={{ background: 'var(--bg-secondary)', borderRadius: 'var(--radius)', padding: 14 }}>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Grading expression of interest form available via the student portal. Coach approval required before grading.</p>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>

    {showMembershipForm && (
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 16 }}
        onClick={() => setShowMembershipForm(false)}>
        <div style={{ background: '#fff', color: '#111', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: 680, maxHeight: 'calc(var(--kc-vh, 1vh) * 92)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          onClick={e => e.stopPropagation()}>
          <div className="no-print" style={{ padding: '14px 20px', borderBottom: '1px solid #ddd', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Membership Form</h2>
            <div style={{ display: 'flex', gap: 8 }} className="no-print">
              <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                {uploadingMembershipDoc ? 'Uploading…' : membershipForm?.document_url ? '📎 Replace scan' : '📎 Attach scan'}
                <input type="file" accept="image/*,application/pdf" style={{ display: 'none' }} disabled={uploadingMembershipDoc}
                  onChange={e => { if (e.target.files[0]) uploadMembershipDocument(e.target.files[0]); e.target.value = '' }} />
              </label>
              {membershipForm && <button className="btn btn-sm" onClick={() => printMembershipForm(membershipForm)}>🖨️ Print</button>}
              {(kcStaff || kcAdmin) && <button className="btn btn-sm" onClick={requestUpdatedForm} title="Send the parent / member a link to correct and re-sign the form -- saves onto this record">📝 Request updated form</button>}
              <button onClick={() => setShowMembershipForm(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', padding: 4, lineHeight: 1 }}>✕</button>
            </div>
          </div>
          <div id="membership-form-printable" style={{ padding: 24, overflowY: 'auto' }}>
            {membershipFormLoading ? (
              <p style={{ fontSize: 13, color: '#666' }}>Loading…</p>
            ) : !membershipForm ? (
              <p style={{ fontSize: 13, color: '#666' }}>No membership form on file for this student. If you have the original scanned/photographed copy, use "Attach scan" above to add it.</p>
            ) : (
              <MembershipFormView f={membershipForm} onViewScan={ref => openMemberDoc(ref)} />
            )}
          </div>
        </div>
      </div>
    )}
    </>
  )
}
