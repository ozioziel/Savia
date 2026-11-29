import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/*
  Marca de Savia: una casa de techo curvo (machiya) sobre su base, con dos brotes a los lados.
  El mismo dibujo sirve de logo, favicon y pantalla de carga (que lo "construye" pieza a pieza).
*/

const GOLD = '#a67c41'

/** Piezas del dibujo, en el sistema de coordenadas 190 300 880 480. */
function MarkParts({ animated = false }: { animated?: boolean }) {
  const a = (cls: string) => (animated ? cls : undefined)
  const sprout = (
    <g className={a('ld-sprout')}>
      <path d="M241 768 V672 Q240 660 236 650" stroke={GOLD} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M240 706 Q216 678 196 673 Q205 701 240 706 Z" fill={GOLD} />
      <path d="M243 713 Q263 690 289 688 Q273 713 243 713 Z" fill={GOLD} />
      <path d="M237 668 Q241 641 266 632 Q265 660 237 668 Z" fill={GOLD} />
    </g>
  )
  return (
    <>
      <rect className={a('ld-base')} x="285" y="728" width="682" height="40" fill={GOLD} />
      <path
        className={a('ld-body')}
        fill={GOLD}
        fillRule="evenodd"
        d="M338 525 H915 V718 H680 V590 H572 V718 H338 Z
           M380 560 h21 v132 h-21 Z M419 560 h21 v132 h-21 Z M458 560 h21 v132 h-21 Z M497 560 h21 v132 h-21 Z
           M734 560 h21 v132 h-21 Z M773 560 h21 v132 h-21 Z M812 560 h21 v132 h-21 Z M851 560 h21 v132 h-21 Z"
      />
      {animated && (
        <g className="ld-lights" fill="#f2c477">
          {[380, 419, 458, 497, 734, 773, 812, 851].map((x, i) => <rect key={x} x={x} y="560" width="21" height="132" style={{ animationDelay: `${0.95 + i * 0.07}s` }} />)}
        </g>
      )}
      <g className={a('ld-roof')}>
        <path d="M498 340 H755 C820 400 920 470 1032 492 C1018 508 1000 515 985 515 H268 C252 515 232 508 216 492 C330 470 432 400 498 340 Z" fill={GOLD} />
        <path d="M465 312 H790 L785 340 H470 Z" fill={GOLD} />
      </g>
      {sprout}
      <g transform="translate(1252 0) scale(-1 1)">{sprout}</g>
    </>
  )
}

export function SaviaMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="190 300 880 480" width={size * (880 / 480)} height={size} className={className} aria-hidden="true">
      <MarkParts />
    </svg>
  )
}

/**
 * Pantalla de carga: la casa se levanta (base, muros, techo), las ventanas se encienden una a una
 * y los brotes crecen; luego respira y vuelve a empezar. Con movimiento reducido, solo aparece.
 */
export function SaviaLoader({ label, tone = 'papel', className = '' }: { label?: string; tone?: 'papel' | 'noche'; className?: string }) {
  const { t } = useTranslation()
  const frases = t('carga.frases', { returnObjects: true }) as string[]
  const [i, setI] = useState(0)
  useEffect(() => {
    if (label) return
    const id = setInterval(() => setI((n) => (n + 1) % frases.length), 2200)
    return () => clearInterval(id)
  }, [label, frases.length])
  return (
    <div className={`savia-loader ${tone === 'noche' ? 'is-noche' : ''} ${className}`} role="status" aria-live="polite">
      <div className="savia-loader-sun" aria-hidden />
      <svg viewBox="190 300 880 480" className="savia-loader-mark" aria-hidden="true"><MarkParts animated /></svg>
      <p className="savia-loader-word">Savia</p>
      <p key={label ?? i} className="savia-loader-text">{label ?? frases[i]}</p>
    </div>
  )
}
