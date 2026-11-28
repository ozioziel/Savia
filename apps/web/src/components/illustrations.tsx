/*
  Ilustraciones propias de Savia (SVG). Misma paleta que el jardín: madera oscura #302820,
  bambú #8A6A48, arena #E8DDC7, oro #AD8045, sakura #CDA3A0 y bermellón #B5462E.
  El movimiento es ambiental y lento (clases .sway / .vapor / .grow en identity.css) y se apaga
  con movimiento reducido. Todas son decorativas: aria-hidden.
*/

/** Puesto de mercado japonés: tejadillo, noren, faroles que se mecen y vapor de una tetera. */
export function MarketStall({ className = '', accent = '#b5462e' }: { className?: string; accent?: string }) {
  return (
    <svg viewBox="0 0 440 280" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ms-techo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a4f55" /><stop offset="1" stopColor="#2a2d31" /></linearGradient>
        <linearGradient id="ms-madera" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#5b4430" /><stop offset="1" stopColor="#3d2e22" /></linearGradient>
        <radialGradient id="ms-luz" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#ffcf8a" stopOpacity=".55" /><stop offset="1" stopColor="#ffcf8a" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="220" cy="262" rx="190" ry="12" fill="#000" opacity=".18" />
      {/* postes y mostrador */}
      <rect x="62" y="70" width="12" height="190" fill="url(#ms-madera)" />
      <rect x="366" y="70" width="12" height="190" fill="url(#ms-madera)" />
      <rect x="52" y="186" width="336" height="22" rx="3" fill="#8a6a48" />
      <rect x="58" y="208" width="324" height="52" fill="#3d2e22" />
      {Array.from({ length: 14 }, (_, i) => <rect key={i} x={66 + i * 23} y="212" width="12" height="44" fill="#5b4430" />)}
      {/* tejadillo con curva */}
      <path d="M18 78 Q220 30 422 78 L404 94 Q220 56 36 94 Z" fill="url(#ms-techo)" />
      <path d="M30 92 Q220 54 410 92" stroke="#ad8045" strokeWidth="2" fill="none" opacity=".7" />
      {/* noren */}
      <g className="sway-slow" style={{ transformOrigin: '220px 96px' }}>
        {[0, 1, 2].map((i) => <rect key={i} x={142 + i * 54} y="96" width="50" height="62" fill={accent} style={{ transition: 'fill 600ms ease' }} />)}
        <path d="M220 110c8 12 12 18 12 24a12 12 0 0 1-24 0c0-6 4-12 12-24z" fill="#f6efe3" />
      </g>
      {/* faroles */}
      {[96, 344].map((x, i) => (
        <g key={x} className="sway" style={{ transformOrigin: `${x}px 94px`, animationDelay: `${-i * 1.7}s` }}>
          <line x1={x} y1="94" x2={x} y2="112" stroke="#2a2420" strokeWidth="2" />
          <circle cx={x} cy="140" r="40" fill="url(#ms-luz)" />
          <rect x={x - 13} y="110" width="26" height="5" rx="2" fill="#2a2420" />
          <ellipse cx={x} cy="134" rx="16" ry="20" fill="#d8643a" />
          <path d={`M${x - 15} 128h30M${x - 16} 136h32M${x - 15} 144h30`} stroke="#f2a072" strokeWidth="1.2" opacity=".7" />
          <rect x={x - 12} y="152" width="24" height="5" rx="2" fill="#2a2420" />
        </g>
      ))}
      {/* mercancía: sacos, frascos, tetera */}
      <ellipse cx="118" cy="182" rx="30" ry="16" fill="#b39673" />
      <path d="M92 182q26-34 52 0" fill="#c4a37c" />
      <rect x="164" y="156" width="22" height="30" rx="5" fill="#bcd0cc" opacity=".9" />
      <rect x="167" y="168" width="16" height="16" rx="3" fill="#6a4126" />
      <rect x="192" y="160" width="20" height="26" rx="5" fill="#bcd0cc" opacity=".9" />
      <rect x="195" y="171" width="14" height="13" rx="3" fill="#6a4126" />
      <path d="M262 186q0-30 30-30t30 30z" fill="#c27a48" />
      <path d="M322 168q16-4 18-16" stroke="#c27a48" strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="292" cy="152" r="5" fill="#c27a48" />
      <g className="vapor">
        <path d="M338 146q-8-12 0-22t0-22" stroke="#fffaf2" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".7" />
        <path d="M350 150q-8-12 0-22t0-20" stroke="#fffaf2" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".5" />
      </g>
    </svg>
  )
}

/**
 * Semilla que crece por etapas (0 semilla · 1 raíces · 2 brote · 3 hojas · 4 arbolito · 5 en flor).
 * Cada parte aparece con transición: la creación de un negocio se siente como plantar algo.
 */
export function Seedling({ stage, className = '' }: { stage: number; className?: string }) {
  const on = (k: number) => (stage >= k ? 'is-on' : '')
  return (
    <svg viewBox="0 0 240 260" className={`seedling ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id="sd-halo" cx=".5" cy=".55" r=".5"><stop offset="0" stopColor="#e3a857" stopOpacity=".35" /><stop offset="1" stopColor="#e3a857" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="120" cy="150" r="110" fill="url(#sd-halo)" className={`sd-halo ${stage >= 5 ? 'is-bloom' : ''}`} />
      {/* maceta de cerámica y tierra */}
      <path d="M62 196h116l-12 52H74z" fill="#5b4430" />
      <path d="M56 188h128v12H56z" fill="#3d2e22" />
      <ellipse cx="120" cy="192" rx="60" ry="8" fill="#2a2018" />
      {/* raíces */}
      <g className={`sd-part sd-raices ${on(1)}`}>
        <path d="M120 196q-6 18-22 26M120 196q4 16 18 28M120 196q0 18 2 34" stroke="#ad8045" strokeWidth="2.5" fill="none" strokeLinecap="round" pathLength={1} />
      </g>
      {/* semilla */}
      <ellipse cx="120" cy="188" rx="9" ry="6" fill="#e3a857" className={`sd-semilla ${stage >= 2 ? 'is-hidden' : ''}`} />
      {/* tallo */}
      <path d="M120 190q-2-40 4-78q4-24 0-46" stroke="#8a6a48" strokeWidth="5" fill="none" strokeLinecap="round" pathLength={1} className={`sd-part sd-tallo ${on(2)} ${stage >= 4 ? 'is-full' : ''}`} />
      {/* primeras hojas */}
      <g className={`sd-part sd-hojas ${on(3)}`}>
        <path d="M122 150q-30-6-38-30q26-2 38 30z" fill="#a7a57a" />
        <path d="M124 136q26-14 40-2q-18 18-40 2z" fill="#8f9a6a" />
      </g>
      {/* copa del arbolito */}
      <g className={`sd-part sd-copa ${on(4)}`}>
        <circle cx="104" cy="84" r="28" fill="#cda3a0" />
        <circle cx="138" cy="74" r="32" fill="#d8aaa6" />
        <circle cx="122" cy="56" r="24" fill="#e3b8b4" />
        <circle cx="150" cy="100" r="20" fill="#cda3a0" />
      </g>
      {/* flores y pétalos */}
      <g className={`sd-part sd-flor ${on(5)}`}>
        {[[96, 70], [146, 60], [124, 44], [158, 96], [110, 98]].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-5" rx="3" ry="5" fill="#fff4f2" transform={`rotate(${a})`} />)}
            <circle r="2" fill="#e3a857" />
          </g>
        ))}
        <ellipse cx="70" cy="150" rx="3" ry="5" fill="#f2c9c6" className="petalo" />
        <ellipse cx="178" cy="132" rx="3" ry="5" fill="#f2c9c6" className="petalo" style={{ animationDelay: '-2s' }} />
      </g>
    </svg>
  )
}

/** Dos tazas de té humeantes: estado vacío de Mensajes. */
export function EmptyTea({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 150" className={className} aria-hidden="true">
      <ellipse cx="110" cy="132" rx="90" ry="8" fill="#000" opacity=".1" />
      <rect x="20" y="118" width="180" height="10" rx="4" fill="#8a6a48" />
      {[[70, '#3f5678'], [146, '#b5462e']].map(([x, c]) => (
        <g key={x as number}>
          <path d={`M${(x as number) - 26} 82h52l-6 36h-40z`} fill="#f6efe3" />
          <path d={`M${(x as number) - 26} 82h52v6h-52z`} fill={c as string} />
          <g className="vapor">
            <path d={`M${(x as number) - 6} 74q-6-10 0-18t0-18`} stroke="#cdbfa8" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d={`M${(x as number) + 6} 76q-6-10 0-16t0-16`} stroke="#cdbfa8" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity=".7" />
          </g>
        </g>
      ))}
    </svg>
  )
}

/** Canasta vacía con una hoja: estado vacío del Marketplace. */
export function EmptyBasket({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} aria-hidden="true">
      <ellipse cx="100" cy="126" rx="80" ry="7" fill="#000" opacity=".1" />
      <path d="M40 70h120l-14 54H54z" fill="#b39673" />
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${50 + i * 20} 72l-4 50`} stroke="#8a6a48" strokeWidth="2" />)}
      <path d="M58 70q42-60 84 0" stroke="#8a6a48" strokeWidth="5" fill="none" />
      <path d="M120 48q24-16 34 2q-18 12-34-2z" fill="#cda3a0" className="sway-slow" style={{ transformOrigin: '120px 48px' }} />
    </svg>
  )
}

/** Sello hanko con iniciales: identidad de cada proveedor. */
export function Hanko({ name, color = '#b5462e', size = 44 }: { name: string; color?: string; size?: number }) {
  const ini = name.split(/\s+/).filter((w) => w.length > 2).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || name.slice(0, 2).toUpperCase()
  return (
    <svg viewBox="0 0 44 44" width={size} height={size} aria-hidden="true" className="hanko">
      <rect x="2" y="2" width="40" height="40" rx="7" fill="none" stroke={color} strokeWidth="2.5" />
      <rect x="6" y="6" width="32" height="32" rx="4" fill={color} opacity=".1" />
      <text x="22" y="28" textAnchor="middle" fontFamily="Shippori Mincho B1, serif" fontWeight="700" fontSize="16" fill={color}>{ini}</text>
    </svg>
  )
}
