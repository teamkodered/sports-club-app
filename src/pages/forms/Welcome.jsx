import { useEffect, useState } from 'react'
import { supabasePublic as supabase } from '../../lib/supabasePublic.js'
import { trainingTimes } from '../../components/shared/WelcomePack.jsx'

// 🎁 Digital welcome pack -- public page /welcome?t=token (no login, link works 60 days).
// Their training details, the welcome letter, club rules, Bring a Friend and 2 VIP invites to share
// (with their own friend code, so a friend joining is credited to them).
const SECTIONS = [
  ['🥋 Training', [
    'Time your meals right and hydrate well before training.',
    'Want to attend an extra session or change your training days? Just give us as much notice as possible and we will check the availability.',
    'Ad hoc additional class prices are £6 per session.',
    'Your payments are set calendar monthly -- this means you receive 4 weeks free training each year to cover our Christmas break and holidays you may take.',
    'If you need to amend or cancel your standing order you will need to contact your bank and ask them to action the change.',
    'Drop offs and pick ups -- please drop off juniors at a reasonable time, using our designated parking spaces. Make sure one of our coaches is in reception before you leave your child. If you want your child to leave the KR Centre alone, please complete one of our forms.',
    'Always attend training sessions in your FULL PKA uniform -- save the group from burpees!',
  ]],
  ['📈 Progression', [
    'Gradings and syllabus: grading dates are displayed at your club. Just complete a form and return it to your instructor, who will confirm if you are ready for the grade to be taken.',
    'Pathways: push your kickboxing skills by joining one of our programmes -- Demonstration, Leadership, Coaching and Competition opportunities are all available at our academy.',
    'Social events are promoted through our Facebook pages, notice boards and team groups -- it\'s always great to have the whole DPKA family there.',
  ]],
  ['🧤 Equipment', [
    'We use select types of equipment in our classes for safety and quality, so please get your equipment from your instructor to make sure it fits our criteria.',
    'Once you\'ve got your kit, put your name on it.',
  ]],
]
const RULES = ['Use the shelves for your kit bags, trainers etc.', 'Wear the correct uniform for the class you are attending.', 'Put equipment back in its correct place after use.',
  'Keep food and drinks out of the training area (bottled water is allowed).', 'Keep chairs off the matted training area.', 'Put your rubbish in the bins provided.',
  'Keep mobile phones out of the training area (those on call clear it with your instructor).', 'Concentrate.', 'Listen.', 'Work hard.', 'Have FUN.']

const S = {
  page: { minHeight: '100vh', background: '#0E1114', color: '#E8ECEF', fontFamily: 'Inter, system-ui, sans-serif', padding: '16px 14px 40px' },
  wrap: { maxWidth: 520, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 },
  card: { background: '#1A1F24', border: '1px solid #2A3138', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 },
  lab: { fontSize: 11, fontWeight: 700, letterSpacing: 1.2, color: '#A9B1BA' },
  sub: { fontSize: 13, color: '#A9B1BA', lineHeight: 1.5 },
  btn: { minHeight: 44, padding: '0 14px', borderRadius: 12, border: '1px solid #C9A227', background: 'transparent', color: '#E8C55B', font: '700 14px Inter, sans-serif', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', flex: 1 },
}

export default function Welcome() {
  const [d, setD] = useState(undefined)
  const t = new URLSearchParams(window.location.search).get('t') || ''
  useEffect(() => { supabase.rpc('kc_welcome_get', { p_token: t }).then(({ data }) => setD(data || null), () => setD(null)) }, [t])
  if (d === undefined) return <div style={S.page}><div style={S.wrap}><div style={S.card}>Loading…</div></div></div>
  if (!d) return <div style={S.page}><div style={S.wrap}><div style={S.card}>This welcome pack link has expired or can't be found -- please ask the club for a new one.</div></div></div>

  const krba = d.discipline === 'KRBA'
  const brand = krba ? 'KR Centre' : 'Derby PKA Kickboxing'
  const venue = d.classes?.[0]?.name || (/derby moor/i.test(d.class_schedule || '') ? 'Derby Moore' : /moorway/i.test(d.class_schedule || '') ? 'Moorways' : 'KR Centre')
  const times = trainingTimes(d, d.classes)
  const joinLink = d.referral_code ? `${window.location.origin}/join?c=${d.referral_code}&i=kr` : `${window.location.origin}/join`
  const invite = n => `🎟️ VIP invite ${n} to ${brand} from ${d.first_name} ${d.last_name || ''}`.trim() + ` -- jump the waiting list, a FREE intro & assessment and a FREE uniform on joining.${d.referral_code ? ` Use code ${d.referral_code}:` : ''} ${joinLink}\nOr call / text 07867 952 311 to book.`
  const share = async n => {
    const text = invite(n)
    if (navigator.share) { try { await navigator.share({ text }); return } catch { /* cancelled -> fall back */ } }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
  }

  return (
    <div style={S.page}><div style={S.wrap}>
      <header style={{ background: '#fff', color: '#111', borderRadius: 14, padding: '20px 16px', textAlign: 'center' }}>
        <div style={{ font: '900 28px Inter, sans-serif', letterSpacing: -0.5 }}>{krba ? <>KR <span style={{ color: '#E3242B' }}>CENTRE</span></> : <>DERBY <span style={{ color: '#E3242B' }}>PKA</span></>}</div>
        {!krba && <div style={{ font: '900 24px Inter, sans-serif', color: '#E3242B' }}>KICKBOXING</div>}
        <div style={{ fontSize: 15, color: '#333', marginTop: 8 }}>Welcome to the family, <b>{d.first_name}</b> 👋</div>
      </header>

      <section style={S.card}>
        <div style={S.lab}>YOUR TRAINING</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 14px', fontSize: 15 }}>
          <span style={{ color: '#A9B1BA' }}>Venue</span><span>{venue} <a href={`https://www.google.com/maps/search/${encodeURIComponent(venue + ' Derby')}`} target="_blank" rel="noreferrer" style={{ color: '#FF5A57', fontSize: 13 }}>Map</a></span>
          <span style={{ color: '#A9B1BA' }}>Days &amp; times</span><span>{times.length ? times.map(x => <div key={x}>{x}</div>) : 'Your coach will confirm'}</span>
          {d.house && <><span style={{ color: '#A9B1BA' }}>House</span><span style={{ color: '#EF9F27', fontWeight: 700 }}>{d.house}</span></>}
          {d.monthly != null && <><span style={{ color: '#A9B1BA' }}>Monthly</span><span>£{Number(d.monthly).toFixed(2)} · standing order</span></>}
        </div>
      </section>

      <section style={S.card}>
        <div style={S.lab}>WELCOME</div>
        <div style={{ fontSize: 15, lineHeight: 1.6, color: '#C3CAD1' }}>
          <p style={{ margin: '0 0 8px' }}>Just a quick note to say how excited we are to have you as part of our kickboxing family.</p>
          <p style={{ margin: '0 0 8px' }}>We understand that there are many others advertising martial arts out there, so we offer our sincere thanks for choosing to attend a genuine martial arts club. Our academy has over 20 years of proven kickboxing experience, earning us the solid reputation we hold.</p>
          <p style={{ margin: 0 }}>We're confident you'll be pleased with your decision, and we're always happy to help with all your kickboxing questions. We look forward to coaching you!</p>
        </div>
        {SECTIONS.map(([h, items]) => (
          <details key={h} style={{ background: '#0E1114', borderRadius: 10, padding: '10px 12px' }}>
            <summary style={{ fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>{h}</summary>
            <ul style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: 14, lineHeight: 1.55, color: '#C3CAD1' }}>{items.map(i => <li key={i} style={{ marginBottom: 4 }}>{i}</li>)}</ul>
          </details>
        ))}
        <details style={{ background: '#0E1114', borderRadius: 10, padding: '10px 12px' }}>
          <summary style={{ fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>📜 Club rules -- "Do or Do Not, there is no try"</summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: 14, lineHeight: 1.55, color: '#C3CAD1' }}>{RULES.map(r => <li key={r}><b style={{ color: '#FF5A57' }}>DO</b> {r.charAt(0).toLowerCase() + r.slice(1)}</li>)}</ul>
          <div style={{ fontWeight: 800, marginTop: 8, textAlign: 'center' }}>Start Strong, Finish Stronger</div>
        </details>
      </section>

      <section style={{ ...S.card, borderColor: '#C9A227' }}>
        <div style={{ ...S.lab, color: '#C9A227' }}>YOUR 2 VIP INVITES</div>
        <img src="/welcome-pack/vip-front.jpg" alt="VIP invite" style={{ width: '100%', borderRadius: 10 }} />
        <div style={S.sub}>Send one to each friend. It includes your friend code, so when they join you get the Bring a Friend reward. VIPs jump the waiting list, get a free intro &amp; assessment and a free uniform on joining.</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={S.btn} onClick={() => share(1)}>💬 Send invite 1</button>
          <button type="button" style={S.btn} onClick={() => share(2)}>💬 Send invite 2</button>
        </div>
      </section>

      <section style={S.card}>
        <div style={S.lab}>BRING A FRIEND</div>
        <img src="/welcome-pack/bring-a-friend.jpg" alt="Bring a friend to join and train for free" style={{ width: '100%', borderRadius: 10 }} />
        <div style={S.sub}>1 month FREE training or a free personal training session with one of our top instructors, as soon as your friend's membership is complete.{d.referral_code ? <> Your friend code: <b style={{ color: '#E8ECEF', letterSpacing: 1 }}>{d.referral_code}</b></> : null}</div>
      </section>

      <div style={{ ...S.sub, textAlign: 'center', fontSize: 12 }}>Private link for {d.first_name} · {brand}</div>
    </div></div>
  )
}
