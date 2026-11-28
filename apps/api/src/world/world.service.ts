import { randomUUID } from 'node:crypto'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { apply, DomainError, viewFor, type Action, type Actor, type World } from '@savia/domain'
import { CONFIG, REPO } from '../tokens.ts'
import type { Config } from '../config.ts'
import type { Repository, SignatureUse } from '../store/repository.ts'
import { SolanaVerifier, type Ix } from '../solana/verify.ts'
import { parseAction } from './schemas.ts'
import { resetDemoData } from './reset.ts'

/*
  Autoridad del estado: valida la entrada, verifica la firma on-chain de los pasos de dinero y
  aplica la regla del dominio dentro de una escritura serializada. Devuelve solo la vista del rol.
*/

const MONEY: Partial<Record<Action['type'], Ix>> = { deposit: 'deposit', withdraw: 'withdraw', fundEscrow: 'fund_order', markShipped: 'mark_shipped', confirmReceipt: 'release', cancelOrder: 'cancel' }

@Injectable()
export class WorldService {
  private readonly log = new Logger('World')
  readonly verifier: SolanaVerifier | null
  private readonly cfg: Config
  private readonly repo: Repository
  constructor(@Inject(CONFIG) cfg: Config, @Inject(REPO) repo: Repository) {
    this.cfg = cfg
    this.repo = repo
    this.verifier = cfg.SOLANA_PROGRAM_ID ? new SolanaVerifier(cfg.SOLANA_RPC_URL, cfg.SOLANA_PROGRAM_ID) : null
  }

  async state(actor: Actor): Promise<World> {
    return viewFor(await this.repo.load(), actor)
  }

  async act(actor: Actor, raw: unknown, linkedWallet?: string): Promise<World> {
    const action = parseAction(raw)
    const sig = await this.verifyMoney(actor, action, linkedWallet)
    const ctx = { now: new Date().toISOString(), id: () => randomUUID().replace(/-/g, '').slice(0, 12) }
    const next = await this.repo.mutate((w) => apply(w, action, actor, ctx), sig)
    if (MONEY[action.type]) this.log.log(`${action.type} por ${actor.role} ${sig ? `firma ${sig.signature.slice(0, 8)}…` : '(demo, sin firma)'}`)
    return viewFor(next, actor)
  }

  /**
   * Reinicia SOLO los datos de las cuentas de demostración. Lo de usuarios reales (sus negocios,
   * pedidos, conversaciones, productos y avisos) se conserva intacto.
   */
  async reset(actor: Actor): Promise<World> {
    if (!this.cfg.DEMO_RESET) throw new DomainError('rol', 'El reinicio de la demo está desactivado')
    const next = await this.repo.mutate((w) => resetDemoData(w, this.cfg.DEMO_SELLER_NAME))
    return viewFor(next, actor)
  }

  /**
   * Pasos de dinero: con firma, se comprueba en Devnet antes de tocar el estado. Sin firma solo se
   * aceptan si REQUIRE_ONCHAIN=false (demo) y el dominio los marca como simulados.
   */
  private async verifyMoney(actor: Actor, action: Action, linkedWallet?: string): Promise<SignatureUse | undefined> {
    const ix = MONEY[action.type]
    if (!ix) return undefined
    const a = action as Action & { signature?: string }
    if (!a.signature) {
      if (this.cfg.REQUIRE_ONCHAIN) throw new DomainError('firma_requerida', 'Este paso necesita una transacción firmada en Solana Devnet')
      // Sin firma no hay wallet comprobada: no se guarda una dirección que nadie verificó.
      if (action.type === 'fundEscrow') delete action.buyerWallet
      return undefined
    }
    if (!this.verifier) throw new DomainError('solana_no_configurado', 'La API no tiene configurado el programa de Solana')

    let res
    if (action.type === 'deposit' || action.type === 'withdraw') {
      res = await this.verifier.verify(a.signature, { ix, businessId: action.businessId, amountMinor: action.amountMinor })
    } else if (action.type === 'fundEscrow') {
      if (!action.orderId) throw new DomainError('pedido', 'El pedido necesita un id estable para su cuenta on-chain')
      res = await this.verifier.verify(a.signature, { ix, businessId: action.businessId, orderId: action.orderId, amountMinor: action.amountMinor })
      // La wallet del comprador es la que firmó, no la que dijo el cliente.
      action.buyerWallet = res.signer
    } else {
      const order = (await this.repo.load()).orders.find((o) => o.id === (action as { orderId: string }).orderId)
      if (!order) throw new DomainError('no_encontrado', 'Pedido inexistente')
      if (!order.buyerWallet) throw new DomainError('pedido', 'Este pedido no se pagó on-chain')
      res = await this.verifier.verify(a.signature, { ix, businessId: order.businessId, orderId: order.id, owner: order.buyerWallet })
    }
    // Quien firma el ahorro o el pago debe ser la wallet vinculada a la cuenta (si la hay).
    if (linkedWallet && (ix === 'deposit' || ix === 'withdraw' || ix === 'fund_order') && res.signer !== linkedWallet) {
      throw new DomainError('wallet_ajena', 'La transacción la firmó una wallet distinta a la vinculada a tu cuenta')
    }
    return { signature: a.signature, action: action.type, userId: actor.userId }
  }
}
