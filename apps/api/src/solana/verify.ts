import { PublicKey } from '@solana/web3.js'
import { DomainError } from '@savia/domain'

/*
  Verificación de firmas de Solana Devnet antes de aplicar un paso de dinero. La API no firma ni
  custodia: comprueba que la transacción existe, se confirmó sin error, invoca el programa de Savia
  con la instrucción esperada y toca las cuentas (PDA) del negocio y pedido correctos. Las reglas de
  quién puede firmar cada paso las impone el propio programa on-chain.
*/

export type Ix = 'deposit' | 'withdraw' | 'fund_order' | 'mark_shipped' | 'release' | 'cancel'
export interface Expected { ix: Ix; businessId: string; amountMinor?: number; orderId?: string; /** Dueño de la bóveda (comprador). Si falta, el firmante. */ owner?: string }
export interface Verified { signer: string; slot: number }

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function base58(s: string): Uint8Array {
  let n = 0n
  for (const ch of s) {
    const v = ALPHABET.indexOf(ch)
    if (v < 0) throw new Error('base58 inválido')
    n = n * 58n + BigInt(v)
  }
  const bytes: number[] = []
  while (n > 0n) { bytes.unshift(Number(n & 0xffn)); n >>= 8n }
  for (const ch of s) { if (ch === '1') bytes.unshift(0); else break }
  return Uint8Array.from(bytes)
}

const sha = async (t: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))
export const disc = async (name: string) => (await sha(`global:${name}`)).slice(0, 8)
export const id16 = async (id: string) => (await sha(`savia:${id}`)).slice(0, 16)
const eq = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])
const u64 = (b: Uint8Array, at: number) => new DataView(b.buffer, b.byteOffset + at, 8).getBigUint64(0, true)
const enc = (s: string) => new TextEncoder().encode(s)
/** Montos: centavos × 10 000 = unidades del token con 6 decimales. */
export const toRaw = (minor: number) => BigInt(minor) * 10_000n

const bad = (msg: string) => new DomainError('firma_invalida', msg)

interface RpcTx {
  slot: number
  meta: { err: unknown; loadedAddresses?: { writable: string[]; readonly: string[] } } | null
  transaction: { message: { accountKeys: string[]; instructions: { programIdIndex: number; accounts: number[]; data: string }[] } }
}

export class SolanaVerifier {
  private readonly rpc: string
  private readonly program: PublicKey
  constructor(rpc: string, programId: string) {
    this.rpc = rpc
    this.program = new PublicKey(programId)
  }

  private async pda(seeds: Uint8Array[]) { return (await PublicKey.findProgramAddress(seeds, this.program))[0].toBase58() }
  async vaultPda(owner: string, businessId: string) { return this.pda([enc('vault'), new PublicKey(owner).toBytes(), await id16(businessId)]) }
  async orderPda(vault: string, orderId: string) { return this.pda([enc('order'), new PublicKey(vault).toBytes(), await id16(orderId)]) }

  private async fetchTx(signature: string): Promise<RpcTx | null> {
    // La red tarda unos segundos en indexar: se reintenta brevemente.
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = await fetch(this.rpc, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [signature, { encoding: 'json', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }] }),
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) throw new DomainError('rpc', `El RPC de Solana respondió ${res.status}`)
      const body = (await res.json()) as { result: RpcTx | null; error?: { message: string } }
      if (body.error) throw new DomainError('rpc', `RPC: ${body.error.message}`)
      if (body.result) return body.result
      await new Promise((r) => setTimeout(r, 1200))
    }
    return null
  }

  async verify(signature: string, exp: Expected): Promise<Verified> {
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) throw bad('Firma con formato inválido')
    const tx = await this.fetchTx(signature)
    if (!tx) throw bad('La transacción no aparece confirmada en Devnet')
    if (!tx.meta || tx.meta.err) throw bad('La transacción falló en la red')
    const keys = [...tx.transaction.message.accountKeys, ...(tx.meta.loadedAddresses?.writable ?? []), ...(tx.meta.loadedAddresses?.readonly ?? [])]
    const signer = keys[0]
    const want = await disc(exp.ix)
    const ix = tx.transaction.message.instructions.find((i) => keys[i.programIdIndex] === this.program.toBase58() && eq(base58(i.data).slice(0, 8), want))
    if (!ix) throw bad(`La transacción no contiene la instrucción ${exp.ix} del programa de Savia`)
    const data = base58(ix.data)
    const accounts = new Set(ix.accounts.map((a) => keys[a]))

    const owner = exp.owner ?? signer
    const vault = await this.vaultPda(owner, exp.businessId)
    if (exp.ix === 'deposit' || exp.ix === 'withdraw') {
      if (!accounts.has(vault)) throw bad('La transacción no usa la bóveda de este negocio')
      if (exp.amountMinor === undefined || u64(data, 8) !== toRaw(exp.amountMinor)) throw bad('El monto firmado no coincide')
      return { signer, slot: tx.slot }
    }
    if (!exp.orderId) throw bad('Falta el pedido')
    const order = await this.orderPda(vault, exp.orderId)
    if (!accounts.has(order)) throw bad('La transacción no corresponde a este pedido')
    if (exp.ix === 'fund_order') {
      if (!eq(data.slice(8, 24), await id16(exp.orderId))) throw bad('El id del pedido firmado no coincide')
      if (exp.amountMinor === undefined || u64(data, 24) !== toRaw(exp.amountMinor)) throw bad('El monto firmado no coincide')
    }
    return { signer, slot: tx.slot }
  }
}
