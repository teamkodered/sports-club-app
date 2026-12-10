import { supabase } from './supabase.js'
// students kept off every league / results board (students.league_hidden)
let p = null
export const leagueHiddenIds = () => (p ||= supabase.rpc('public_league_hidden').then(({ data, error }) => new Set(error ? [] : (data || []).map(r => r.student_id)), () => new Set()))
export const dropHidden = (rows, hid) => Array.isArray(rows) ? rows.filter(r => !hid.has(r.student_id ?? r.id)) : rows
