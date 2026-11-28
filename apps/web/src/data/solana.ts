import { Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram } from '@solana/web3.js'
import type { Action } from '@savia/domain'

/*
  Cliente on-chain de Savia (programa Anchor `savia`, Devnet). Se activa solo si están
  VITE_SOLANA_PROGRAM_ID y VITE_SOLANA_MINT y hay una wallet compatible (Phantom/Solflare).
  Sin eso, la web usa firmas de demostración marcadas como tales: nunca finge una firma real.

  Las instrucciones se codifican a mano (discriminador Anchor = sha256("global:<nombre>")[0..8])
  para no depender del cliente TS de Anchor, que cambió de paquete en la v1.
*/

const env = import.meta.env
const PROGRAM = env.VITE_SOLANA_PROGRAM_ID as string | undefined
const MINT = env.VITE_SOLANA_MINT as string | undefined
const RPC = (env.VITE_SOLANA_RPC as string | undefined) || 'https://api.devnet.solana.com'
/** Wallet del proveedor demo: destino fijo del pago liberado. */
const SELLER_WALLET = env.VITE_DEMO_SELLER_WALLET as string | undefined

const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsWBe36hGcxp7N2Ch8Q8qZw')

interface InjectedWallet {
  publicKey?: PublicKey | null
  isConnected?: boolean
  connect: () => Promise<{ publicKey: PublicKey }>
  signAndSendTransaction: (tx: Transaction) => Promise<{ signature: string }>
}

function wallet(): InjectedWallet | null {
  const w = window as unknown as { phantom?: { solana?: InjectedWallet }; solflare?: InjectedWallet; solana?: InjectedWallet }
  return w.phantom?.solana ?? w.solflare ?? w.solana ?? null
}

/** Dirección de la wallet conectada (con `connect` pide permiso si aún no lo dio). */
export async function walletAddress(connect = false): Promise<string | null> {
  const w = wallet()
  if (!w || !PROGRAM) return null
  if (w.publicKey) return w.publicKey.toBase58()
  if (!connect) return null
  return (await w.connect()).publicKey.toBase58()
}

export const solanaEnabled = () => !!PROGRAM && !!MINT && typeof window !== 'undefined' && !!wallet()
export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`

async function sha256(text: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}
const disc = async (name: string) => (await sha256(`global:${name}`)).slice(0, 8)
/** Id estable de 16 bytes a partir del id de negocio/pedido de la app. */
const id16 = async (id: string) => (await sha256(`savia:${id}`)).slice(0, 16)
const u64 = (n: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); return b }
const concat = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length } return out }
const pda = async (seeds: Uint8Array[], program: PublicKey) => (await PublicKey.findProgramAddress(seeds, program))[0]
const ata = (owner: PublicKey, mint: PublicKey) => pda([owner.toBytes(), TOKEN_PROGRAM.toBytes(), mint.toBytes()], ATA_PROGRAM)
const enc = (s: string) => new TextEncoder().encode(s)
const m = (pubkey: PublicKey, isSigner: boolean, isWritable: boolean) => ({ pubkey, isSigner, isWritable })

/** Firma y envía la instrucción que corresponde a la acción; devuelve la firma confirmada. */
export async function sendSolana(action: Action, onSent: () => void): Promise<string> {
  const w = wallet()
  if (!w || !PROGRAM || !MINT) throw new Error('Solana no está configurado')
  const program = new PublicKey(PROGRAM)
  const mint = new PublicKey(MINT)
  const owner = w.publicKey ?? (await w.connect()).publicKey
  const conn = new Connection(RPC, 'confirmed')
  const ixs: TransactionInstruction[] = []

  const vaultFor = async (businessId: string) => {
    const bid = await id16(businessId)
    const vault = await pda([enc('vault'), owner.toBytes(), bid], program)
    const vaultTokens = await pda([enc('vault_tokens'), vault.toBytes()], program)
    // La bóveda se crea en el primer depósito del negocio.
    if (!(await conn.getAccountInfo(vault))) {
      ixs.push(new TransactionInstruction({ programId: program, data: concat(await disc('init_vault'), bid) as never, keys: [m(owner, true, true), m(mint, false, false), m(vault, false, true), m(vaultTokens, false, true), m(TOKEN_PROGRAM, false, false), m(SystemProgram.programId, false, false)] }))
    }
    return { vault, vaultTokens }
  }
  const orderFor = async (vault: PublicKey, orderId: string) => {
    const order = await pda([enc('order'), vault.toBytes(), await id16(orderId)], program)
    return { order, orderTokens: await pda([enc('order_tokens'), order.toBytes()], program) }
  }

  switch (action.type) {
    case 'deposit':
    case 'withdraw': {
      const { vault, vaultTokens } = await vaultFor(action.businessId)
      ixs.push(new TransactionInstruction({ programId: program, data: concat(await disc(action.type), u64(action.amountMinor * 10_000)) as never, keys: [m(owner, true, false), m(vault, false, true), m(vaultTokens, false, true), m(await ata(owner, mint), false, true), m(mint, false, false), m(TOKEN_PROGRAM, false, false)] }))
      break
    }
    case 'fundEscrow': {
      if (!SELLER_WALLET) throw new Error('Falta la wallet del proveedor (VITE_DEMO_SELLER_WALLET)')
      if (!action.orderId) throw new Error('El pedido necesita un id estable')
      const { vault, vaultTokens } = await vaultFor(action.businessId)
      const { order, orderTokens } = await orderFor(vault, action.orderId)
      ixs.push(new TransactionInstruction({ programId: program, data: concat(await disc('fund_order'), await id16(action.orderId), u64(action.amountMinor * 10_000), new PublicKey(SELLER_WALLET).toBytes()) as never, keys: [m(owner, true, true), m(vault, false, true), m(vaultTokens, false, true), m(order, false, true), m(orderTokens, false, true), m(mint, false, false), m(TOKEN_PROGRAM, false, false), m(SystemProgram.programId, false, false)] }))
      break
    }
    case 'markShipped': {
      throw new Error('El envío on-chain lo firma la wallet del proveedor desde su portal')
    }
    case 'confirmReceipt':
    case 'cancelOrder': {
      throw new Error('Usa sendOrderInstruction con el negocio del pedido')
    }
    default:
      throw new Error('Esta acción no mueve dinero on-chain')
  }

  const tx = new Transaction().add(...ixs)
  tx.feePayer = owner
  tx.recentBlockhash = (await conn.getLatestBlockhash()).blockhash
  const { signature } = await w.signAndSendTransaction(tx)
  onSent()
  const res = await conn.confirmTransaction(signature, 'confirmed')
  if (res.value.err) throw new Error('La transacción falló en la red. No se movió dinero.')
  return signature
}

/** Liberar, cancelar o marcar envío de un pedido existente (necesita el negocio para las PDAs). */
export async function sendOrderInstruction(kind: 'release' | 'cancel' | 'mark_shipped', businessId: string, orderId: string, buyer: string | null, onSent: () => void): Promise<string> {
  const w = wallet()
  if (!w || !PROGRAM || !MINT) throw new Error('Solana no está configurado')
  const program = new PublicKey(PROGRAM)
  const mint = new PublicKey(MINT)
  const signer = w.publicKey ?? (await w.connect()).publicKey
  const ownerKey = buyer ? new PublicKey(buyer) : signer
  const conn = new Connection(RPC, 'confirmed')
  const vault = await pda([enc('vault'), ownerKey.toBytes(), await id16(businessId)], program)
  const order = await pda([enc('order'), vault.toBytes(), await id16(orderId)], program)
  const orderTokens = await pda([enc('order_tokens'), order.toBytes()], program)
  let keys
  if (kind === 'mark_shipped') keys = [m(signer, true, false), m(order, false, true)]
  else if (kind === 'release') {
    if (!SELLER_WALLET) throw new Error('Falta la wallet del proveedor')
    keys = [m(signer, true, false), m(vault, false, true), m(order, false, true), m(orderTokens, false, true), m(await ata(new PublicKey(SELLER_WALLET), mint), false, true), m(mint, false, false), m(TOKEN_PROGRAM, false, false)]
  } else keys = [m(signer, true, false), m(vault, false, true), m(await pda([enc('vault_tokens'), vault.toBytes()], program), false, true), m(order, false, true), m(orderTokens, false, true), m(mint, false, false), m(TOKEN_PROGRAM, false, false)]
  const tx = new Transaction().add(new TransactionInstruction({ programId: program, data: (await disc(kind)) as never, keys }))
  tx.feePayer = signer
  tx.recentBlockhash = (await conn.getLatestBlockhash()).blockhash
  const { signature } = await w.signAndSendTransaction(tx)
  onSent()
  const res = await conn.confirmTransaction(signature, 'confirmed')
  if (res.value.err) throw new Error('La transacción falló en la red. No se movió dinero.')
  return signature
}
