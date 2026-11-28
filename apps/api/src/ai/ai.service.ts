import { randomUUID } from 'node:crypto'
import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common'
import { CONFIG, REPO } from '../tokens.ts'
import type { Config } from '../config.ts'
import type { Repository } from '../store/repository.ts'
import { buildPlan, planInputSchema, templateDraft, type Draft, type PlanResult, type Source } from './plan.ts'
import { firecrawlPrices, groqDraft } from './providers.ts'

/*
  Investigación de un plan en segundo plano, por fases visibles en la web:
  0 interpretar (Groq) · 1 buscar productos (Firecrawl) · 2 normalizar precios · 3 armar niveles · 4 listo.
  Con cuota diaria por usuario y presupuesto de búsquedas acotado por plan.
*/

export interface Job { id: string; userId: string; status: 'en_curso' | 'listo' | 'error'; phase: number; result?: PlanResult; error?: string; notes: string[]; createdAt: number }

const MAX_QUERIES = 8

@Injectable()
export class AiService {
  private readonly log = new Logger('IA')
  private readonly jobs = new Map<string, Job>()
  private readonly cfg: Config
  private readonly repo: Repository
  constructor(@Inject(CONFIG) cfg: Config, @Inject(REPO) repo: Repository) {
    this.cfg = cfg
    this.repo = repo
  }

  async start(userId: string, raw: unknown): Promise<{ jobId: string }> {
    const input = planInputSchema.parse(raw)
    const day = new Date().toISOString().slice(0, 10)
    if (!(await this.repo.takeAiQuota(userId, day, this.cfg.AI_DAILY_PLANS))) {
      throw new HttpException({ code: 'cuota', message: `Llegaste al límite de ${this.cfg.AI_DAILY_PLANS} planes con IA por hoy. Puedes editar el plan a mano.` }, HttpStatus.TOO_MANY_REQUESTS)
    }
    this.sweep()
    const job: Job = { id: randomUUID(), userId, status: 'en_curso', phase: 0, notes: [], createdAt: Date.now() }
    this.jobs.set(job.id, job)
    void this.run(job, input).catch((e) => {
      job.status = 'error'
      job.error = 'No se pudo completar la investigación. Inténtalo de nuevo o arma el plan a mano.'
      this.log.warn(`Plan ${job.id.slice(0, 8)} falló: ${e instanceof Error ? e.message : e}`)
    })
    return { jobId: job.id }
  }

  get(userId: string, id: string): Omit<Job, 'userId'> {
    const job = this.jobs.get(id)
    if (!job || job.userId !== userId) throw new HttpException({ code: 'no_encontrado', message: 'Investigación inexistente' }, HttpStatus.NOT_FOUND)
    const { userId: _omit, ...rest } = job
    void _omit
    return rest
  }

  private async run(job: Job, input: ReturnType<typeof planInputSchema.parse>) {
    let draft: Draft
    let usedAi = false
    if (this.cfg.GROQ_API_KEY) {
      try { draft = await groqDraft(this.cfg.GROQ_API_KEY, this.cfg.GROQ_MODEL, input); usedAi = true }
      catch (e) { draft = templateDraft(input); job.notes.push('La IA no respondió a tiempo: se usó una plantilla de ejemplo.'); this.log.warn(`Groq: ${e instanceof Error ? e.message : e}`) }
    } else {
      draft = templateDraft(input)
      job.notes.push('Sin clave de IA configurada: plantilla de ejemplo.')
    }
    job.phase = 1

    const observed = new Map<string, Source[]>()
    if (this.cfg.FIRECRAWL_API_KEY) {
      const queries = [...new Set(draft.levels.flatMap((l) => l.items.map((i) => i.query)))].slice(0, MAX_QUERIES)
      // Dos búsquedas a la vez: rápido sin saturar la cuota del proveedor.
      for (let i = 0; i < queries.length; i += 2) {
        await Promise.all(queries.slice(i, i + 2).map(async (q) => {
          try { observed.set(q, await firecrawlPrices(this.cfg.FIRECRAWL_API_KEY!, q, input.city, this.cfg.BOB_PER_USD)) }
          catch (e) { job.notes.push(`Sin precios para «${q}».`); this.log.warn(`Firecrawl: ${e instanceof Error ? e.message : e}`) }
        }))
        job.phase = 2
      }
    } else {
      job.notes.push('Sin clave de búsqueda configurada: los montos son estimaciones, no precios observados.')
    }
    job.phase = 3

    const mode: PlanResult['mode'] = usedAi && [...observed.values()].some((x) => x.length) ? 'ia' : usedAi ? 'parcial' : 'demo'
    const result = buildPlan(draft, observed, mode)
    result.assumptions = [...result.assumptions, ...job.notes, `Conversión: ${this.cfg.BOB_PER_USD} BOB por USD cuando el precio estaba en bolivianos.`]
    job.result = result
    job.phase = 4
    job.status = 'listo'
  }

  /** Los trabajos viven una hora en memoria. */
  private sweep() {
    const limit = Date.now() - 60 * 60_000
    for (const [id, j] of this.jobs) if (j.createdAt < limit) this.jobs.delete(id)
  }
}
