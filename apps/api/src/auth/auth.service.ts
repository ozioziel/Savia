import { createPublicKey, verify as edVerify } from 'node:crypto'
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common'
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose'
import type { Request } from 'express'
import type { Actor, Role } from '@savia/domain'
import { CONFIG, REPO } from '../tokens.ts'
import type { Config } from '../config.ts'
import type { Profile, Repository } from '../store/repository.ts'
import { base58 } from '../solana/verify.ts'

/*
  Identidad de cada petición. Nunca se confía en el rol que envía el cliente:
   - Supabase: JWT verificado (firma, emisor, audiencia, expiración) y rol leído del perfil en la base.
   - Demo (AUTH_MODE demo/mixed): cabecera x-savia-demo con una de las dos cuentas de ejemplo.
*/

export interface Session { actor: Actor; kind: 'demo' | 'supabase'; profile: Profile | null; userId: string }

const unauthorized = (code: string, message: string) => new HttpException({ code, message }, HttpStatus.UNAUTHORIZED)

@Injectable()
export class AuthService {
  private readonly jwks
  private readonly cfg: Config
  private readonly repo: Repository
  constructor(@Inject(CONFIG) cfg: Config, @Inject(REPO) repo: Repository) {
    this.cfg = cfg
    this.repo = repo
    this.jwks = cfg.SUPABASE_URL ? createRemoteJWKSet(new URL('/auth/v1/.well-known/jwks.json', cfg.SUPABASE_URL)) : null
  }

  private demoActor(role: Role): Actor {
    return role === 'proveedor' ? { role, userId: 'demo-proveedor', supplierName: this.cfg.DEMO_SELLER_NAME } : { role, userId: 'demo-emprendedor' }
  }

  private async verifyJwt(token: string): Promise<JWTPayload> {
    const issuer = new URL('/auth/v1', this.cfg.SUPABASE_URL).toString()
    const opts = { issuer, audience: 'authenticated' }
    try {
      if (this.cfg.SUPABASE_JWT_SECRET) {
        try { return (await jwtVerify(token, new TextEncoder().encode(this.cfg.SUPABASE_JWT_SECRET), { ...opts, algorithms: ['HS256'] })).payload } catch { /* proyecto con claves asimétricas */ }
      }
      return (await jwtVerify(token, this.jwks!, { ...opts, algorithms: ['ES256', 'RS256', 'EdDSA'] })).payload
    } catch {
      throw unauthorized('token_invalido', 'Sesión inválida o vencida. Vuelve a entrar.')
    }
  }

  /** Resuelve la sesión. Con `allowNoProfile`, un usuario real sin perfil puede crearlo. */
  async session(req: Request, allowNoProfile = false): Promise<Session> {
    const auth = req.headers.authorization
    if (auth?.startsWith('Bearer ') && this.cfg.AUTH_MODE !== 'demo') {
      const payload = await this.verifyJwt(auth.slice(7))
      const userId = String(payload.sub ?? '')
      if (!/^[0-9a-f-]{36}$/i.test(userId)) throw unauthorized('token_invalido', 'Token sin usuario')
      const profile = await this.repo.getProfile(userId)
      if (!profile && !allowNoProfile) throw new HttpException({ code: 'sin_perfil', message: 'Elige si eres emprendedor o proveedor para continuar.' }, HttpStatus.FORBIDDEN)
      const actor: Actor = profile ? { role: profile.role, userId, supplierName: profile.supplierName } : { role: 'emprendedor', userId }
      return { actor, kind: 'supabase', profile, userId }
    }
    if (this.cfg.AUTH_MODE === 'supabase') throw unauthorized('sin_sesion', 'Inicia sesión para continuar.')
    const role = req.headers['x-savia-demo']
    if (role !== 'emprendedor' && role !== 'proveedor') throw unauthorized('sin_sesion', 'Elige una cuenta de demostración.')
    const actor = this.demoActor(role)
    return { actor, kind: 'demo', profile: null, userId: actor.userId }
  }

  /**
   * Vincula una wallet probando que se controla: la persona firma un mensaje con su userId, la
   * dirección y una fecha reciente. Se verifica la firma Ed25519 sin guardar nada sensible.
   */
  verifyWalletProof(userId: string, address: string, message: string, signature: string) {
    if (!message.includes(userId) || !message.includes(address)) throw new HttpException({ code: 'prueba_invalida', message: 'El mensaje firmado no corresponde a tu cuenta' }, HttpStatus.BAD_REQUEST)
    const ts = Date.parse(message.match(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/)?.[0] ?? '')
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 10 * 60_000) throw new HttpException({ code: 'prueba_vencida', message: 'La firma venció; inténtalo de nuevo' }, HttpStatus.BAD_REQUEST)
    const pub = base58(address)
    const sig = /^[1-9A-HJ-NP-Za-km-z]+$/.test(signature) ? base58(signature) : Buffer.from(signature, 'base64')
    if (pub.length !== 32 || sig.length !== 64) throw new HttpException({ code: 'prueba_invalida', message: 'Firma o dirección inválida' }, HttpStatus.BAD_REQUEST)
    const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(pub).toString('base64url') }, format: 'jwk' })
    if (!edVerify(null, Buffer.from(message, 'utf8'), key, Buffer.from(sig))) throw new HttpException({ code: 'prueba_invalida', message: 'La firma no corresponde a esa wallet' }, HttpStatus.BAD_REQUEST)
  }
}
