import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ItemState } from '../data/types'

/** Marca: una gota de savia que nace de una veta. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 64 64" width="28" height="28" aria-hidden="true">
        <path d="M32 6c9 14 16 23 16 32a16 16 0 0 1-32 0c0-9 7-18 16-32z" fill="var(--color-savia)" />
        <path d="M32 22v34M32 38l-7-6M32 47l7-6" stroke="var(--color-sumi)" strokeWidth="3" strokeLinecap="round" fill="none" />
      </svg>
      <span className="font-display text-[1.35rem] font-bold tracking-[0.02em]">Savia</span>
    </span>
  )
}

/**
 * Listón de bambú: la barra de progreso firma de Savia. La savia ámbar llena el listón y su
 * frente respira despacio (único bucle permitido en la vista). Los nudos marcan los niveles.
 */
export function Liston({ value, nodes = [], label, tone = 'noche', size = 'md' }: { value: number; nodes?: number[]; label: string; tone?: 'noche' | 'papel'; size?: 'sm' | 'md' }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className={`liston liston-${tone} liston-${size}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-label={label}>
      <div className="liston-savia" style={{ width: `${v}%` }}>
        {v > 0 && v < 100 && <span className="liston-frente" aria-hidden />}
      </div>
      {nodes.map((n) => (
        <span key={n} className="liston-nudo" style={{ left: `${n}%` }} aria-hidden />
      ))}
    </div>
  )
}

/** Chip de estado: siempre con texto, nunca solo color. */
export function StateChip({ state }: { state: ItemState }) {
  const { t } = useTranslation()
  return (
    <span className={`state-chip is-${state}`}>
      <span className="state-dot" aria-hidden />
      {t(`negocio.estados.${state}`)}
    </span>
  )
}

export function DemoTag({ long }: { long?: boolean }) {
  const { t } = useTranslation()
  return <span className="demo-tag">{long ? t('comun.demoLargo') : t('comun.demo')}</span>
}

/** Diálogo accesible con foco atrapado, Escape y retorno del foco. */
export function Dialog({ open, onClose, title, children, tone = 'papel' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tone?: 'papel' | 'noche' }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const el = ref.current
    const focusables = () => Array.from(el?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? []).filter((x) => !x.hasAttribute('disabled'))
    focusables()[1]?.focus() ?? focusables()[0]?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab') {
        const f = focusables()
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="dialog-veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className={`dialog ${tone === 'papel' ? 'panel' : 'panel-velo'}`} data-no-halo>
        <div className="flex items-start justify-between gap-4">
          <h2 id={id} className="text-xl font-bold leading-snug">{title}</h2>
          <button type="button" className="icon-btn -mr-2 -mt-1" onClick={onClose} aria-label={t('comun.cerrar')}><X size={18} aria-hidden /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  )
}

export function SectionTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      {eyebrow && <p className="eyebrow text-[var(--color-acento-texto)]">{eyebrow}</p>}
      <h1 className="mt-2 text-3xl font-bold md:text-4xl">{title}</h1>
      {children && <p className="mt-2 max-w-2xl text-[var(--color-texto-2)]">{children}</p>}
    </div>
  )
}
