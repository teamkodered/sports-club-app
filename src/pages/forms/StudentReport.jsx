import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabasePublic as supabase } from '../../lib/supabasePublic.js'
import StudentReportView from '../../components/shared/StudentReportView.jsx'

// 📄 /report?t=<token> -- the private link to one student's saved report (no login; runs out after 30 days)
export default function StudentReport() {
  const [sp] = useSearchParams()
  const t = sp.get('t')
  const [r, setR] = useState(undefined)
  useEffect(() => {
    if (!t) { setR(null); return }
    supabase.rpc('kc_report_get', { p_token: t }).then(({ data, error }) => setR(error ? null : data || null))
  }, [t])
  return (
    <div className="sr-page">
      {r === undefined ? <p className="sr-sub">Loading…</p>
        : r === null ? <div className="sr-card"><b>This report link has run out or isn't right.</b><p className="sr-sub">Ask the club to send it again.</p></div>
        : <StudentReportView r={r} />}
    </div>
  )
}
