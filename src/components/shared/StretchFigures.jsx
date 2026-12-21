// Neon line figures for the stretch follow-along (Dec 2026).
// One pose per stretch (base name, no side). Drawn facing/leaning to the athlete's LEFT;
// the Right card mirrors it. viewBox 0 0 200 175, floor at y=160.
// h = head [x, y], p = limb/torso paths, a = optional dashed movement arrows.
const F = {
  'Sumo stretch': { h: [100, 38], p: ['M100 54 L100 100', 'M100 100 L62 112 L52 152 L40 152', 'M100 100 L138 112 L148 152 L160 152', 'M100 64 L74 98 L98 86', 'M100 64 L126 98 L102 86'] },
  'Side lunge stretch': { h: [78, 46], p: ['M80 60 L86 110', 'M86 110 L55 118 L55 152 L42 152', 'M86 110 L166 150 L166 138', 'M80 70 L64 96 L56 114', 'M80 70 L74 100 L60 117'] },
  'Lunge stretch': { h: [112, 34], p: ['M110 50 L104 100', 'M104 100 L142 106 L142 152 L158 152', 'M104 100 L76 150 L36 152', 'M109 62 L94 82 L104 98'] },
  'Standing - Feet apart toe-touch': { h: [90, 128], p: ['M100 86 L48 152', 'M100 86 L152 152', 'M100 86 L82 112', 'M82 112 L52 148', 'M82 112 L60 152'] },
  'Box Splits Stretch': { h: [100, 66], p: ['M100 82 L100 130', 'M100 130 L22 152', 'M100 130 L178 152', 'M100 92 L82 120 L84 150', 'M100 92 L118 120 L116 150'] },
  'Box Splits Stretch forward and backward': { h: [100, 66], p: ['M100 82 L100 130', 'M100 130 L22 152', 'M100 130 L178 152', 'M100 92 L82 120 L84 150', 'M100 92 L118 120 L116 150'], a: ['M140 60 L140 110', 'M134 66 L140 58 L146 66', 'M134 104 L140 112 L146 104'] },
  'Front Splits': { h: [100, 82], p: ['M100 98 L100 148', 'M100 148 L176 150 L178 138', 'M100 148 L24 152', 'M100 108 L86 130 L84 150', 'M100 108 L114 130 L116 150'] },
  'Standing toe-touch stretch': { h: [128, 134], p: ['M88 78 L88 152 L102 152', 'M88 78 L120 116', 'M120 116 L112 152'] },
  'Seated toe-touch stretch': { h: [122, 108], p: ['M60 148 L160 148 L160 136', 'M60 148 L108 120', 'M108 120 L156 138'] },
  'Seated splits forward': { h: [100, 108], p: ['M100 148 L100 122', 'M100 148 L24 152', 'M100 148 L176 152', 'M100 128 L84 150', 'M100 128 L116 150'], a: ['M140 100 L140 140', 'M134 134 L140 142 L146 134'] },
  'Seated splits': { h: [66, 92], p: ['M100 148 L76 108', 'M100 148 L24 152', 'M100 148 L176 152', 'M76 112 L34 148', 'M76 112 L48 140'] },
  'Butterfly stretch': { h: [100, 80], p: ['M100 96 L100 148', 'M100 148 L54 134 L92 154', 'M100 148 L146 134 L108 154', 'M100 106 L84 128 L96 150', 'M100 106 L116 128 L104 150'] },
  'Teddy bear stretch': { h: [62, 80], p: ['M64 96 L70 148', 'M70 148 L164 150 L164 138', 'M70 148 L110 110 L84 104', 'M65 106 L96 116 L110 110'] },
  'Frog Splits': { h: [100, 86], p: ['M100 100 L100 120', 'M100 120 L50 150 L36 150', 'M100 120 L150 150 L164 150', 'M100 104 L80 130 L80 152', 'M100 104 L120 130 L120 152'] },
  'Frog Splits forward': { h: [100, 86], p: ['M100 100 L100 120', 'M100 120 L50 150 L36 150', 'M100 120 L150 150 L164 150', 'M100 104 L80 130 L80 152', 'M100 104 L120 130 L120 152'], a: ['M176 70 L176 110', 'M170 104 L176 112 L182 104'] },
  'Frog Splits backward': { h: [100, 86], p: ['M100 100 L100 120', 'M100 120 L50 150 L36 150', 'M100 120 L150 150 L164 150', 'M100 104 L80 130 L80 152', 'M100 104 L120 130 L120 152'], a: ['M176 112 L176 72', 'M170 78 L176 70 L182 78'] },
  'Extended frog': { h: [100, 86], p: ['M100 100 L100 120', 'M100 120 L50 150 L36 150', 'M100 120 L180 150', 'M100 104 L80 130 L80 152', 'M100 104 L120 130 L120 152'] },
  'Pigeon Stretch': { h: [68, 72], p: ['M70 88 L95 136', 'M95 136 L62 150 L110 152', 'M95 136 L176 152', 'M74 98 L64 150', 'M74 98 L86 150'] },
  'King pigeon stretch': { h: [94, 70], p: ['M96 86 L100 136', 'M100 136 L64 150 L112 152', 'M100 136 L156 152 L164 104', 'M98 98 L132 94 L160 104', 'M98 98 L70 88'] },
  'Look up neck stretch': { h: [94, 36], p: ['M100 52 L100 96', 'M100 96 L96 152 L82 152', 'M100 96 L106 152 L92 152', 'M100 62 L106 96'], a: ['M70 50 L70 20', 'M64 26 L70 18 L76 26'] },
  'Look down neck stretch': { h: [90, 56], p: ['M100 60 L100 100', 'M100 100 L96 152 L82 152', 'M100 100 L106 152 L92 152', 'M100 68 L106 100'], a: ['M60 40 L60 74', 'M54 68 L60 76 L66 68'] },
  'Head tilt': { h: [86, 44], p: ['M100 58 L100 102', 'M84 62 L116 62', 'M100 102 L86 152', 'M100 102 L114 152', 'M84 62 L78 102', 'M116 62 L122 102'], a: ['M74 18 Q58 26 60 44', 'M54 38 L60 46 L66 40'] },
  'Head rotation': { h: [100, 40], p: ['M100 40 L84 42', 'M100 56 L100 102', 'M84 62 L116 62', 'M100 102 L86 152', 'M100 102 L114 152', 'M84 62 L78 102', 'M116 62 L122 102'], a: ['M74 24 Q100 6 126 24', 'M70 18 L74 26 L82 24'] },
  'Arms in front tank stretch': { h: [106, 46], p: ['M100 100 Q88 80 100 60', 'M100 100 L100 152 L114 152', 'M98 64 L150 70', 'M98 64 L150 74'] },
  'Arm across the body': { h: [100, 40], p: ['M100 56 L100 102', 'M84 62 L116 62', 'M100 102 L86 152', 'M100 102 L114 152', 'M116 62 L70 72', 'M84 62 L84 86 L100 72'] },
  'Hand down the back': { h: [100, 40], p: ['M100 56 L100 102', 'M84 62 L116 62', 'M100 102 L86 152', 'M100 102 L114 152', 'M84 62 L78 26 L94 52', 'M116 62 L112 30 L82 26'] },
  'Kneel over hands in forearm stretch': { h: [66, 80], p: ['M80 92 L116 110', 'M116 110 L112 152 L156 154', 'M80 94 L72 150 L88 152'] },
  'Kneel over reach through shoulder stretch': { h: [60, 142], p: ['M74 138 L130 110', 'M130 110 L130 152 L168 154', 'M78 136 L30 152', 'M110 120 L112 152'] },
  'Spiderman lunge rotation and reach both directions': { h: [72, 74], p: ['M82 88 L106 118', 'M106 118 L72 112 L68 152 L54 152', 'M106 118 L182 150', 'M82 90 L64 150', 'M82 90 L92 30'], a: ['M118 44 Q130 66 114 84', 'M120 50 L118 42 L110 46'] },
}

export const hasStretchFigure = base => !!F[base]

export default function StretchFigure({ base, side = '', colour = '#E6B800', dim = false, size = '100%' }) {
  const f = F[base]
  if (!f) return null
  const mirror = /^right/i.test(side)
  return (
    <svg viewBox="0 0 200 175" width={size} style={{ maxHeight: '100%', opacity: dim ? 0.5 : 1, overflow: 'visible' }} role="img" aria-label={`${base}${side ? ` (${side})` : ''}`}>
      <line x1="14" y1="160" x2="186" y2="160" stroke="#2A2F36" strokeWidth="2" />
      <g transform={mirror ? 'translate(200 0) scale(-1 1)' : undefined}
        fill="none" stroke={colour} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"
        style={{ filter: `drop-shadow(0 0 4px ${colour}) drop-shadow(0 0 10px ${colour}88)` }}>
        <circle cx={f.h[0]} cy={f.h[1]} r="12" />
        {f.p.map((d, k) => <path key={k} d={d} />)}
        {(f.a || []).map((d, k) => <path key={`a${k}`} d={d} strokeWidth="3" strokeDasharray={k === 0 ? '5 5' : undefined} stroke="#F2F2F2" style={{ filter: 'none' }} />)}
      </g>
    </svg>
  )
}
