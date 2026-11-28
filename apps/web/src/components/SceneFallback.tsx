import { useTranslation } from 'react-i18next'

/**
 * Vista 2D cuando no hay WebGL: atardecer, pabellón en silueta y neblina en SVG/CSS.
 * Todo el contenido financiero vive en el DOM, así que nada se pierde sin la escena.
 */
export default function SceneFallback({ note = true }: { note?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="scene-fallback" role="img" aria-label="">
      <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="fb-cielo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c9d1cf" />
            <stop offset="0.55" stopColor="#efe4d2" />
            <stop offset="1" stopColor="#f6d6b0" />
          </linearGradient>
          <radialGradient id="fb-luz" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffc277" stopOpacity="0.9" />
            <stop offset="1" stopColor="#ffc277" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1200" height="700" fill="url(#fb-cielo)" />
        <circle cx="300" cy="470" r="140" fill="url(#fb-luz)" opacity="0.5" />
        <path d="M0 560 Q300 520 600 548 T1200 540 V700 H0Z" fill="#e6dccb" />
        {/* pabellón */}
        <g transform="translate(470 330)" fill="#6a6f76">
          <path d="M-40 80 L130 10 L300 80 Z" />
          <rect x="-10" y="80" width="280" height="150" fill="#5a3f2b" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} x={6 + i * 44} y="100" width="38" height="110" fill="#fbf1de" opacity="0.95" />
          ))}
        </g>
        <path d="M0 610 Q400 590 800 612 T1200 600 V700 H0Z" fill="#ffffff" opacity="0.55" className="fb-niebla" />
      </svg>
      {note && <p className="scene-fallback-note">{t('comun.sinWebgl')}</p>}
    </div>
  )
}
