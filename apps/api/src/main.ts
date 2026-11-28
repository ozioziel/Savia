import { Logger, Module, type DynamicModule } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import helmet from 'helmet'
import { seedWorld } from '@savia/domain'
import { CONFIG, loadConfig, type Config } from './config.ts'
import { REPO } from './tokens.ts'
import { MemoryRepository, SqlRepository, type Repository } from './store/repository.ts'
import { pgDb } from './store/db.ts'
import { AuthService } from './auth/auth.service.ts'
import { WorldService } from './world/world.service.ts'
import { AiService } from './ai/ai.service.ts'
import { AiController, HealthController, MeController, WorldController } from './controllers.ts'
import { ErrorFilter, rateLimit } from './http.ts'

@Module({})
class AppModule {
  static forRoot(cfg: Config, repo: Repository): DynamicModule {
    return {
      module: AppModule,
      controllers: [WorldController, MeController, AiController, HealthController],
      providers: [{ provide: CONFIG, useValue: cfg }, { provide: REPO, useValue: repo }, AuthService, WorldService, AiService],
    }
  }
}

async function bootstrap() {
  const log = new Logger('Savia')
  const cfg = loadConfig()

  let repo: Repository
  if (cfg.DATABASE_URL) {
    repo = new SqlRepository(pgDb(cfg.DATABASE_URL, { ssl: cfg.DATABASE_SSL, caFile: process.env.DATABASE_CA_FILE }))
    if (cfg.SEED_DEMO && (await repo.isEmpty())) { await repo.reset(seedWorld()); log.log('Base vacía: datos de demostración cargados') }
  } else {
    repo = new MemoryRepository(cfg.SEED_DEMO ? seedWorld() : { businesses: [], orders: [], offers: [], conversations: [], notices: [], opportunities: [] })
    log.warn('Sin DATABASE_URL: estado en memoria (se pierde al reiniciar)')
  }

  const app = await NestFactory.create(AppModule.forRoot(cfg, repo), { logger: cfg.NODE_ENV === 'production' ? ['log', 'warn', 'error'] : undefined })
  const express = app.getHttpAdapter().getInstance()
  // La IP real del cliente (para el límite de peticiones) llega tras dos proxies.
  express.set('trust proxy', cfg.TRUST_PROXY)
  express.disable('x-powered-by')
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }))
  app.use(rateLimit(240, 60_000))
  app.use(rateLimit(12, 60_000, '/api/ai/plan'))
  app.enableCors({
    origin: cfg.CORS_ORIGINS.length ? cfg.CORS_ORIGINS : cfg.NODE_ENV !== 'production',
    methods: ['GET', 'POST'],
    allowedHeaders: ['content-type', 'authorization', 'x-savia-demo'],
    maxAge: 600,
  })
  app.setGlobalPrefix('api')
  app.useGlobalFilters(new ErrorFilter())
  app.enableShutdownHooks()
  await app.listen(cfg.PORT, '0.0.0.0')
  log.log(`API en :${cfg.PORT} · auth=${cfg.AUTH_MODE} · datos=${repo.kind} · solana=${cfg.SOLANA_PROGRAM_ID ? 'verificación activa' : 'demo'} · ia=${cfg.GROQ_API_KEY ? 'groq' : 'plantilla'}${cfg.FIRECRAWL_API_KEY ? '+firecrawl' : ''}`)
}

bootstrap().catch((e) => {
  // Solo el mensaje: la configuración inválida nunca imprime valores.
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
