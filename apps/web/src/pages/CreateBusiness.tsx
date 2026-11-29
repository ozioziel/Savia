import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, Check, Loader2, Sparkles, Trash2 } from 'lucide-react'
import { useScene } from '../scenes/sceneStore'
import { useDemo } from '../data/store'
import { useReducedMotion, useTimers } from '../lib/hooks'
import { money } from '../lib/format'
import type { Business, L as LText, Offer } from '../data/types'
import { apiEnabled, planJob, requestPlan } from '../data/api'
import { useL } from '../i18n'
import { Seedling } from '../components/illustrations'

/*
  Crear negocio: formulario conversacional por etapas (tarjetas, entradas breves), no un
  formulario largo. El panel es papel sólido: nada de escena viva detrás de lo que se escribe.
  Las fases de investigación son las reales del backend; en esta demo se simulan y se dice.
*/

type Phase = 'preguntas' | 'mentor' | 'interpretacion' | 'investigando' | 'plan' | 'plantada'

interface Answers {
  idea: string
  sinIdea: boolean
  ciudad: string
  modo: number
  habilidades: number[]
  recursos: number[]
  capital: string
  ahorro: string
  alcance: string
  cuando: number
  mentor: string[]
}

type PlanMode = 'ia' | 'parcial' | 'demo'
interface Source { title: string; url: string; priceMinor: number; observedAt: string }
interface Row { level: LText; name: LText; v: number; estimated: boolean; sources: Source[] }
interface PlanResult { mode: PlanMode; name?: string; kind: LText; levels: { title: LText; items: { name: LText; priceMinor: number; estimated: boolean; sources: Source[] }[] }[]; assumptions: string[] }

const lvl = (es: string, en: string, v: number): Row => ({ level: { es, en }, name: { es, en }, v, estimated: true, sources: [] })
/** Plantilla de ejemplo (sin IA): la ruta de la cafetería piloto. */
const TEMPLATE: Row[] = [
  lvl('Utensilios y materiales básicos', 'Basic tools and supplies', 10_000),
  lvl('Cafetera y equipamiento', 'Espresso machine and equipment', 40_500),
  lvl('Inventario inicial', 'Starting inventory', 25_000),
  lvl('Mobiliario', 'Furniture', 50_000),
  lvl('Capital operativo', 'Working capital', 24_500),
]
const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }

const initial: Answers = { idea: '', sinIdea: false, ciudad: 'La Paz, Bolivia', modo: 0, habilidades: [], recursos: [], capital: '150', ahorro: '120', alcance: '', cuando: 1, mentor: ['', ''] }

export default function CreateBusiness() {
  const { t } = useTranslation()
  const L = useL()
  const setView = useScene((s) => s.setView)
  const addBusiness = useDemo((s) => s.addBusiness)
  const role = useDemo((s) => s.role)
  const nav = useNavigate()
  const reduced = useReducedMotion()
  const later = useTimers()
  const [phase, setPhase] = useState<Phase>('preguntas')
  const [step, setStep] = useState(0)
  const [a, setA] = useState<Answers>(initial)
  const [done, setDone] = useState(0)
  const [name, setName] = useState('')
  const [created, setCreated] = useState<string | null>(null)

  useEffect(() => { setView('crear') }, [setView])

  const etapas = t('crear.etapas', { returnObjects: true }) as string[]
  const secuencia = t('crear.secuencia', { returnObjects: true }) as string[]
  // La semilla crece con el proceso real: idea → análisis → objetivos → parcela → crecimiento.
  const seed = phase === 'preguntas' ? (step >= 3 ? 1 : 0) : phase === 'mentor' || phase === 'interpretacion' ? 1 : phase === 'investigando' ? 2 + Math.min(2, Math.floor(done / 2)) : phase === 'plan' ? 4 : 5
  const seqIdx = phase === 'preguntas' || phase === 'mentor' || phase === 'interpretacion' ? 0 : phase === 'investigando' ? 1 : phase === 'plan' ? 2 : 4
  const fases = t('crear.fases', { returnObjects: true }) as string[]
  const modos = t('crear.modos', { returnObjects: true }) as string[]
  const habilidades = t('crear.habilidades', { returnObjects: true }) as string[]
  const recursos = t('crear.recursos', { returnObjects: true }) as string[]
  const cuandos = t('crear.cuandos', { returnObjects: true }) as string[]
  // Preguntas del mentor según la idea: las de café solo tienen sentido para una cafetería.
  const isCafeIdea = /caf[eé]|coffee/i.test(a.idea) || a.sinIdea
  const mentorQs = t(isCafeIdea ? 'crear.mentorCafe' : 'crear.mentor', { returnObjects: true }) as string[]

  const toggle = (key: 'habilidades' | 'recursos', i: number) =>
    setA((x) => ({ ...x, [key]: x[key].includes(i) ? x[key].filter((v) => v !== i) : [...x[key], i] }))

  const canNext = step === 0 ? a.idea.trim().length > 3 || a.sinIdea : step === 1 ? a.ciudad.trim().length > 1 : true

  // Plan: una fila por objeto, agrupada por nivel. Sin API es la plantilla de ejemplo (y se dice).
  const [rows, setRows] = useState<Row[]>(TEMPLATE)
  const [mode, setMode] = useState<PlanMode>('demo')
  const [assumptions, setAssumptions] = useState<string[]>([])
  const [kind, setKind] = useState<LText | null>(null)
  const [aiError, setAiError] = useState(false)
  const total = rows.reduce((s, r) => s + r.v, 0)
  const groups = [...new Set(rows.map((r) => r.level.es))].map((es) => ({ level: rows.find((r) => r.level.es === es)!.level, rows: rows.filter((r) => r.level.es === es) }))
  const sourceCount = rows.reduce((s, r) => s + r.sources.length, 0)

  const simulate = () => {
    const step = reduced ? 150 : 1100
    fases.forEach((_, i) => later(() => setDone(i + 1), step * (i + 1)))
    later(() => setPhase('plan'), step * (fases.length + 1))
  }

  const startResearch = async () => {
    setPhase('investigando')
    setDone(0)
    setAiError(false)
    if (!apiEnabled() || !role) { setRows(TEMPLATE); setMode('demo'); simulate(); return }
    try {
      const { jobId } = await requestPlan(role, {
        idea: a.idea, sinIdea: a.sinIdea, city: a.ciudad, mode: a.modo, skills: a.habilidades.map((i) => habilidades[i]), resources: a.recursos.map((i) => recursos[i]),
        capitalMinor: Math.round(Number(a.capital || 0) * 100), monthlyMinor: Math.round(Number(a.ahorro || 0) * 100), scope: a.alcance, when: cuandos[a.cuando],
        // Pregunta y respuesta juntas: sin la pregunta, la IA no sabe a qué responde cada texto.
        mentor: mentorQs.map((q, i) => (a.mentor[i]?.trim() ? `${q} ${a.mentor[i].trim()}`.slice(0, 300) : '')).filter(Boolean),
      })
      // Las fases de la web siguen a las del servidor (0 interpretar … 4 listo).
      const toDone = [1, 2, 3, 5, 6]
      for (let i = 0; i < 90; i++) {
        await new Promise((r) => setTimeout(r, 1000))
        const job = await planJob(role, jobId)
        setDone(toDone[Math.min(4, job.phase)])
        if (job.status === 'error') throw new Error(job.error)
        if (job.status === 'listo' && job.result) {
          const res = job.result as PlanResult
          setRows(res.levels.flatMap((l) => l.items.map((it) => ({ level: l.title, name: it.name, v: it.priceMinor, estimated: it.estimated, sources: it.sources }))))
          setMode(res.mode)
          setKind(res.kind)
          if (res.name) setName((n) => n.trim() ? n : res.name!)
          setAssumptions(res.assumptions)
          setPhase('plan')
          return
        }
      }
      throw new Error('tiempo')
    } catch {
      setAiError(true)
      setRows(TEMPLATE)
      setMode('demo')
      setPhase('plan')
    }
  }

  const accept = () => {
    const id = `negocio-${Date.now().toString(36)}`
    const isCafe = /caf|coffee/i.test(a.idea) || a.sinIdea
    const b: Business = {
      id,
      name: name.trim() || (isCafe ? 'Mi cafetería' : 'Mi negocio'),
      kind: kind ?? (isCafe ? { es: 'Cafetería pequeña', en: 'Small coffee shop' } : { es: 'Negocio nuevo', en: 'New business' }),
      scene: 'pabellon',
      city: a.ciudad,
      currency: 'USD',
      goalMinor: total,
      createdAt: new Date().toISOString(),
      vault: { depositedMinor: 0, withdrawnMinor: 0, availableMinor: 0, reservedMinor: 0, spentMinor: 0 },
      levels: groups.map((g, i) => ({ id: `${id}-n${i + 1}`, index: i + 1, title: g.level, targetMinor: g.rows.reduce((s, r) => s + r.v, 0) })),
      items: groups.flatMap((g, i) => g.rows.map((r) => ({ id: `${id}-i${rows.indexOf(r) + 1}`, levelId: `${id}-n${i + 1}`, name: r.name, priceMinor: r.v, state: 'ahorrando' as const }))),
    }
    // Las fuentes de la investigación pasan al mercado como «resultados de internet» (sin verificar).
    const offers: Offer[] = rows.flatMap((r, k) => r.sources.map((src, j) => ({ id: `r${k + 1}-${j + 1}`, itemId: `${id}-i${k + 1}`, source: 'web' as const, title: { es: src.title, en: src.title }, seller: hostOf(src.url), priceMinor: src.priceMinor, currency: 'USD', url: src.url, observedAt: src.observedAt })))
    addBusiness(b, offers)
    setCreated(id)
    setPhase('plantada')
  }

  return (
    <div className="world-overlay is-create">
      <section className="create-card" aria-labelledby="crear-t" data-no-halo>
        <aside className="create-side" aria-hidden="true">
          <Seedling stage={seed} className="create-seed" />
          <ol className="create-seq">
            {secuencia.map((x, i) => <li key={x} className={i < seqIdx ? 'is-done' : i === seqIdx ? 'is-now' : ''}><span>{i + 1}</span>{x}</li>)}
          </ol>
        </aside>
        <div className="create-main">
        <Link to="/app/negocios" className="back-link back-link"><ArrowLeft size={15} aria-hidden /> {t('mundo.verTodos')}</Link>

        {phase === 'preguntas' && (
          <>
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-xs font-mono tracking-[0.16em] text-[var(--color-acento-texto)]">{t('crear.paso', { n: step + 1, t: 6 })} · {etapas[step].toUpperCase()}</p>
            </div>
            <ol className="steps" aria-hidden>
              {etapas.map((e, i) => <li key={e} className={i < step ? 'is-done' : i === step ? 'is-now' : ''} />)}
            </ol>

            <div key={step} className="step-body">
              {step === 0 && (
                <>
                  <h1 id="crear-t" className="text-[2rem] font-bold leading-tight">{t('crear.q1')}</h1>
                  <p className="mt-1 text-[var(--color-texto-2)]">{t('crear.q1p')}</p>
                  <label htmlFor="idea" className="sr-only">{t('crear.q1')}</label>
                  <textarea id="idea" className="textarea mt-5" rows={4} placeholder={t('crear.q1ph')} value={a.idea} onChange={(e) => setA({ ...a, idea: e.target.value, sinIdea: false })} />
                  <button type="button" className={`pick mt-3 ${a.sinIdea ? 'is-on' : ''}`} aria-pressed={a.sinIdea} onClick={() => setA({ ...a, sinIdea: !a.sinIdea })}>
                    <Sparkles size={16} aria-hidden /> {t('crear.sinIdea')}
                  </button>
                </>
              )}
              {step === 1 && (
                <>
                  <h1 id="crear-t" className="text-[2rem] font-bold leading-tight">{t('crear.q2')}</h1>
                  <label htmlFor="ciudad" className="field-label mt-5">{t('crear.ciudad')}</label>
                  <div className="field"><input id="ciudad" value={a.ciudad} onChange={(e) => setA({ ...a, ciudad: e.target.value })} /></div>
                  <p className="field-label mt-5">{t('crear.modalidad')}</p>
                  <div className="pick-grid" role="radiogroup" aria-label={t('crear.modalidad')}>
                    {modos.map((m, i) => <button key={m} type="button" role="radio" aria-checked={a.modo === i} className={`pick ${a.modo === i ? 'is-on' : ''}`} onClick={() => setA({ ...a, modo: i })}>{m}</button>)}
                  </div>
                </>
              )}
              {step === 2 && (
                <>
                  <h1 id="crear-t" className="text-[2rem] font-bold leading-tight">{t('crear.q3')}</h1>
                  <p className="mt-1 text-[var(--color-texto-2)]">{t('crear.q3p')}</p>
                  <div className="pick-grid mt-5">
                    {habilidades.map((h, i) => <button key={h} type="button" aria-pressed={a.habilidades.includes(i)} className={`pick ${a.habilidades.includes(i) ? 'is-on' : ''}`} onClick={() => toggle('habilidades', i)}>{a.habilidades.includes(i) && <Check size={15} aria-hidden />}{h}</button>)}
                  </div>
                </>
              )}
              {step === 3 && (
                <>
                  <h1 id="crear-t" className="text-[2rem] font-bold leading-tight">{t('crear.q4')}</h1>
                  <p className="mt-1 text-[var(--color-texto-2)]">{t('crear.q4p')}</p>
                  <div className="pick-grid mt-5">
                    {recursos.map((h, i) => <button key={h} type="button" aria-pressed={a.recursos.includes(i)} className={`pick ${a.recursos.includes(i) ? 'is-on' : ''}`} onClick={() => toggle('recursos', i)}>{a.recursos.includes(i) && <Check size={15} aria-hidden />}{h}</button>)}
                  </div>
                </>
              )}
              {step === 4 && (
                <>
                  <h1 id="crear-t" className="text-[2rem] font-bold leading-tight">{t('crear.q5')}</h1>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="capital" className="field-label">{t('crear.capital')}</label>
                      <div className="field"><span aria-hidden>$</span><input id="capital" inputMode="decimal" className="tabular" value={a.capital} onChange={(e) => setA({ ...a, capital: e.target.value })} /></div>
                    </div>
                    <div>
                      <label htmlFor="ahorro" className="field-label">{t('crear.ahorroMes')}</label>
                      <div className="field"><span aria-hidden>$</span><input id="ahorro" inputMode="decimal" className="tabular" value={a.ahorro} onChange={(e) => setA({ ...a, ahorro: e.target.value })} /></div>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-[var(--color-texto-2)]">{t('crear.moneda')}: USD</p>
                </>
              )}
              {step === 5 && (
                <>
                  <h1 id="crear-t" className="text-[2rem] font-bold leading-tight">{t('crear.q6')}</h1>
                  <p className="mt-1 text-[var(--color-texto-2)]">{t('crear.q6p')}</p>
                  <label htmlFor="alcance" className="sr-only">{t('crear.q6')}</label>
                  <textarea id="alcance" className="textarea mt-5" rows={3} placeholder={t('crear.q6ph')} value={a.alcance} onChange={(e) => setA({ ...a, alcance: e.target.value })} />
                  <p className="field-label mt-5">{t('crear.cuando')}</p>
                  <div className="pick-grid" role="radiogroup" aria-label={t('crear.cuando')}>
                    {cuandos.map((m, i) => <button key={m} type="button" role="radio" aria-checked={a.cuando === i} className={`pick ${a.cuando === i ? 'is-on' : ''}`} onClick={() => setA({ ...a, cuando: i })}>{m}</button>)}
                  </div>
                </>
              )}
            </div>

            <div className="mt-8 flex items-center justify-between gap-3">
              <button type="button" className="btn border border-[var(--color-borde)]" disabled={step === 0} onClick={() => setStep((s) => s - 1)}><ArrowLeft size={16} aria-hidden />{t('comun.volver')}</button>
              <button type="button" className="btn btn-tinta" disabled={!canNext} onClick={() => (step < 5 ? setStep((s) => s + 1) : setPhase('mentor'))}>{t('comun.continuar')}<ArrowRight size={16} aria-hidden /></button>
            </div>
          </>
        )}

        {phase === 'mentor' && (
          <div className="step-body mt-4">
            <p className="eyebrow text-[var(--color-acento-texto)]">Mentor</p>
            <h1 id="crear-t" className="mt-2 text-[1.8rem] font-bold leading-tight">{t('crear.mentorT')}</h1>
            {mentorQs.map((q, i) => (
              <div key={q} className="mt-5">
                <label htmlFor={`m${i}`} className="field-label">{q}</label>
                <div className="field"><input id={`m${i}`} value={a.mentor[i]} onChange={(e) => setA({ ...a, mentor: a.mentor.map((v, k) => (k === i ? e.target.value : v)) })} /></div>
              </div>
            ))}
            <div className="mt-8 flex justify-between gap-3">
              <button type="button" className="btn border border-[var(--color-borde)]" onClick={() => setPhase('preguntas')}><ArrowLeft size={16} aria-hidden />{t('comun.volver')}</button>
              <button type="button" className="btn btn-tinta" onClick={() => setPhase('interpretacion')}>{t('comun.continuar')}<ArrowRight size={16} aria-hidden /></button>
            </div>
          </div>
        )}

        {phase === 'interpretacion' && (
          <div className="step-body mt-4">
            <h1 id="crear-t" className="text-[1.8rem] font-bold leading-tight">{t('crear.interpretacion')}</h1>
            <ul className="summary mt-5">
              <li><strong>{etapas[0]}:</strong> {a.sinIdea ? t('crear.sinIdea') : a.idea || '—'}</li>
              <li><strong>{etapas[1]}:</strong> {a.ciudad} · {modos[a.modo]}</li>
              <li><strong>{etapas[2]}:</strong> {a.habilidades.map((i) => habilidades[i]).join(', ') || '—'}</li>
              <li><strong>{etapas[3]}:</strong> {a.recursos.map((i) => recursos[i]).join(', ') || '—'}</li>
              <li><strong>{etapas[4]}:</strong> <span className="tabular">${a.capital} · ${a.ahorro}/mes</span></li>
              <li><strong>{etapas[5]}:</strong> {a.alcance || '—'} · {cuandos[a.cuando]}</li>
            </ul>
            <div className="mt-8 flex justify-between gap-3">
              <button type="button" className="btn border border-[var(--color-borde)]" onClick={() => { setPhase('preguntas'); setStep(0) }}>{t('crear.corregir')}</button>
              <button type="button" className="btn btn-tinta" onClick={() => void startResearch()}><Sparkles size={16} aria-hidden />{t('crear.investigar')}</button>
            </div>
          </div>
        )}

        {phase === 'investigando' && (
          <div className="step-body mt-4" aria-busy="true">
            <div className="research-orb" aria-hidden><span /><span /><span /></div>
            <ol className="phases" aria-live="polite">
              {fases.map((f, i) => (
                <li key={f} className={i < done ? 'is-done' : i === done ? 'is-now' : ''}>
                  <span className="phase-mark" aria-hidden>{i < done ? <Check size={14} /> : i === done ? <Loader2 size={14} className="animate-spin" /> : null}</span>
                  {f}
                </li>
              ))}
            </ol>
            <p className="mt-6 text-xs text-[var(--color-texto-2)]">{apiEnabled() ? t('crear.fasesNotaApi') : <><span className="demo-tag mr-2">{t('comun.demo')}</span>{t('crear.fasesNota')}</>}</p>
          </div>
        )}

        {phase === 'plan' && (
          <div className="step-body mt-4">
            <h1 id="crear-t" className="text-[1.8rem] font-bold leading-tight">{t('crear.planT', { nombre: name || '…' })}</h1>
            <p className="mt-1 text-[var(--color-texto-2)]">{t('crear.planP')}</p>
            <label htmlFor="nombre" className="field-label mt-5">{t('crear.nombre')}</label>
            <div className="field"><input id="nombre" value={name} onChange={(e) => setName(e.target.value)} placeholder="Café Umbral" /></div>
            <p className={`plan-mode is-${mode}`}>{aiError ? t('crear.errorIA') : t(`crear.modo.${mode}`)}{sourceCount > 0 && <> · {t('crear.fuentes', { n: sourceCount })}</>}</p>
            <ol className="plan-levels mt-4">
              {groups.map((g, gi) => (
                <li key={g.level.es} className="plan-group">
                  <p className="plan-group-t"><span className="font-mono text-xs text-[var(--color-acento-texto)]">{String(gi + 1).padStart(2, '0')}</span> {L(g.level)}</p>
                  <ul>
                    {g.rows.map((r) => {
                      const i = rows.indexOf(r)
                      return (
                        <li key={i} className="plan-row">
                          <span className="min-w-0 flex-1">
                            <span className="block">{L(r.name)}</span>
                            <span className="block text-xs text-[var(--color-texto-2)]">
                              {r.estimated ? t('crear.estimado') : t('crear.observado')}
                              {r.sources.slice(0, 2).map((src) => <a key={src.url} className="ml-2 underline underline-offset-2" href={src.url} target="_blank" rel="noopener noreferrer">{hostOf(src.url)}</a>)}
                            </span>
                          </span>
                          <span className="field field-sm"><span aria-hidden>$</span><input aria-label={`${L(r.name)}: ${t('modal.monto')}`} className="tabular" value={r.v / 100} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, v: Math.max(0, Math.round(Number(e.target.value || 0) * 100)) } : x)))} /></span>
                          <button type="button" className="icon-btn icon-btn-tinta" aria-label={`${t('crear.corregir')}: ${L(r.name)}`} onClick={() => setRows(rows.filter((_, k) => k !== i))}><Trash2 size={15} aria-hidden /></button>
                        </li>
                      )
                    })}
                  </ul>
                </li>
              ))}
            </ol>
            <p className="mt-4 flex justify-between border-t border-[var(--color-borde)] pt-3 font-medium"><span>{t('negocio.meta')}</span><span className="tabular">{money(total)}</span></p>
            {assumptions.length > 0 && (
              <details className="mt-3 text-xs text-[var(--color-texto-2)]">
                <summary className="cursor-pointer">{t('crear.supuestos')}</summary>
                <ul className="mt-2 list-disc space-y-1 pl-4">{assumptions.map((x) => <li key={x}>{x}</li>)}</ul>
              </details>
            )}
            <button type="button" className="btn btn-tinta mt-6 w-full" disabled={!rows.length || total <= 0} onClick={accept}>{t('crear.aceptar')}<ArrowRight size={16} aria-hidden /></button>
          </div>
        )}
        {phase === 'plantada' && (
          <div className="step-body mt-4 text-center">
            <p className="eyebrow justify-center">{t('crear.plantadaEyebrow')}</p>
            <h1 id="crear-t" className="mt-3 text-[2.1rem] font-bold leading-tight">{t('crear.plantadaT', { nombre: name.trim() || t('crear.tuNegocio') })}</h1>
            <p className="mx-auto mt-2 max-w-md text-[var(--color-texto-2)]">{t('crear.plantadaP')}</p>
            <div className="mt-8 flex flex-col justify-center gap-2 sm:flex-row">
              <button type="button" className="btn btn-primario" onClick={() => nav('/app/negocios')}>{t('crear.verJardin')}<ArrowRight size={16} aria-hidden /></button>
              {created && <button type="button" className="btn btn-sereno" onClick={() => nav(`/app/negocios/${created}`)}>{t('crear.entrarNegocio')}</button>}
            </div>
          </div>
        )}
        </div>
      </section>
    </div>
  )
}
