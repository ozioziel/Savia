import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common'
import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import { DomainError } from '@savia/domain'

/*
  Errores con forma estable { code, message } y estado HTTP coherente. Nunca se devuelven trazas,
  consultas ni detalles internos al cliente.
*/

const STATUS: Record<string, number> = {
  rol: 403, ajeno: 403, wallet_ajena: 403, sin_perfil: 403,
  no_encontrado: 404,
  estado: 409, doble_pago: 409, duplicado: 409, firma_usada: 409,
  saldo_insuficiente: 422, monto_invalido: 422, firma_invalida: 422, firma_requerida: 422,
  rpc: 502, solana_no_configurado: 503,
}

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('HTTP')
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>()
    if (e instanceof DomainError) return res.status(STATUS[e.code] ?? 400).json({ code: e.code, message: e.message })
    if (e instanceof ZodError) return res.status(400).json({ code: 'entrada_invalida', message: 'Datos inválidos', issues: e.issues.slice(0, 5).map((i) => ({ path: i.path.join('.'), message: i.message })) })
    if (e instanceof HttpException) {
      const body = e.getResponse()
      return res.status(e.getStatus()).json(typeof body === 'object' && body && 'code' in body ? body : { code: `http_${e.getStatus()}`, message: e.message })
    }
    this.log.error(e instanceof Error ? e.stack ?? e.message : String(e))
    return res.status(500).json({ code: 'interno', message: 'Error interno. Inténtalo de nuevo.' })
  }
}

/** Límite simple por IP y ventana fija (una instancia; detrás de Nginx con trust proxy). */
export function rateLimit(max: number, windowMs: number, prefix = '') {
  const hits = new Map<string, { n: number; reset: number }>()
  return (req: Request, res: Response, next: NextFunction) => {
    if (prefix && !req.path.startsWith(prefix)) return next()
    const now = Date.now()
    const key = `${req.ip}:${prefix}`
    const h = hits.get(key)
    if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); if (hits.size > 50_000) hits.clear(); return next() }
    if (++h.n > max) {
      res.setHeader('retry-after', Math.ceil((h.reset - now) / 1000))
      return res.status(429).json({ code: 'demasiadas', message: 'Demasiadas solicitudes. Espera un momento.' })
    }
    next()
  }
}
