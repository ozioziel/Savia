import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Inject, Param, Post, Req } from '@nestjs/common'
import type { Request } from 'express'
import { CONFIG, REPO } from './tokens.ts'
import type { Config } from './config.ts'
import type { Repository } from './store/repository.ts'
import { AuthService } from './auth/auth.service.ts'
import { WorldService } from './world/world.service.ts'
import { AiService } from './ai/ai.service.ts'
import { profileSchema, walletLinkSchema } from './world/schemas.ts'

@Controller()
export class WorldController {
  private readonly auth: AuthService
  private readonly world: WorldService
  constructor(@Inject(AuthService) auth: AuthService, @Inject(WorldService) world: WorldService) {
    this.auth = auth
    this.world = world
  }

  @Get('state')
  async state(@Req() req: Request) {
    const { actor } = await this.auth.session(req)
    return this.world.state(actor)
  }

  @Post('actions')
  @HttpCode(200)
  async act(@Req() req: Request, @Body() body: { action?: unknown }) {
    const { actor, profile } = await this.auth.session(req)
    return this.world.act(actor, body?.action, profile?.walletAddress)
  }

  @Post('demo/reset')
  @HttpCode(200)
  async reset(@Req() req: Request) {
    const s = await this.auth.session(req)
    if (s.kind !== 'demo') throw new HttpException({ code: 'rol', message: 'Solo las cuentas de demostración pueden reiniciar la demo' }, HttpStatus.FORBIDDEN)
    return this.world.reset(s.actor)
  }
}

@Controller('me')
export class MeController {
  private readonly auth: AuthService
  private readonly repo: Repository
  constructor(@Inject(AuthService) auth: AuthService, @Inject(REPO) repo: Repository) {
    this.auth = auth
    this.repo = repo
  }

  @Get()
  async me(@Req() req: Request) {
    const s = await this.auth.session(req, true)
    return { kind: s.kind, userId: s.userId, role: s.profile?.role ?? (s.kind === 'demo' ? s.actor.role : null), supplierName: s.profile?.supplierName ?? s.actor.supplierName ?? null, displayName: s.profile?.displayName ?? null, walletAddress: s.profile?.walletAddress ?? null, needsProfile: s.kind === 'supabase' && !s.profile }
  }

  /** Crea el perfil una vez. El rol no se cambia después desde la app. */
  @Post()
  @HttpCode(200)
  async create(@Req() req: Request, @Body() body: unknown) {
    const s = await this.auth.session(req, true)
    if (s.kind !== 'supabase') throw new HttpException({ code: 'rol', message: 'Las cuentas de demostración ya tienen perfil' }, HttpStatus.BAD_REQUEST)
    const p = profileSchema.parse(body)
    if (s.profile && s.profile.role !== p.role) throw new HttpException({ code: 'rol', message: 'Tu rol ya está definido' }, HttpStatus.CONFLICT)
    await this.repo.saveProfile({ userId: s.userId, role: p.role, displayName: p.displayName, supplierName: p.role === 'proveedor' ? p.supplierName : undefined, walletAddress: s.profile?.walletAddress })
    return this.me(req)
  }

  @Post('wallet')
  @HttpCode(200)
  async wallet(@Req() req: Request, @Body() body: unknown) {
    const s = await this.auth.session(req)
    if (s.kind !== 'supabase' || !s.profile) throw new HttpException({ code: 'rol', message: 'Inicia sesión para vincular una wallet' }, HttpStatus.BAD_REQUEST)
    const w = walletLinkSchema.parse(body)
    this.auth.verifyWalletProof(s.userId, w.address, w.message, w.signature)
    await this.repo.saveProfile({ ...s.profile, walletAddress: w.address })
    return this.me(req)
  }
}

@Controller('ai')
export class AiController {
  private readonly auth: AuthService
  private readonly ai: AiService
  constructor(@Inject(AuthService) auth: AuthService, @Inject(AiService) ai: AiService) {
    this.auth = auth
    this.ai = ai
  }

  @Post('plan')
  @HttpCode(202)
  async plan(@Req() req: Request, @Body() body: unknown) {
    const { actor } = await this.auth.session(req)
    if (actor.role !== 'emprendedor') throw new HttpException({ code: 'rol', message: 'Solo el emprendedor crea planes' }, HttpStatus.FORBIDDEN)
    return this.ai.start(actor.userId, body)
  }

  @Get('jobs/:id')
  async job(@Req() req: Request, @Param('id') id: string) {
    const { actor } = await this.auth.session(req)
    return this.ai.get(actor.userId, id)
  }
}

@Controller('health')
export class HealthController {
  private readonly cfg: Config
  private readonly repo: Repository
  private readonly world: WorldService
  constructor(@Inject(CONFIG) cfg: Config, @Inject(REPO) repo: Repository, @Inject(WorldService) world: WorldService) {
    this.cfg = cfg
    this.repo = repo
    this.world = world
  }

  /** Estado sin secretos: qué integraciones están activas de verdad y cuáles en modo demo. */
  @Get()
  async health() {
    const db = await this.repo.ping()
    return {
      status: db ? 'ok' : 'degradado',
      version: '0.1.0',
      auth: this.cfg.AUTH_MODE,
      storage: this.repo.kind,
      database: db,
      solana: { cluster: 'devnet', verificacion: !!this.world.verifier, requiereFirma: this.cfg.REQUIRE_ONCHAIN, rpc: new URL(this.cfg.SOLANA_RPC_URL).host },
      ia: { groq: !!this.cfg.GROQ_API_KEY, firecrawl: !!this.cfg.FIRECRAWL_API_KEY, planesPorDia: this.cfg.AI_DAILY_PLANS },
    }
  }
}
