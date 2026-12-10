import { supabase } from './supabase.js'

// Kickboxing and Boxing MTP forms share most questions. When an athlete does both, the second form is
// filled in from their latest answers on the other one (same question, or the same idea under another name),
// so they only answer what's left.
const ALIAS = { ring_tatami_awareness: 'ring_awareness', ring_awareness: 'ring_tatami_awareness', combinations_hand_to_leg: 'combinations', combinations: 'combinations_hand_to_leg' }

export async function prefillFromOther({ studentId, otherTable, keys }) {
  if (!studentId) return null
  const since = new Date(Date.now() - 45 * 86400000).toISOString()
  const { data } = await supabase.from(otherTable).select('*').eq('student_id', studentId).gte('assessed_at', since).order('assessed_at', { ascending: false }).limit(1)
  const row = data?.[0]; if (!row) return null
  const filled = {}
  for (const k of keys) {
    const v = row[k] ?? row[ALIAS[k]]
    if (typeof v === 'number') filled[k] = v
  }
  return Object.keys(filled).length ? { filled, missing: keys.filter(k => !(k in filled)), at: row.assessed_at } : null
}

// does this student do the other discipline too?
export async function doesBoth(studentId) {
  if (!studentId) return false
  const { data } = await supabase.from('students').select('is_kr, discipline, discipline_codes').eq('id', studentId).maybeSingle()
  return !!data && !!data.is_kr && (data.discipline === 'KRBA' || /(^|\/)\s*KRBA\s*(\/|$)/i.test(String(data.discipline_codes || '')))
}
