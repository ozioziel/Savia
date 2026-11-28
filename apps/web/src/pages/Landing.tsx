import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowRight, Languages, ShieldCheck } from 'lucide-react'
import { Logo } from '../components/ui'
import SceneFallback from '../components/SceneFallback'
import { useMedia, useReducedMotion } from '../lib/hooks'
import { detectQuality, hasWebGL } from '../lib/quality'
import { money } from '../lib/format'

const LandingCanvas = lazy(() => import('../scenes/LandingCanvas'))

/*
  Landing pública en capítulos sobre una escena fija: el local pasa de vacío a equipado mientras
  avanza la historia. Con movimiento reducido o en pantallas angostas los capítulos se apilan y la
  escena queda quieta y completa. El texto nunca espera al canvas.
*/
export default function Landing() {
  const { t, i18n } = useTranslation()
  const reduced = useReducedMotion()
  const narrow = useMedia('(max-width: 899px)')
  const quality = useMemo(detectQuality, [])
  const gl = useMemo(hasWebGL, [])
  const progress = useRef(0)
  const caps = t('landing.caps', { returnObjects: true }) as { k: string; t: string; p: string }[]
  const [active, setActive] = useState(0)
  const sections = useRef<(HTMLElement | null)[]>([])
  const total = caps.length + 2

  // Progreso del recorrido = posición de scroll. Sin secuestrar el scroll: solo se lee.
  useEffect(() => {
    let raf = 0
    const read = () => {
      raf = 0
      const max = document.documentElement.scrollHeight - window.innerHeight
      progress.current = max > 0 ? window.scrollY / max : 0
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(read) }
    read()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [])

  // Capítulo activo y entrada de cada panel (una sola vez, sin fade-up en todo).
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('is-in')
          const i = Number((e.target as HTMLElement).dataset.i)
          if (e.intersectionRatio > 0.5) setActive(i)
        }
      }),
      { threshold: [0.2, 0.55] },
    )
    sections.current.forEach((s) => s && io.observe(s))
    return () => io.disconnect()
  }, [])

  const goTo = (i: number) => sections.current[i]?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
  const en = i18n.language?.startsWith('en')

  return (
    <div className="landing">
      <a href="#contenido" className="skip-link">{t('comun.saltar')}</a>
      {gl ? (
        <Suspense fallback={<SceneFallback note={false} />}>
          <LandingCanvas progress={progress} reduced={reduced} quality={quality} chip={`${t('landing.etiquetaMeta')} · ${t('landing.etiquetaFalta', { monto: money(3000, 'USD', { compact: true }) })}`} />
        </Suspense>
      ) : (
        <div className="fixed inset-0"><SceneFallback /></div>
      )}
      <div className="landing-veil" aria-hidden />

      <header className="landing-header">
        <Logo />
        <nav className="flex items-center gap-2">
          <button type="button" className="btn btn-sereno !min-h-[40px] !px-3" onClick={() => i18n.changeLanguage(en ? 'es' : 'en')} aria-label={t('comun.idioma')}>
            <Languages size={16} aria-hidden /> {en ? 'ES' : 'EN'}
          </button>
          <Link to="/entrar" className="btn btn-primario !min-h-[40px]">{t('landing.cta')}</Link>
        </nav>
      </header>

      <main id="contenido" className={narrow || reduced ? 'landing-stack' : ''}>
        <section ref={(el) => { sections.current[0] = el }} data-i={0} className="landing-cap landing-hero is-in">
          <div className="landing-copy">
            <p className="eyebrow text-[var(--color-acento-texto)]">{t('landing.eyebrow')}</p>
            <h1 className="mt-4 text-[clamp(2.4rem,5.4vw,4.6rem)] font-bold leading-[1.04]">{t('landing.titulo')}</h1>
            <p className="mt-5 max-w-[34rem] text-[1.06rem] leading-relaxed text-[var(--color-texto-2)]">{t('landing.lead')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/entrar" className="btn btn-primario">{t('landing.cta')} <ArrowRight size={17} aria-hidden /></Link>
              <button type="button" className="btn btn-sereno" onClick={() => goTo(1)}>{t('landing.ctaSec')} <ArrowDown size={17} aria-hidden /></button>
            </div>
          </div>
        </section>

        {caps.map((c, i) => (
          <section key={c.k} ref={(el) => { sections.current[i + 1] = el }} data-i={i + 1} className="landing-cap" aria-labelledby={`cap-${i}`}>
            <div className="landing-copy">
              <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-acento-texto)]">{String(i + 1).padStart(2, '0')} / {String(caps.length).padStart(2, '0')} · {c.k.toUpperCase()}</p>
              <h2 id={`cap-${i}`} className="mt-3 text-[clamp(1.9rem,3.6vw,3rem)] font-bold leading-[1.08]">{c.t}</h2>
              <p className="mt-4 text-[1.04rem] leading-relaxed text-[var(--color-texto-2)]">{c.p}</p>
            </div>
          </section>
        ))}

        <section ref={(el) => { sections.current[caps.length + 1] = el }} data-i={caps.length + 1} className="landing-cap landing-final">
          <div className="landing-copy panel-velo mx-auto p-8 text-center md:p-10">
            <h2 className="text-[clamp(2rem,4vw,3.4rem)] font-bold leading-[1.08]">{t('landing.cierreT')}</h2>
            <p className="mt-4 text-[var(--color-texto-2)]">{t('landing.cierreP')}</p>
            <Link to="/entrar" className="btn btn-primario mt-8">{t('landing.cta')} <ArrowRight size={17} aria-hidden /></Link>
            <p className="mt-10 inline-flex items-center gap-2 text-sm text-[var(--color-texto-2)]"><ShieldCheck size={16} aria-hidden /> {t('landing.seguridad')}</p>
          </div>
        </section>
      </main>

      {!(narrow || reduced) && (
        <nav className="cap-dots" aria-label={t('landing.capitulo', { n: active + 1, t: total })}>
          {Array.from({ length: total }, (_, i) => (
            <button key={i} type="button" className="cap-dot" aria-current={active === i ? 'step' : undefined} aria-label={i === 0 ? 'Savia' : i <= caps.length ? `${i}. ${caps[i - 1].k}` : t('landing.cierreT')} onClick={() => goTo(i)} />
          ))}
          <button type="button" className="cap-skip" onClick={() => goTo(total - 1)}>{t('landing.irFinal')}</button>
        </nav>
      )}
      <footer className="landing-footer">{t('landing.pie')}</footer>
    </div>
  )
}
